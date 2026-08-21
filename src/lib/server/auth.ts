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

/**
 * Sessions are stateless: the cookie carries its own expiry and a signature.
 * That keeps logins alive across container restarts.
 */
function secret(): string {
	if (env.LINKIFY_SECRET) return env.LINKIFY_SECRET;
	let stored = getSetting('session_secret');
	if (!stored) {
		stored = randomBytes(32).toString('hex');
		setSetting('session_secret', stored);
	}
	return stored;
}

const sign = (value: string): string => createHmac('sha256', secret()).update(value).digest('hex');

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
	const [expires, signature] = token.split('.');
	if (!expires || !signature) return false;
	if (!/^\d+$/.test(expires) || Number(expires) < Date.now() / 1000) return false;
	return safeEqual(signature, sign(expires));
}

export function checkPassword(input: string): boolean {
	const expected = env.LINKIFY_PASSWORD;
	if (!expected) return false;
	// Hash both sides first so the comparison is length-independent.
	const digest = (value: string) => createHash('sha256').update(value).digest('hex');
	return safeEqual(digest(input), digest(expected));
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
