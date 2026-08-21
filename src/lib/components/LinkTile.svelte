<script lang="ts">
	import LinkIcon from './LinkIcon.svelte';
	import { countClick, ui } from '$lib/stores/ui.svelte';
	import type { Link } from '$lib/types';

	let {
		link,
		onedit,
		ondragstart,
		ondragover,
		ondragend
	}: {
		link: Link;
		onedit: (link: Link) => void;
		ondragstart?: (event: DragEvent, link: Link) => void;
		ondragover?: (event: DragEvent, link: Link) => void;
		ondragend?: () => void;
	} = $props();

</script>

<div
	class="group relative h-full"
	draggable={ui.editMode}
	role={ui.editMode ? 'listitem' : undefined}
	ondragstart={(event) => ondragstart?.(event, link)}
	ondragover={(event) => ondragover?.(event, link)}
	ondragend={() => ondragend?.()}
>
	<a
		href={link.url}
		target="_blank"
		rel="noopener noreferrer"
		title={link.description || link.url}
		onclick={() => countClick(link.id)}
		class="flex h-full flex-col items-center gap-2 rounded-tile bg-white p-3 text-center shadow-sm ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 dark:ring-white/10
			{ui.editMode ? 'cursor-grab active:cursor-grabbing' : ''}"
	>
		<LinkIcon {link} />
		<span class="line-clamp-2 text-sm font-medium">{link.name}</span>
		{#if link.tags.length}
			<span class="line-clamp-1 text-[11px] text-slate-400">{link.tags.join(' · ')}</span>
		{/if}
	</a>

	{#if ui.editMode}
		<button
			type="button"
			onclick={() => onedit(link)}
			aria-label="{link.name} bearbeiten"
			class="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-slate-800 text-white shadow-md hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900"
		>
			<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
			</svg>
		</button>
	{/if}
</div>
