<script lang="ts">
	import { t } from '#lib/i18n/index.ts';

	let {
		open = $bindable(),
		onpick
	}: { open: boolean; onpick: (name: string) => void } = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let searchInput = $state<HTMLInputElement | null>(null);
	let query = $state('');
	let logos = $state<string[]>([]);
	let loading = $state(false);
	let request = 0;

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			query = '';
			dialog.showModal();
			searchInput?.focus();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	$effect(() => {
		if (!open) return;
		const q = query;
		const token = ++request;
		loading = true;

		const handle = setTimeout(async () => {
			try {
				const response = await fetch(`/api/logos?q=${encodeURIComponent(q)}`);
				if (!response.ok || token !== request) return;
				logos = (await response.json()).logos as string[];
			} catch {
				// Keep whatever is on screen.
			} finally {
				if (token === request) loading = false;
			}
		}, 150);

		return () => clearTimeout(handle);
	});

	const label = (name: string) => name.replace(/-/g, ' ');

	function pick(name: string) {
		onpick(name);
		open = false;
	}
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-label={t.logoPicker.title}
	class="m-auto max-h-[80vh] w-[min(40rem,92vw)] overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<div class="flex max-h-[80vh] flex-col">
		<div class="flex items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
			<input
				bind:this={searchInput}
				bind:value={query}
				type="search"
				placeholder={t.logoPicker.search}
				aria-label={t.logoPicker.searchLabel}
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

		<div class="min-h-0 flex-1 overflow-y-auto p-4">
			{#if logos.length}
				<div class="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2">
					{#each logos as name (name)}
						<button
							type="button"
							onclick={() => pick(name)}
							title={name}
							class="flex flex-col items-center gap-1.5 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
						>
							<img
								src="/logos/{name}.svg"
								alt=""
								loading="lazy"
								class="size-8 object-contain"
							/>
							<span class="line-clamp-2 text-center text-[10px] leading-tight text-slate-500 dark:text-slate-400">
								{label(name)}
							</span>
						</button>
					{/each}
				</div>
			{:else if loading}
				<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.common.searching}</p>
			{:else}
				<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.logoPicker.noResults(query)}</p>
			{/if}
		</div>

		<div
			class="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 dark:border-slate-800"
		>
			{t.logoPicker.credits}
		</div>
	</div>
</dialog>
