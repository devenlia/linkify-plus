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
		nudging = false,
		selected = false,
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
		/** Move buttons sit inside the tile on touch screens; leaves room for them. */
		nudging?: boolean;
		/** Without it the tile is a plain launcher, also in edit mode. */
		onedit?: (link: LinkView) => void;
		/** The search result that Enter in the search box opens. */
		selected?: boolean;
		ondragstart?: (event: DragEvent, link: LinkView) => void;
		ondragover?: (event: DragEvent, link: LinkView) => void;
		ondragend?: (event: DragEvent) => void;
	} = $props();

	let anchor = $state<HTMLAnchorElement | null>(null);
	$effect(() => {
		if (selected) anchor?.scrollIntoView({ block: 'nearest' });
	});

	/** The name leads: tiles cut long names off, and this is where they can be read in full. */
	const tooltip = $derived(`${link.name}\n${link.description || link.url}`);

	const shape = $derived(
		variant === 'tile'
			? 'flex-col gap-2 rounded-tile p-3 text-center shadow-sm ring-1 ring-slate-900/5 hover:-translate-y-0.5 hover:shadow-md dark:ring-white/10 bg-white dark:bg-slate-900'
			: variant === 'compact'
				? 'min-h-11 gap-2.5 rounded-lg px-2.5 shadow-sm ring-1 ring-slate-900/5 hover:ring-slate-900/20 dark:ring-white/10 dark:hover:ring-white/25 bg-white dark:bg-slate-900'
				: 'gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800'
	);
	/** Room on the right for the pencil and, on touch, the move buttons. */
	const reserve = $derived(
		!ui.editMode || !onedit || variant === 'tile'
			? ''
			: nudging
				? 'pr-10 [@media(hover:none)]:pr-[6.75rem]'
				: 'pr-10'
	);
</script>

<div
	class="group relative h-full"
	draggable={ui.editMode && !!ondragstart}
	role={ui.editMode ? 'listitem' : undefined}
	ondragstart={(event) => ondragstart?.(event, link)}
	ondragover={(event) => ondragover?.(event, link)}
	ondragend={(event) => ondragend?.(event)}
>
	<a
		bind:this={anchor}
		href={link.url}
		data-selected={selected || undefined}
		target="_blank"
		rel="noopener noreferrer"
		title={tooltip}
		onclick={(event) => {
			// While editing, a link is something to change, not to open.
			if (ui.editMode && onedit) {
				event.preventDefault();
				onedit(link);
				return;
			}
			countClick(link.id);
		}}
		class="flex h-full scroll-mt-44 scroll-mb-4 items-center transition sm:scroll-mt-28 {shape} {reserve}
			{selected ? 'outline-brand-500 dark:outline-brand-400 outline-2 outline-offset-2' : ''}
			{ui.editMode && onedit ? 'cursor-grab active:cursor-grabbing' : ''}"
	>
		<LinkIcon {link} {plates} size={variant === 'tile' ? 'md' : variant === 'compact' ? 'sm' : 'row'} />
		<span
			data-link-name
			class="{variant === 'tile' ? 'line-clamp-2 font-medium' : 'min-w-0 truncate'} {variant === 'row'
				? 'text-[0.9375rem]'
				: 'text-sm'} {variant === 'compact' ? 'font-medium' : ''}">{link.name}</span
		>
		{#if link.tags.length}
			<span class="sr-only">{t.tile.tags(link.tags.join(', '))}</span>
			{#if variant !== 'tile' && !ui.editMode}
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

	<!-- Only in edit mode, and then always visible: there is no hover on a touch screen. -->
	{#if ui.editMode && onedit}
		<button
			type="button"
			onclick={() => onedit(link)}
			aria-label={t.tile.edit(link.name)}
			title={t.tile.edit(link.name)}
			class="absolute grid place-items-center rounded-full bg-slate-800 text-white shadow-md hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900
				{variant === 'tile' ? '-top-2 -right-2 size-7' : 'top-1/2 right-1.5 size-7 -translate-y-1/2'}"
		>
			<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
			</svg>
		</button>
	{/if}
</div>
