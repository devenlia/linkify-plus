import { describe, expect, it } from 'vitest';
import {
	faviconErrorMessage,
	iconModeOf,
	isIconifyId,
	isImageUrl,
	TAG_COLORS,
	tagColor
} from './types';

describe('iconModeOf', () => {
	it.each([
		[null, 'auto'],
		[undefined, 'auto'],
		['', 'auto'],
		['   ', 'auto'],
		['lucide:server', 'icon'],
		['simple-icons:proxmox', 'icon'],
		['logo:jellyfin', 'logo'],
		['https://example.com/logo.png', 'logo'],
		['🚀', 'logo']
	])('%j → %s', (value, mode) => {
		expect(iconModeOf(value)).toBe(mode);
	});
});

describe('isIconifyId', () => {
	it('accepts icon-library ids only', () => {
		expect(isIconifyId('lucide:server')).toBe(true);
		expect(isIconifyId('logo:jellyfin')).toBe(false);
		expect(isIconifyId('https://example.com/a.png')).toBe(false);
		expect(isIconifyId('🚀')).toBe(false);
		expect(isIconifyId('')).toBe(false);
		expect(isIconifyId(null)).toBe(false);
	});
});

describe('isImageUrl', () => {
	it('recognises absolute and protocol-relative URLs', () => {
		expect(isImageUrl('https://a.lan/x.png')).toBe(true);
		expect(isImageUrl('HTTP://a.lan/x.png')).toBe(true);
		expect(isImageUrl('//a.lan/x.png')).toBe(true);
		expect(isImageUrl('  https://a.lan/x.png ')).toBe(true);
		expect(isImageUrl('🚀')).toBe(false);
		expect(isImageUrl('javascript:alert(1)')).toBe(false);
	});
});

describe('tagColor', () => {
	it('keeps a stored colour', () => {
		expect(tagColor('#123456')).toBe('#123456');
	});

	it('falls back to the same palette entry every time', () => {
		expect(tagColor(null)).toBe(tagColor(undefined));
		expect(TAG_COLORS).toContain(tagColor(null));
	});
});

describe('faviconErrorMessage', () => {
	it('is null without an error', () => {
		expect(faviconErrorMessage(null)).toBeNull();
	});

	it('explains every failure code in German', () => {
		expect(faviconErrorMessage('cert')).toMatch(/LINKIFY_INSECURE_TLS/);
		expect(faviconErrorMessage('dns')).toMatch(/Hostname/);
	});

	it('falls back for codes stored by a newer or older version', () => {
		// The column is plain TEXT, so anything can come back from the database.
		expect(faviconErrorMessage('bogus' as never)).toBe(faviconErrorMessage('network'));
	});
});
