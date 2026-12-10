<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import type { IconMarkup } from '#lib/types.ts';

	let {
		open = $bindable(),
		onpick
	}: { open: boolean; onpick: (icon: IconMarkup | null) => void } = $props();

	const SETS = ['all', 'lucide', 'simple-icons'] as const;

	let dialog = $state<HTMLDialogElement | null>(null);
	let searchInput = $state<HTMLInputElement | null>(null);
	let query = $state('');
	let set = $state<'all' | 'lucide' | 'simple-icons'>('all');
	let icons = $state<IconMarkup[]>([]);
	let loading = $state(false);
	/** Guards against a slow response overwriting a newer one. */
	let request = 0;

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			query = '';
			set = 'all';
			dialog.showModal();
			searchInput?.focus();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	// Debounced, because the search runs server side — the icon sets are far
	// too large to ship to the browser.
	$effect(() => {
		if (!open) return;
		const q = query;
		const activeSet = set;
		const token = ++request;
		loading = true;

		const handle = setTimeout(async () => {
			try {
				const response = await fetch(
					`/api/icons?q=${encodeURIComponent(q)}&set=${activeSet}`
				);
				if (!response.ok || token !== request) return;
				icons = (await response.json()).icons as IconMarkup[];
			} catch {
				// Offline or aborted — keep whatever is on screen.
			} finally {
				if (token === request) loading = false;
			}
		}, 150);

		return () => clearTimeout(handle);
	});

	function pick(icon: IconMarkup | null) {
		onpick(icon);
		open = false;
	}
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-label={t.iconPicker.title}
	class="m-auto max-h-[80vh] w-[min(38rem,92vw)] overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<div class="flex max-h-[80vh] flex-col">
		<div class="border-b border-slate-200 p-4 dark:border-slate-800">
			<div class="flex items-center gap-2">
				<input
					bind:this={searchInput}
					bind:value={query}
					type="search"
					placeholder={t.iconPicker.search}
					aria-label={t.iconPicker.searchLabel}
					class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
				/>
				<button
					type="button"
					onclick={() => (open = false)}
					class="shrink-0 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
				>
					{t.common.close}
				</button>
			</div>

			<div class="mt-3 flex items-center gap-1.5">
				{#each SETS as entry (entry)}
					<button
						type="button"
						onclick={() => (set = entry)}
						aria-pressed={set === entry}
						class="rounded-full px-2.5 py-1 text-xs font-medium transition
							{set === entry
							? 'bg-brand-600 text-white'
							: 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}"
					>
						{t.iconPicker.sets[entry]}
					</button>
				{/each}
				<button
					type="button"
					onclick={() => pick(null)}
					class="ml-auto rounded-lg px-2.5 py-1 text-xs text-slate-500 dark:text-slate-400 underline underline-offset-2"
				>
					{t.iconPicker.none}
				</button>
			</div>
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto p-4">
			{#if icons.length}
				<div class="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
					{#each icons as icon (icon.id)}
						<button
							type="button"
							onclick={() => pick(icon)}
							title={icon.id}
							class="grid aspect-square place-items-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
						>
							<svg viewBox={icon.viewBox} class="size-5" aria-hidden="true">{@html icon.body}</svg>
						</button>
					{/each}
				</div>
			{:else if loading}
				<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.common.searching}</p>
			{:else}
				<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
					{t.iconPicker.noResults(query)}
				</p>
			{/if}
		</div>

		<div
			class="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 dark:border-slate-800"
		>
			{t.iconPicker.credits}
		</div>
	</div>
</dialog>
