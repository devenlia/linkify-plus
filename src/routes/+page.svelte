<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import CategoryDialog from '$lib/components/CategoryDialog.svelte';
	import CategoryIcon from '$lib/components/CategoryIcon.svelte';
	import LinkDialog from '$lib/components/LinkDialog.svelte';
	import LinkTile from '$lib/components/LinkTile.svelte';
	import TagDialog from '$lib/components/TagDialog.svelte';
	import { matchesFilter, ui } from '$lib/stores/ui.svelte';
	import { tagColor, type CategoryView, type LinkView } from '$lib/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// Local copy that only exists during a drag, so the grid can preview the
	// new order before it is persisted.
	let working = $state<LinkView[] | null>(null);
	let draggingId = $state<number | null>(null);

	const links = $derived(working ?? data.links);
	const visible = $derived(links.filter((link) => matchesFilter(link, ui.query, ui.activeTags)));
	/** Tag name to colour, looked up once instead of per tile. */
	const colors = $derived(new Map(data.tags.map((tag) => [tag.name, tag.color])));

	const groups = $derived.by(() => {
		const result: { category: CategoryView | null; links: LinkView[] }[] = data.categories
			.map((category) => ({
				category,
				links: visible.filter((link) => link.categoryId === category.id)
			}))
			// While searching, a category without hits is noise — and its "nothing
			// here yet" hint would be plainly wrong.
			.filter((group) => !ui.filtering || group.links.length);
		const loose = visible.filter((link) => link.categoryId === null);
		if (loose.length || (ui.reorderMode && !ui.filtering)) {
			result.push({ category: null, links: loose });
		}
		return result;
	});

	const frequent = $derived(
		ui.filtering || ui.reorderMode
			? []
			: links
					.filter((link) => link.clickCount > 0)
					.toSorted(
						(a, b) =>
							b.clickCount - a.clickCount || (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0)
					)
					.slice(0, 8)
	);

	$effect(() => {
		ui.topHit = ui.filtering ? (visible[0] ?? null) : null;
	});

	function orderMap(list: LinkView[]): Map<number | null, number[]> {
		const map = new Map<number | null, number[]>();
		for (const link of list) {
			const entry = map.get(link.categoryId);
			if (entry) entry.push(link.id);
			else map.set(link.categoryId, [link.id]);
		}
		return map;
	}

	/**
	 * Calls a form action directly. The accept header makes SvelteKit answer
	 * with the action result instead of rendering the whole page again.
	 * Failures need no handling here: every caller reloads the data afterwards,
	 * which puts the grid back to what the server actually saved.
	 */
	async function postAction(action: string, fields: Record<string, string>): Promise<void> {
		const body = new FormData();
		for (const [key, value] of Object.entries(fields)) body.set(key, value);
		try {
			await fetch(`?/${action}`, {
				method: 'POST',
				body,
				headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
			});
		} catch {
			// Offline — see above.
		}
	}

	const persistOrder = (categoryId: number | null, ids: number[]) =>
		postAction('reorderLinks', {
			categoryId: categoryId === null ? '' : String(categoryId),
			ids: ids.join(',')
		});

	function handleDragStart(event: DragEvent, link: LinkView) {
		if (!ui.reorderMode) return;
		draggingId = link.id;
		working = [...data.links];
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', String(link.id));
		}
	}

	function moveDragged(categoryId: number | null, beforeId: number | null) {
		if (draggingId === null || !working) return;

		const list = [...working];
		const from = list.findIndex((link) => link.id === draggingId);
		if (from === -1) return;

		const [moved] = list.splice(from, 1);
		const target = beforeId === null ? list.length : list.findIndex((link) => link.id === beforeId);
		list.splice(target === -1 ? list.length : target, 0, { ...moved, categoryId });
		working = list;
	}

	function handleDragOverTile(link: LinkView) {
		if (draggingId === null || link.id === draggingId) return;
		moveDragged(link.categoryId, link.id);
	}

	function handleDragOverGroup(event: DragEvent, categoryId: number | null) {
		if (draggingId === null) return;
		// The whole grid accepts the drop, the dragged tile included: after the
		// preview has moved it, that tile is exactly what sits under the cursor.
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';

		// Empty grid space only moves a tile into another category. Within its
		// own category the gaps between tiles would fling it to the end and back.
		if (event.target !== event.currentTarget) return;
		const dragged = working?.find((link) => link.id === draggingId);
		if (dragged && dragged.categoryId !== categoryId) moveDragged(categoryId, null);
	}

	function handleDrop(event: DragEvent) {
		// Without this, Firefox treats the drop as a link and navigates to it.
		if (draggingId !== null) event.preventDefault();
	}

	async function handleDragEnd(event: DragEvent) {
		const snapshot = working;
		draggingId = null;
		if (!snapshot) return;

		// Esc, or a drop outside every grid: the browser reports no drop, and
		// the previewed order must not be saved.
		if (event.dataTransfer?.dropEffect === 'none') {
			working = null;
			return;
		}

		const before = orderMap(data.links);
		const after = orderMap(snapshot);
		const changed = [...after].filter(
			([categoryId, ids]) => (before.get(categoryId) ?? []).join() !== ids.join()
		);

		try {
			for (const [categoryId, ids] of changed) await persistOrder(categoryId, ids);
			// Also after a failure, so the grid snaps back to what was saved.
			if (changed.length) await invalidateAll();
		} finally {
			working = null;
		}
	}

	/** Keyboard-reachable alternative to dragging. */
	async function nudge(link: LinkView, direction: -1 | 1) {
		const siblings = links.filter((entry) => entry.categoryId === link.categoryId);
		const index = siblings.findIndex((entry) => entry.id === link.id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= siblings.length) return;

		const ids = siblings.map((entry) => entry.id);
		[ids[index], ids[target]] = [ids[target], ids[index]];
		await persistOrder(link.categoryId, ids);
		await invalidateAll();
	}

	async function moveCategory(category: CategoryView, direction: -1 | 1) {
		const ids = data.categories.map((entry) => entry.id);
		const index = ids.indexOf(category.id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= ids.length) return;

		[ids[index], ids[target]] = [ids[target], ids[index]];
		await postAction('reorderCategories', { ids: ids.join(',') });
		await invalidateAll();
	}
