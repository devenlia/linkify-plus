import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sanitizeSvg, unsafePattern } from './svg-sanitize.mjs';

const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

describe('sanitizeSvg', () => {
	it('keeps ordinary artwork', () => {
		const svg = wrap(
			'<defs><linearGradient id="a"/></defs><style>.c{fill:#333}</style>' +
				'<use xlink:href="#a"/><image href="data:image/png;base64,AAAA"/><path style="&#10; fill: red" d="M0 0"/>'
		);
		expect(sanitizeSvg(svg)).toBe(svg);
	});

	it('removes scripts, foreignObject and event handlers', () => {
		const out = sanitizeSvg(
			wrap(
				'<script>alert(1)</script><script/><foreignObject><div/></foreignObject>' +
					'<path onclick="a()" d="M0 0"/><path onload=b() d="M0 0"/>'
			)
		);
		expect(out).toBe(wrap('<path d="M0 0"/><path d="M0 0"/>'));
	});

	it('does not let a removal splice a new script tag together', () => {
		const out = sanitizeSvg(wrap('<scr<script></script>ipt>alert(1)</script>'));
		expect(out).not.toMatch(/<script/i);
	});

	it('closes scripts whose end tag carries junk', () => {
		expect(sanitizeSvg(wrap('<script>alert(1)</script foo="bar">'))).not.toMatch(/alert/);
	});

	it('drops off-host and javascript: references but keeps fragments', () => {
		const out = sanitizeSvg(
			wrap(
				'<a href="javascript:alert(1)"><use xlink:href="https://evil.example/x.svg#a"/></a>' +
					"<a href='//evil.example'/><a href=javascript:alert(1)/><use href=\"#keep\"/>"
			)
		);
		expect(out).not.toMatch(/javascript|evil/);
		expect(out).toContain('href="#keep"');
	});

	it('rejects what it cannot strip safely', () => {
		expect(sanitizeSvg(wrap('<set attributeName="href" to="javascript:alert(1)"/>'))).toBe('');
		expect(sanitizeSvg(wrap('<a href="#x">&#106;avascript</a>'))).toBe('');
		expect(sanitizeSvg(wrap('<iframe src="x"/>'))).toBe('');
	});

	it('rejects anything that is not an svg', () => {
		expect(sanitizeSvg('<html><script>alert(1)</script></html>')).toBe('');
	});
});

// The vendored files are committed, so a hand-edited or stale logo would not
// go through the sync script again. Check what is actually served.
describe('static/logos', () => {
	const dir = new URL('../static/logos/', import.meta.url);

	it('contains only files the sanitiser accepts', () => {
		const unsafe = readdirSync(dir)
			.filter((file) => file.endsWith('.svg'))
			.filter((file) => unsafePattern(readFileSync(new URL(file, dir), 'utf8')));
		expect(unsafe).toEqual([]);
	});
});
