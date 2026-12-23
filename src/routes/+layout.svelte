<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Toaster from '#lib/components/Toaster.svelte';
	import { setLocale, t } from '#lib/i18n/index.ts';
	import { countClick, ui } from '#lib/stores/ui.svelte.ts';

	let { children, data } = $props();

	// Before any child renders. The language is fixed per instance, so reading
	// it once is all it takes.
	// svelte-ignore state_referenced_locally
	setLocale(data.lang);

	const chrome = $derived(page.url.pathname !== '/login');
	let searchInput = $state<HTMLInputElement | null>(null);

	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement | null;
		const typing = target?.matches('input, textarea, select, [contenteditable]');

		if (event.key === '/' && !typing) {
			event.preventDefault();
			searchInput?.focus();
		} else if (event.key === 'Escape' && typing && target === searchInput) {
			ui.reset();
		} else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && target === searchInput && ui.hits.length) {
			event.preventDefault();
			ui.moveHit(event.key === 'ArrowDown' ? 1 : -1);
		} else if (event.key === 'Escape' && ui.editMode && !typing && !document.querySelector('dialog[open]')) {
			ui.editMode = false;
		} else if (event.key === 'Enter' && target === searchInput && ui.topHit) {
			// Turns the search box into a launcher: type, hit Enter, done.
			event.preventDefault();
			countClick(ui.topHit.id);
			window.open(ui.topHit.url, '_blank', 'noopener,noreferrer');
		}
	}
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex min-h-full flex-col">
	{#if chrome}
		<header
			class="sticky top-0 z-10 border-b border-slate-900/5 bg-slate-100/80 backdrop-blur dark:border-white/10 dark:bg-slate-950/80"
		>
			<!-- On a phone the search box gets a row of its own instead of being squeezed between the logo and five buttons. -->
			<div
				class="mx-auto flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 max-sm:gap-x-1 {data.wide
					? 'max-w-[112rem]'
					: 'max-w-6xl'}"
			>
				<a href="/" class="mr-auto text-lg font-semibold tracking-tight whitespace-nowrap sm:mr-0">
					Linkify<span class="text-brand-500">+</span>
				</a>

				<div class="relative order-last mx-auto w-full basis-full sm:order-none sm:max-w-md sm:basis-auto">
					<svg
						viewBox="0 0 24 24"
						class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						<circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
					</svg>
					<input
						bind:this={searchInput}
						bind:value={ui.query}
						type="search"
						placeholder={t.header.search}
						aria-label={t.header.searchLabel}
						aria-describedby="search-hit"
						class="peer w-full min-w-0 rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-9 text-sm dark:border-slate-700 dark:bg-slate-900"
					/>
					<!-- The shortcut hint, only where there is a keyboard to press it on. -->
					<kbd
						aria-hidden="true"
						class="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-slate-300 px-1.5 font-sans text-xs text-slate-500 peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden dark:border-slate-700 dark:text-slate-400 [@media(hover:none)]:hidden"
						>/</kbd
					>
				</div>

				<!-- The one way into changing anything; outside it the page only launches links. -->
				<button
					type="button"
					onclick={() => (ui.editMode = !ui.editMode)}
					aria-pressed={ui.editMode}
					title={t.header.editTitle}
					class="inline-flex h-10 items-center sm:h-9 gap-1.5 rounded-lg px-3 text-sm font-medium
						{ui.editMode
						? 'bg-brand-600 hover:bg-brand-700 text-white'
						: 'hover:bg-slate-200 dark:hover:bg-slate-800'}"
				>
					{#if ui.editMode}
						<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.5">
							<path d="m5 12 5 5L20 7" />
						</svg>
						{t.header.done}
					{:else}
						<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
						</svg>
						{t.header.edit}
					{/if}
				</button>

				<button
					type="button"
					onclick={() => ui.openSettingsDialog()}
					aria-label={t.header.settings}
					title={t.header.settings}
					class="grid size-10 place-items-center sm:size-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
				>
					<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
						<path
							d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z"
						/>
						<circle cx="12" cy="12" r="3" />
					</svg>
				</button>

				<button
					type="button"
					onclick={() => ui.toggleTheme()}
					aria-label={t.header.toggleTheme}
					title={t.header.toggleTheme}
					class="grid size-10 place-items-center sm:size-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
				>
					{#if ui.dark}
						<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="4" /><path
								d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
							/>
						</svg>
					{:else}
						<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
						</svg>
					{/if}
				</button>

				{#if data.authEnabled}
					<form method="POST" action="/logout">
						<button
							type="submit"
							aria-label={t.header.logout}
							title={t.header.logout}
							class="grid size-10 place-items-center sm:size-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
						>
							<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M15 12H3m0 0 4-4m-4 4 4 4M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8" />
							</svg>
						</button>
					</form>
				{/if}
			</div>
			{#if ui.editMode}
				<div
					class="border-brand-500/30 bg-brand-50 text-brand-900 dark:bg-brand-900/40 dark:text-brand-100 border-t"
				>
					<div class="mx-auto flex flex-wrap {data.wide ? 'max-w-[112rem]' : 'max-w-6xl'} items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
						<span class="font-semibold">{t.header.editing}</span>
						<span class="text-brand-800 dark:text-brand-200 max-sm:hidden">{t.header.editHint}</span>
						<div class="ml-auto flex gap-2">
							<button
								type="button"
								onclick={() => ui.openTransferDialog()}
								class="border-brand-600/40 hover:bg-brand-100 dark:hover:bg-brand-900 rounded-md border px-2.5 py-1 text-xs font-medium"
							>
								{t.header.transfer}
							</button>
							<button
								type="button"
								onclick={() => ui.openTagDialog()}
								class="border-brand-600/40 hover:bg-brand-100 dark:hover:bg-brand-900 rounded-md border px-2.5 py-1 text-xs font-medium"
							>
								{t.header.manageTags}
							</button>
						</div>
					</div>
				</div>
			{/if}
		</header>
	{/if}

	<!-- Says which result Enter opens; the ring on the tile is only visible. -->
	<p id="search-hit" class="sr-only" aria-live="polite">
		{ui.topHit ? t.header.searchHit(ui.topHit.name) : ''}
	</p>

	{@render children()}

	<Toaster />
</div>
