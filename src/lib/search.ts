import type { Link } from '#lib/types.ts';

/** What a query word is worth, by where it was found. */
const NAME_START = 5;
const WORD_START = 4;
const INSIDE_NAME = 3;
const TAG = 2;
/** URL or description. */
const ELSEWHERE = 1;
/** Divided by the number of typos, so these stay below every literal match. */
const NAME_TYPO = 0.5;
const TAG_TYPO = 0.25;
/** The query is the whole name; outweighs any sum of the above. */
const EXACT_NAME = 1000;

/** Lower case without accents, so "uber" finds "Über". */
const fold = (value: string): string =>
	value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss');

/** Letters and digits only, so "pihole" and "Pi-hole" are the same thing. */
const squash = (value: string): string => value.replace(/[^\p{L}\p{N}]/gu, '');

/** The text from the start of each word on: "Pi-hole" gives "pihole" and "hole". */
function wordStarts(folded: string): string[] {
	const words = folded.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
	return words.map((_, index) => words.slice(index).join(''));
}

/** Short words get no tolerance: one typo in "wiki" already reaches "wifi". */
const allowedTypos = (word: string): number => (word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0);

/**
 * Typos between `word` and the closest beginning of `text`, so a half-typed
 * word matches too. A swap of two neighbouring letters counts as one.
 */
function prefixTypos(word: string, text: string): number {
	// Characters past this point can only add to the distance.
	const width = Math.min(text.length, word.length + allowedTypos(word));
	let beforeLast: number[] = [];
	let last = Array.from({ length: width + 1 }, (_, index) => index);
	for (let i = 1; i <= word.length; i++) {
		const row = [i];
		for (let j = 1; j <= width; j++) {
			const same = word[i - 1] === text[j - 1];
			row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
			if (i > 1 && j > 1 && word[i - 1] === text[j - 2] && word[i - 2] === text[j - 1]) {
				row[j] = Math.min(row[j], beforeLast[j - 2] + 1);
			}
		}
		beforeLast = last;
		last = row;
	}
	return Math.min(...last);
}

function typoScore(word: string, starts: string[], weight: number): number {
	const typos = Math.min(...starts.map((start) => prefixTypos(word, start)));
	return typos <= allowedTypos(word) ? weight / Math.max(1, typos) : 0;
}

/** Score of one link, or 0 when some word of the query is nowhere in it. */
function scoreLink(link: Link, words: string[], typos: boolean): number {
	const name = fold(link.name);
	const nameStarts = wordStarts(name);
	const tags = link.tags.map(fold);
	const rest = fold(`${link.url} ${link.description ?? ''}`);

	let total = 0;
	for (const word of words) {
		const plain = squash(word);
		let score = 0;
		if (name.startsWith(word) || (plain && nameStarts[0]?.startsWith(plain))) score = NAME_START;
		else if (plain && nameStarts.some((start) => start.startsWith(plain))) score = WORD_START;
		else if (name.includes(word)) score = INSIDE_NAME;
		else if (tags.some((tag) => tag.includes(word))) score = TAG;
		else if (rest.includes(word)) score = ELSEWHERE;
		else if (typos && plain) {
			score =
				typoScore(plain, nameStarts, NAME_TYPO) ||
				typoScore(plain, tags.flatMap(wordStarts), TAG_TYPO);
		}
		if (!score) return 0;
		total += score;
	}

	const query = words.join(' ');
	const plainQuery = squash(query);
	if (name.trim() === query || (plainQuery && nameStarts[0] === plainQuery)) total += EXACT_NAME;
	return total;
}

/**
 * The links that carry every selected tag and match every word of the query,
 * as link id to score. Typos are only forgiven when nothing matches literally,
 * so a correct query never drags similar names along.
 */
export function searchLinks(links: Link[], query: string, tags: string[]): Map<number, number> {
	const tagged = links.filter((link) => tags.every((tag) => link.tags.includes(tag)));
	const words = fold(query).split(/\s+/).filter(Boolean);
	if (!words.length) return new Map(tagged.map((link) => [link.id, 0]));

	const run = (typos: boolean) =>
		new Map(
			tagged
				.map((link): [number, number] => [link.id, scoreLink(link, words, typos)])
				.filter(([, score]) => score > 0)
		);
	const literal = run(false);
	return literal.size ? literal : run(true);
}

/**
 * Index of the hit Enter should open: the best score, then the most opened,
 * then the first on screen. Without a query (tag filter only) nothing is
 * ranked and the first one wins.
 */
export function bestHit(hits: Link[], scores: Map<number, number>): number {
	let best = 0;
	for (let index = 1; index < hits.length; index++) {
		const score = scores.get(hits[index].id) ?? 0;
		const ahead = score - (scores.get(hits[best].id) ?? 0);
		if (ahead > 0 || (ahead === 0 && score > 0 && hits[index].clickCount > hits[best].clickCount)) {
			best = index;
		}
	}
	return best;
}
