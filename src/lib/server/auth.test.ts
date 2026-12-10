import { createHash, createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	allowLoginAttempt,
	authEnabled,
	checkPassword,
	cookieOptions,
	createSessionToken,
	safeRedirectTarget,
	verifySessionToken
} from './auth';
import { getSetting } from './db/settings';

beforeEach(() => {
	vi.stubEnv('LINKIFY_PASSWORD', 'hunter2');
});

afterEach(() => {
	vi.useRealTimers();
});

describe('authEnabled', () => {
	it('follows LINKIFY_PASSWORD', () => {
		expect(authEnabled()).toBe(true);
		vi.stubEnv('LINKIFY_PASSWORD', '');
		expect(authEnabled()).toBe(false);
	});
});

describe('session tokens', () => {
	it('accepts a token it issued', () => {
		expect(verifySessionToken(createSessionToken())).toBe(true);
	});

	it('stores a generated secret once, so sessions survive restarts', () => {
		createSessionToken();
		const secret = getSetting('session_secret');
		expect(secret).toMatch(/^[0-9a-f]{64}$/);
		createSessionToken();
		expect(getSetting('session_secret')).toBe(secret);
	});

	it.each([
		['missing', undefined],
		['empty', ''],
		['garbage', 'not-a-token'],
		['without a signature', '9999999999.'],
		['with a short signature', '9999999999.abcd']
	])('rejects a %s token', (_, token) => {
		expect(verifySessionToken(token)).toBe(false);
	});

	it('rejects a tampered expiry', () => {
		const [, signature] = createSessionToken().split('.');
		expect(verifySessionToken(`9999999999.${signature}`)).toBe(false);
	});

	it('rejects trailing segments', () => {
		expect(verifySessionToken(`${createSessionToken()}.extra`)).toBe(false);
	});

	it('expires after 30 days', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
		const token = createSessionToken();

		vi.setSystemTime(new Date('2026-01-30T00:00:00Z'));
		expect(verifySessionToken(token)).toBe(true);

		vi.setSystemTime(new Date('2026-02-01T00:00:00Z'));
		expect(verifySessionToken(token)).toBe(false);
	});

	it('is invalidated by a password change', () => {
		const token = createSessionToken();
		vi.stubEnv('LINKIFY_PASSWORD', 'correct horse');
		expect(verifySessionToken(token)).toBe(false);
	});

	it('does not sign a fast hash of the password', () => {
		// Tokens up to 0.2 signed sha256(password); a leaked secret plus a
		// cookie made that an offline brute-force target.
		vi.stubEnv('LINKIFY_SECRET', 'secret');
		const [expires, signature] = createSessionToken().split('.');
		const fastHash = createHash('sha256').update('hunter2').digest('hex');
		const legacy = createHmac('sha256', 'secret').update(`${expires}:${fastHash}`).digest('hex');
		expect(signature).not.toBe(legacy);
		expect(verifySessionToken(`${expires}.${legacy}`)).toBe(false);
	});

	it('is invalidated by a new LINKIFY_SECRET', () => {
		vi.stubEnv('LINKIFY_SECRET', 'one');
		const token = createSessionToken();
		vi.stubEnv('LINKIFY_SECRET', 'two');
		expect(verifySessionToken(token)).toBe(false);
	});
});

describe('checkPassword', () => {
	it('compares against LINKIFY_PASSWORD', () => {
		expect(checkPassword('hunter2')).toBe(true);
		expect(checkPassword('hunter3')).toBe(false);
		expect(checkPassword('')).toBe(false);
	});

	it('never succeeds without a configured password', () => {
		vi.stubEnv('LINKIFY_PASSWORD', '');
		expect(checkPassword('')).toBe(false);
	});
});

describe('cookieOptions', () => {
	it('marks the cookie secure only over https', () => {
		expect(cookieOptions(new URL('https://links.lan/')).secure).toBe(true);
		expect(cookieOptions(new URL('http://links.lan/')).secure).toBe(false);
	});

	it('keeps the session out of scripts', () => {
		expect(cookieOptions(new URL('http://links.lan/'))).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			path: '/'
		});
	});
});

describe('safeRedirectTarget', () => {
	it.each([
		['/', '/'],
		['/settings', '/settings'],
		['/?q=grafana#top', '/?q=grafana#top'],
		['/%2F%2Fevil.com', '/%2F%2Fevil.com']
	])('keeps the local path %s', (value, expected) => {
		expect(safeRedirectTarget(value)).toBe(expected);
	});

	it.each([
		null,
		undefined,
		'',
		'https://evil.com',
		'//evil.com',
		// Browsers read a backslash as a slash: this is //evil.com.
		'/\\evil.com',
		'/\\/evil.com',
		// Tabs and newlines are stripped by the URL parser.
		'/\t/evil.com',
		'/\n/evil.com',
		'javascript:alert(1)'
	])('refuses %j', (value) => {
		expect(safeRedirectTarget(value)).toBe('/');
	});
});

describe('allowLoginAttempt', () => {
	it('allows ten attempts per minute and IP', () => {
		vi.useFakeTimers();
		for (let i = 0; i < 10; i++) expect(allowLoginAttempt('10.0.0.1')).toBe(true);
		expect(allowLoginAttempt('10.0.0.1')).toBe(false);
		// Another client is not affected.
		expect(allowLoginAttempt('10.0.0.2')).toBe(true);

		vi.advanceTimersByTime(60_001);
		expect(allowLoginAttempt('10.0.0.1')).toBe(true);
	});
});