</script>

<svelte:head><title>Linkify+</title></svelte:head>

<main class="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
	{#if data.tags.length}
		<div class="mb-6 flex flex-wrap items-center gap-1.5">
			{#each data.tags as tag (tag.id)}
				<button
					type="button"
					onclick={() => ui.toggleTag(tag.name)}
					aria-pressed={ui.activeTags.includes(tag.name)}
					style="--tag: {tagColor(tag.color)}"
					class="tag-chip rounded-full px-2.5 py-1 text-xs font-medium transition"
				>
					{tag.name}
				</button>
			{/each}
			{#if ui.filtering}
				<button
					type="button"
					onclick={() => ui.reset()}
					class="ml-1 text-xs text-slate-500 underline underline-offset-2"
				>
					Filter zurücksetzen
				</button>
			{/if}
		</div>
	{/if}

	{#if frequent.length}
		<section class="mb-8" aria-labelledby="group-frequent">
			<h2
				id="group-frequent"
				class="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase"
			>
				Häufig benutzt
			</h2>
			<div class="tile-grid">
				{#each frequent as link (link.id)}
					<LinkTile {link} {colors} onedit={(entry) => ui.openLinkDialog(entry)} />
				{/each}
			</div>
		</section>
	{/if}

	{#each groups as group (group.category?.id ?? 0)}
		<section class="mb-8" aria-labelledby="group-{group.category?.id ?? 'none'}">
			<div class="group/cat mb-3 flex items-center gap-1">
				<h2 id="group-{group.category?.id ?? 'none'}" class="flex items-center gap-2 text-sm font-semibold">
					{#if group.category}
						<CategoryIcon
							markup={group.category.iconSvg}
							fallback={group.category.icon}
							size="size-4"
						/>
					{/if}
					{group.category?.name ?? 'Ohne Kategorie'}
				</h2>

				<!-- Same idea as on the tiles: edit affordances on hover, no mode. -->
				<div
					class="flex items-center gap-0.5 opacity-0 transition group-focus-within/cat:opacity-100 group-hover/cat:opacity-100"
				>
					{#if group.category}
						<button
							type="button"
							onclick={() => ui.openCategoryDialog(group.category)}
							aria-label="Kategorie {group.category.name} bearbeiten"
							class="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
						>
							<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
							</svg>
						</button>
					{/if}
					<button
						type="button"
						onclick={() => ui.openLinkDialog(null, group.category?.id ?? null)}
						aria-label="Link in {group.category?.name ?? 'Ohne Kategorie'} anlegen"
						class="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
					>
						<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 5v14M5 12h14" />
						</svg>
					</button>
				</div>

				{#if ui.reorderMode && group.category}
					<button
						type="button"
						onclick={() => moveCategory(group.category!, -1)}
						aria-label="Kategorie nach oben"
						class="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
						>↑</button
					>
					<button
						type="button"
						onclick={() => moveCategory(group.category!, 1)}
						aria-label="Kategorie nach unten"
						class="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
						>↓</button
					>
				{/if}
			</div>

			<div
				class="tile-grid min-h-24 rounded-xl p-1 {draggingId !== null
					? 'ring-1 ring-slate-300 ring-dashed dark:ring-slate-700'
					: ''}"
				role="list"
				ondragover={(event) => handleDragOverGroup(event, group.category?.id ?? null)}
				ondrop={handleDrop}
			>
				{#each group.links as link (link.id)}
					<div class="group/tile relative h-full">
						<LinkTile
							{link}
							{colors}
							onedit={(entry) => ui.openLinkDialog(entry)}
							ondragstart={handleDragStart}
							ondragover={(_, entry) => handleDragOverTile(entry)}
							ondragend={handleDragEnd}
						/>
						{#if ui.reorderMode}
							<div
								class="absolute inset-x-0 -bottom-3 flex justify-center gap-1 opacity-0 transition group-focus-within/tile:opacity-100 group-hover/tile:opacity-100"
							>
								<button
									type="button"
									onclick={() => nudge(link, -1)}
									aria-label="{link.name} nach vorne"
									class="grid size-6 place-items-center rounded-full bg-slate-800 text-xs text-white dark:bg-slate-200 dark:text-slate-900"
									>←</button
								>
								<button
									type="button"
									onclick={() => nudge(link, 1)}
									aria-label="{link.name} nach hinten"
									class="grid size-6 place-items-center rounded-full bg-slate-800 text-xs text-white dark:bg-slate-200 dark:text-slate-900"
									>→</button
								>
							</div>
						{/if}
					</div>
				{/each}

				{#if !group.links.length}
					<p class="col-span-full self-center py-4 text-sm text-slate-400">
						Noch nichts hier — über <span class="font-medium">+</span> oben einen Link anlegen.
					</p>
				{/if}
			</div>
		</section>
	{/each}

	{#if !data.links.length}
		<div class="rounded-2xl bg-white p-10 text-center dark:bg-slate-900">
			<p class="text-slate-500">Noch keine Links.</p>
			<button
				type="button"
				onclick={() => ui.openLinkDialog()}
				class="bg-brand-600 hover:bg-brand-700 mt-4 rounded-lg px-4 py-2 text-sm font-medium text-white"
			>
				Ersten Link anlegen
			</button>
		</div>
	{:else if !visible.length}
		<p class="py-10 text-center text-slate-500">
			{#if ui.query.trim()}
				Keine Treffer für „{ui.query.trim()}“.
			{:else}
				Kein Link hat alle gewählten Tags.
			{/if}
		</p>
	{/if}
</main>

<LinkDialog
	bind:open={ui.linkDialog.open}
	link={ui.linkDialog.link}
	categories={data.categories}
	knownTags={data.tags}
	defaultCategoryId={ui.linkDialog.categoryId}
/>
<CategoryDialog bind:open={ui.categoryDialog.open} category={ui.categoryDialog.category} />
<TagDialog bind:open={ui.tagDialogOpen} tags={data.tags} />
