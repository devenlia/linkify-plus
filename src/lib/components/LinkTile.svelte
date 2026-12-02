<script lang="ts">
	import LinkIcon from './LinkIcon.svelte';
	import { countClick, ui } from '$lib/stores/ui.svelte';
	import { tagColor, type LinkView } from '$lib/types';

	let {
		link,
		colors,
		onedit,
		ondragstart,
		ondragover,
		ondragend
	}: {
		link: LinkView;
		/** Tag name to colour, so a tile does not have to carry its own copy. */
		colors: Map<string, string>;
		onedit: (link: LinkView) => void;
		ondragstart?: (event: DragEvent, link: LinkView) => void;
		ondragover?: (event: DragEvent, link: LinkView) => void;
		ondragend?: (event: DragEvent) => void;
	} = $props();
</script>

<div
	class="group relative h-full"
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
		onclick={() => countClick(link.id)}
		class="flex h-full flex-col items-center gap-2 rounded-tile bg-white p-3 text-center shadow-sm ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 dark:ring-white/10
			{ui.reorderMode ? 'cursor-grab active:cursor-grabbing' : ''}"
	>
		<LinkIcon {link} />
		<span class="line-clamp-2 text-sm font-medium">{link.name}</span>
		{#if link.tags.length}
			<span class="sr-only">Tags: {link.tags.join(', ')}</span>
		{/if}
	</a>

	<!-- Mirrors the edit button in the opposite corner. Decorative and click
	     through, so the dots never steal a click from the tile. -->
	{#if link.tags.length}
		<div class="pointer-events-none absolute -top-1 left-2.5 flex gap-1" aria-hidden="true">
			{#each link.tags as tag (tag)}
				<span
					class="size-2 rounded-full ring-2 ring-slate-100 dark:ring-slate-950"
					style="background: {tagColor(colors.get(tag))}"
				></span>
			{/each}
		</div>
	{/if}

	<!-- Editing needs no mode: the pencil appears on hover and on keyboard focus. -->
	<button
		type="button"
		onclick={() => onedit(link)}
		aria-label="{link.name} bearbeiten"
		class="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-slate-800 text-white opacity-0 shadow-md transition group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900"
	>
		<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
			<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
		</svg>
	</button>
</div>
