<script lang="ts">
	import LinkIcon from './LinkIcon.svelte';
	import { t } from '#lib/i18n/index.ts';
	import { countClick, ui } from '#lib/stores/ui.svelte.ts';
	import { tagColor, type LinkView } from '#lib/types.ts';

	let {
		link,
		colors,
		variant = 'tile',
		plates = true,
		controls = false,
		onedit,
		ondragstart,
		ondragover,
		ondragend
	}: {
		link: LinkView;
		/** Tag name to colour, so a tile does not have to carry its own copy. */
		colors: Map<string, string>;
		/**
		 * `tile`: icon above the name. `compact`: one line, icon left.
		 * `row`: a list entry inside a category card.
		 */
		variant?: 'tile' | 'compact' | 'row';
		plates?: boolean;
		/** Move buttons sit on the right edge of a one-line tile; keep the name clear of them. */
		controls?: boolean;
		onedit: (link: LinkView) => void;
		ondragstart?: (event: DragEvent, link: LinkView) => void;
		ondragover?: (event: DragEvent, link: LinkView) => void;
		ondragend?: (event: DragEvent) => void;
	} = $props();

	const shape = $derived(
		variant === 'tile'
			? 'flex-col gap-2 rounded-tile p-3 text-center shadow-sm ring-1 ring-slate-900/5 hover:-translate-y-0.5 hover:shadow-md dark:ring-white/10 bg-white dark:bg-slate-900'
			: variant === 'compact'
				? 'h-11 gap-2.5 rounded-lg px-2.5 shadow-sm ring-1 ring-slate-900/5 hover:ring-slate-900/20 dark:ring-white/10 dark:hover:ring-white/25 bg-white dark:bg-slate-900'
				: 'gap-2 rounded-md px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800'
	);
</script>

<div
	class="group relative h-full flex-1"
	draggable={ui.reorderMode}
	role={ui.reorderMode ? 'listitem' : undefined}
	ondragstart={(event) => ondragstart?.(event, link)}
	ondragover={(event) => ondragover?.(event, link)}
	ondragend={(event) => ondragend?.(event)}
>
	<a
		href={link.url}
		target="_blank"
		rel="noopener noreferrer"
		title={link.description || link.url}
		onclick={(event) => {
			// While arranging, a tap or a click is meant for the tile, not the link.
			if (ui.reorderMode) event.preventDefault();
			else countClick(link.id);
		}}
		class="flex h-full items-center transition {shape} {variant !== 'tile'
			? controls
				? 'pr-[3.75rem] touch:pr-[4.75rem]'
				: 'touch:pr-9'
			: ''}
			{ui.reorderMode ? 'cursor-grab active:cursor-grabbing' : ''}"
	>
		<LinkIcon {link} {plates} size={variant === 'tile' ? 'md' : variant === 'compact' ? 'sm' : 'xs'} />
		<span
			data-link-name
			class="text-sm {variant === 'tile' ? 'line-clamp-2 font-medium' : 'min-w-0 truncate'} {variant ===
			'compact'
				? 'font-medium'
				: ''}">{link.name}</span
		>
		{#if link.tags.length}
			<span class="sr-only">{t.tile.tags(link.tags.join(', '))}</span>
			{#if variant !== 'tile' && !controls}
				<span class="ml-auto flex shrink-0 gap-0.5 pl-1" aria-hidden="true">
					{#each link.tags as tag (tag)}
						<span class="size-1.5 rounded-full" style="background: {tagColor(colors.get(tag))}"></span>
					{/each}
				</span>
			{/if}
		{/if}
	</a>

	<!-- Mirrors the edit button in the opposite corner. Decorative and click
	     through, so the dots never steal a click from the tile. -->
	{#if link.tags.length && variant === 'tile'}
		<div class="pointer-events-none absolute -top-1 left-2.5 flex gap-1" aria-hidden="true">
			{#each link.tags as tag (tag)}
				<span
					class="size-2 rounded-full ring-2 ring-slate-100 dark:ring-slate-950"
					style="background: {tagColor(colors.get(tag))}"
				></span>
			{/each}
		</div>
	{/if}

	<!-- Editing needs no mode: the pencil appears on hover and on keyboard focus,
	     and stays visible on touch screens. Hidden while arranging, where the
	     move buttons take its place. -->
	{#if !ui.reorderMode}
		<button
			type="button"
			onclick={() => onedit(link)}
			aria-label={t.tile.edit(link.name)}
			class="absolute grid place-items-center rounded-full bg-slate-800 text-white opacity-0 shadow-md transition group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 touch:opacity-100 hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900
				touch:bg-transparent touch:text-slate-400 touch:shadow-none dark:touch:bg-transparent dark:touch:text-slate-500
				{variant === 'row'
					? 'top-1/2 right-1 size-6 -translate-y-1/2'
					: variant === 'compact'
						? 'touch:top-1/2 touch:right-1 touch:-translate-y-1/2 -top-2 -right-2 size-7'
						: 'touch:top-1 touch:right-1 -top-2 -right-2 size-7'}"
		>
			<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
			</svg>
		</button>
	{/if}
</div>
