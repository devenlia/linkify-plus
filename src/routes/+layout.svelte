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
	let addOpen = $state(false);

	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement | null;
		const typing = target?.matches('input, textarea, select, [contenteditable]');

		if (event.key === 'Escape' && addOpen) {
			addOpen = false;
			return;
		}

		if (event.key === '/' && !typing) {
			event.preventDefault();
			searchInput?.focus();
		} else if (event.key === 'Escape' && typing && target === searchInput) {
			ui.reset();
		} else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && target === searchInput && ui.hits.length) {
			event.preventDefault();
			ui.moveHit(event.key === 'ArrowDown' ? 1 : -1);
		} else if (event.key === 'Enter' && target === searchInput && ui.topHit) {
			// Turns the search box into a launcher: type, hit Enter, done.
			event.preventDefault();
			countClick(ui.topHit.id);
			window.open(ui.topHit.url, '_blank', 'noopener,noreferrer');
		}
	}

	function add(what: 'link' | 'category' | 'tag') {
		addOpen = false;
		if (what === 'link') ui.openLinkDialog();
		else if (what === 'category') ui.openCategoryDialog();
		else ui.openTagDialog();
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

				<div class="relative">
					<button
						type="button"
						onclick={() => (addOpen = !addOpen)}
						aria-label={t.header.add}
						aria-haspopup="menu"
						aria-expanded={addOpen}
						class="bg-brand-600 hover:bg-brand-700 grid size-10 place-items-center sm:size-9 rounded-lg text-white"
					>
						<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 5v14M5 12h14" />
						</svg>
					</button>

					{#if addOpen}
						<!-- Full-screen catcher, so any click outside closes the menu. -->
						<button
							type="button"
							aria-label={t.header.closeMenu}
							tabindex="-1"
							onclick={() => (addOpen = false)}
							class="fixed inset-0 z-20 cursor-default"
						></button>

						<div
							role="menu"
							class="absolute top-full right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-900/10 dark:bg-slate-900 dark:ring-white/10"
						>
							<button
								type="button"
								role="menuitem"
								onclick={() => add('link')}
								class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
							>
								<svg viewBox="0 0 24 24" class="size-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" />
									<path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
								</svg>
								{t.header.addLink}
							</button>
							<button
								type="button"
								role="menuitem"
								onclick={() => add('category')}
								class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
							>
								<svg viewBox="0 0 24 24" class="size-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
								</svg>
								{t.header.addCategory}
							</button>
							<button
								type="button"
								role="menuitem"
								onclick={() => add('tag')}
								class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
							>
								<svg viewBox="0 0 24 24" class="size-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z" />
									<circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" stroke="none" />
								</svg>
								{t.header.manageTags}
							</button>
						</div>
					{/if}
				</div>

				<button
					type="button"
					onclick={() => (ui.reorderMode = !ui.reorderMode)}
					aria-pressed={ui.reorderMode}
					aria-label={t.header.reorder}
					title={t.header.reorderTitle}
					class="grid size-10 place-items-center sm:size-9 rounded-lg
						{ui.reorderMode
						? 'bg-brand-600 text-white'
						: 'hover:bg-slate-200 dark:hover:bg-slate-800'}"
				>
					<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M8 6 5 3 2 6M5 3v18M16 18l3 3 3-3M19 21V3" />
					</svg>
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
							class="grid size-10 place-items-center sm:size-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
						>
							<svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M15 12H3m0 0 4-4m-4 4 4 4M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8" />
							</svg>
						</button>
					</form>
				{/if}
			</div>
		</header>
	{/if}

	<!-- Says which result Enter opens; the ring on the tile is only visible. -->
	<p id="search-hit" class="sr-only" aria-live="polite">
		{ui.topHit ? t.header.searchHit(ui.topHit.name) : ''}
	</p>

	{@render children()}

	<Toaster />
</div>
