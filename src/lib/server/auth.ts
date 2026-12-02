import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { getSetting, setSetting } from './db/settings';

export const SESSION_COOKIE = 'lp_session';
const MAX_AGE = 60 * 60 * 24 * 30;

export const COOKIE_PATH = '/';

/**
 * `secure` follows the actual request protocol rather than the build mode:
 * plenty of homelab setups serve Linkify+ over plain HTTP on the LAN, and a
 * Secure cookie would never be sent back there.
 */
export function cookieOptions(url: URL) {
	return {
		path: COOKIE_PATH,
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: MAX_AGE
	} as const;
}

/** Without a password the app is open — intentional for trusted networks. */
export function authEnabled(): boolean {
	return Boolean(env.LINKIFY_PASSWORD);
}

/** The generated secret never changes once stored, so one lookup is enough. */
let storedSecret: string | null = null;

/**
 * Sessions are stateless: the cookie carries its own expiry and a signature.
 * That keeps logins alive across container restarts.
 */
function secret(): string {
	if (env.LINKIFY_SECRET) return env.LINKIFY_SECRET;
	if (storedSecret) return storedSecret;
	let stored = getSetting('session_secret');
	if (!stored) {
		stored = randomBytes(32).toString('hex');
		setSetting('session_secret', stored);
	}
	storedSecret = stored;
	return stored;
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/**
 * The password is part of what is signed, so changing it logs out every
 * existing session — the reason one usually changes a password.
 */
const sign = (expires: string): string =>
	createHmac('sha256', secret())
		.update(`${expires}:${sha256(env.LINKIFY_PASSWORD ?? '')}`)
		.digest('hex');

function safeEqual(a: string, b: string): boolean {
	const left = Buffer.from(a);
	const right = Buffer.from(b);
	if (left.length !== right.length) return false;
	return timingSafeEqual(left, right);
}

export function createSessionToken(): string {
	const expires = Math.floor(Date.now() / 1000) + MAX_AGE;
	return `${expires}.${sign(String(expires))}`;
}

export function verifySessionToken(token: string | undefined): boolean {
	if (!token) return false;
	const match = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(token);
	if (!match) return false;
	const [, expires, signature] = match;
	if (Number(expires) < Date.now() / 1000) return false;
	return safeEqual(signature, sign(expires));
}

export function checkPassword(input: string): boolean {
	const expected = env.LINKIFY_PASSWORD;
	if (!expected) return false;
	// Hash both sides first so the comparison is length-independent.
	return safeEqual(sha256(input), sha256(expected));
}

const REDIRECT_BASE = 'http://linkify.invalid';

/**
 * Turns a `redirectTo` value into a same-origin path, so it cannot be used as
 * an open redirect. Parsing it the way a browser would is the only reliable
 * check: `//evil.com`, `/\evil.com` and `/\t/evil.com` all leave the origin.
 */
export function safeRedirectTarget(value: string | null | undefined): string {
	if (!value || !value.startsWith('/')) return '/';
	try {
		const url = new URL(value, REDIRECT_BASE);
		if (url.origin !== REDIRECT_BASE) return '/';
		return `${url.pathname}${url.search}${url.hash}`;
	} catch {
		return '/';
	}
}

const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 10;

/** Cheap in-memory throttle for the login form. */
export function allowLoginAttempt(ip: string): boolean {
	const now = Date.now();
	const entry = attempts.get(ip);
	if (!entry || entry.resetAt < now) {
		attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
		if (attempts.size > 1000) {
			for (const [key, value] of attempts) if (value.resetAt < now) attempts.delete(key);
		}
		return true;
	}
	entry.count += 1;
	return entry.count <= MAX_ATTEMPTS;
}
