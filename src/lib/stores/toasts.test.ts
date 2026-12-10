import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toasts } from './toasts.svelte.ts';

describe('toasts', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		toasts.list = [];
	});
	afterEach(() => vi.useRealTimers());

	it('keeps one toast per kind, the newest', () => {
		toasts.show('first');
		toasts.show('second');
		toasts.show('broken', 'error');
		expect(toasts.list.map((toast) => toast.message)).toEqual(['second', 'broken']);
	});

	it('lets errors stay longer than confirmations', () => {
		toasts.show('saved');
		toasts.show('broken', 'error');
		vi.advanceTimersByTime(3000);
		expect(toasts.list.map((toast) => toast.message)).toEqual(['broken']);
		vi.advanceTimersByTime(5000);
		expect(toasts.list).toEqual([]);
	});

	it('can be dismissed early', () => {
		toasts.show('saved');
		toasts.dismiss(toasts.list[0].id);
		expect(toasts.list).toEqual([]);
	});
});
