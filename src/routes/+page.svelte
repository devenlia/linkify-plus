<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import CategoryDialog from '$lib/components/CategoryDialog.svelte';
	import LinkDialog from '$lib/components/LinkDialog.svelte';
	import LinkTile from '$lib/components/LinkTile.svelte';
	import { matchesFilter, ui } from '$lib/stores/ui.svelte';
	import type { Category, Link } from '$lib/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// Local copy that only exists during a drag, so the grid can preview the
	// new order before it is persisted.
	let working = $state<Link[] | null>(null);
	let draggingId = $state<number | null>(null);

	let linkDialogOpen = $state(false);
	let editingLink = $state<Link | null>(null);
	let dialogCategoryId = $state<number | null>(null);
	let categoryDialogOpen = $state(false);
	let editingCategory = $state<Category | null>(null);

	const links = $derived(working ?? data.links);
	const visible = $derived(links.filter((link) => matchesFilter(link, ui.query, ui.activeTags)));

	const groups = $derived.by(() => {
		const result: { category: Category | null; links: Link[] }[] = data.categories.map(
			(category) => ({
				category,
				links: visible.filter((link) => link.categoryId === category.id)
			})
		);
		const loose = visible.filter((link) => link.categoryId === null);
		if (loose.length || (ui.editMode && !ui.filtering)) {
			result.push({ category: null, links: loose });
		}
		return result;
	});

	const frequent = $derived(
		ui.filtering || ui.editMode
			? []
			: links
					.filter((link) => link.clickCount > 0)
					.toSorted(
						(a, b) =>
							b.clickCount - a.clickCount || (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0)
					)
					.slice(0, 8)
	);

	$effect(() => {
		ui.topHit = ui.filtering ? (visible[0] ?? null) : null;
	});

	function openLinkDialog(link: Link | null, categoryId: number | null = null) {
		editingLink = link;
		dialogCategoryId = categoryId;
		linkDialogOpen = true;
	}

	function openCategoryDialog(category: Category | null) {
		editingCategory = category;
		categoryDialogOpen = true;
	}

	function orderMap(list: Link[]): Map<number | null, number[]> {
		const map = new Map<number | null, number[]>();
		for (const link of list) {
			const entry = map.get(link.categoryId);
			if (entry) entry.push(link.id);
			else map.set(link.categoryId, [link.id]);
		}
		return map;
	}

	async function persistOrder(categoryId: number | null, ids: number[]) {
		const body = new FormData();
		body.set('categoryId', categoryId === null ? '' : String(categoryId));
		body.set('ids', ids.join(','));
		await fetch('?/reorderLinks', { method: 'POST', body });
	}

	function handleDragStart(event: DragEvent, link: Link) {
		if (!ui.editMode) return;
		draggingId = link.id;
		working = [...data.links];
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', String(link.id));
		}
	}

	function moveDragged(categoryId: number | null, beforeId: number | null) {
		if (draggingId === null || !working) return;

		const list = [...working];
		const from = list.findIndex((link) => link.id === draggingId);
		if (from === -1) return;

		const [moved] = list.splice(from, 1);
		const target = beforeId === null ? list.length : list.findIndex((link) => link.id === beforeId);
		list.splice(target === -1 ? list.length : target, 0, { ...moved, categoryId });
		working = list;
	}

	function handleDragOverTile(event: DragEvent, link: Link) {
		if (draggingId === null || link.id === draggingId) return;
		event.preventDefault();
		moveDragged(link.categoryId, link.id);
	}

	function handleDragOverGroup(event: DragEvent, categoryId: number | null) {
		// Only the empty space of the grid, never the tiles inside it.
		if (draggingId === null || event.target !== event.currentTarget) return;
		event.preventDefault();
		moveDragged(categoryId, null);
	}

	async function handleDragEnd() {
		const snapshot = working;
		draggingId = null;
		if (!snapshot) return;

		const before = orderMap(data.links);
		const after = orderMap(snapshot);
		const changed = [...after].filter(
			([categoryId, ids]) => (before.get(categoryId) ?? []).join() !== ids.join()
		);

		for (const [categoryId, ids] of changed) await persistOrder(categoryId, ids);
		if (changed.length) await invalidateAll();
		working = null;
	}

	/** Keyboard-reachable alternative to dragging. */
	async function nudge(link: Link, direction: -1 | 1) {
		const siblings = links.filter((entry) => entry.categoryId === link.categoryId);
		const index = siblings.findIndex((entry) => entry.id === link.id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= siblings.length) return;

		const ids = siblings.map((entry) => entry.id);
		[ids[index], ids[target]] = [ids[target], ids[index]];
		await persistOrder(link.categoryId, ids);
		await invalidateAll();
	}

	async function moveCategory(category: Category, direction: -1 | 1) {
		const ids = data.categories.map((entry) => entry.id);
		const index = ids.indexOf(category.id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= ids.length) return;

		[ids[index], ids[target]] = [ids[target], ids[index]];
		const body = new FormData();
		body.set('ids', ids.join(','));
		await fetch('?/reorderCategories', { method: 'POST', body });
		await invalidateAll();
	}
</script>

<svelte:head><title>Linkify+</title></svelte:head>

<main class="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
	{#if data.tags.length}
		<div class="mb-6 flex flex-wrap items-center gap-1.5">
			{#each data.tags as tag (tag)}
				<button
					type="button"
					onclick={() => ui.toggleTag(tag)}
					aria-pressed={ui.activeTags.includes(tag)}
					class="rounded-full px-2.5 py-1 text-xs font-medium transition
						{ui.activeTags.includes(tag)
						? 'bg-brand-600 text-white'
						: 'bg-white text-slate-600 ring-1 ring-slate-900/5 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-white/10'}"
				>
					{tag}
				</button>
			{/each}
			{#if ui.filtering}
				<button
					type="button"
					onclick={() => ui.reset()}
					class="ml-1 text-xs text-slate-500 underline underline-offset-2"
				>
					Filter zurücksetzen
				</button>
			{/if}
		</div>
	{/if}

	{#if frequent.length}
		<section class="mb-8">
			<h2 class="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
				Häufig benutzt
			</h2>
			<div class="tile-grid">
				{#each frequent as link (link.id)}
					<LinkTile {link} onedit={() => openLinkDialog(link)} />
				{/each}
			</div>
		</section>
	{/if}

	{#each groups as group (group.category?.id ?? 0)}
		<section class="mb-8">
			<div class="mb-3 flex items-center gap-2">
				<h2 class="flex items-center gap-2 text-sm font-semibold">
					{#if group.category?.icon}<span class="text-base">{group.category.icon}</span>{/if}
					{group.category?.name ?? 'Ohne Kategorie'}
				</h2>

				{#if ui.editMode && group.category}
					<button
						type="button"
						onclick={() => openCategoryDialog(group.category)}
						class="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
					>
						bearbeiten
					</button>
					<button
						type="button"
						onclick={() => moveCategory(group.category!, -1)}
						aria-label="Kategorie nach oben"
						class="rounded px-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100">↑</button
					>
					<button
						type="button"
						onclick={() => moveCategory(group.category!, 1)}
						aria-label="Kategorie nach unten"
						class="rounded px-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100">↓</button
					>
				{/if}
			</div>

			<div
				class="tile-grid min-h-24 rounded-xl p-1 {draggingId !== null
					? 'ring-1 ring-slate-300 ring-dashed dark:ring-slate-700'
					: ''}"
				role="list"
				ondragover={(event) => handleDragOverGroup(event, group.category?.id ?? null)}
			>
				{#each group.links as link (link.id)}
					<div class="group/tile relative h-full">
						<LinkTile
							{link}
							onedit={openLinkDialog}
							ondragstart={handleDragStart}
							ondragover={handleDragOverTile}
							ondragend={handleDragEnd}
						/>
						{#if ui.editMode}
							<div
								class="absolute inset-x-0 -bottom-3 flex justify-center gap-1 opacity-0 transition group-focus-within/tile:opacity-100 group-hover/tile:opacity-100"
							>
								<button
									type="button"
									onclick={() => nudge(link, -1)}
									aria-label="{link.name} nach vorne"
									class="grid size-6 place-items-center rounded-full bg-slate-800 text-xs text-white dark:bg-slate-200 dark:text-slate-900"
									>←</button
								>
								<button
									type="button"
									onclick={() => nudge(link, 1)}
									aria-label="{link.name} nach hinten"
									class="grid size-6 place-items-center rounded-full bg-slate-800 text-xs text-white dark:bg-slate-200 dark:text-slate-900"
									>→</button
								>
							</div>
						{/if}
					</div>
				{/each}

				{#if ui.editMode}
					<button
						type="button"
						onclick={() => openLinkDialog(null, group.category?.id ?? null)}
						class="grid place-items-center rounded-tile border-2 border-dashed border-slate-300 p-3 text-sm text-slate-500 hover:border-brand-500 hover:text-brand-600 dark:border-slate-700"
					>
						+ Link
					</button>
				{/if}
			</div>
		</section>
	{/each}

	{#if ui.editMode}
		<button
			type="button"
			onclick={() => openCategoryDialog(null)}
			class="hover:border-brand-500 hover:text-brand-600 rounded-xl border-2 border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 dark:border-slate-700"
		>
			+ Kategorie
		</button>
	{:else if !data.links.length}
		<div class="rounded-2xl bg-white p-10 text-center dark:bg-slate-900">
			<p class="text-slate-500">Noch keine Links.</p>
			<button
				type="button"
				onclick={() => (ui.editMode = true)}
				class="bg-brand-600 hover:bg-brand-700 mt-4 rounded-lg px-4 py-2 text-sm font-medium text-white"
			>
				Ersten Link anlegen
			</button>
		</div>
	{:else if !visible.length}
		<p class="py-10 text-center text-slate-500">Keine Treffer für „{ui.query}“.</p>
	{/if}
</main>

<LinkDialog
	bind:open={linkDialogOpen}
	link={editingLink}
	categories={data.categories}
	knownTags={data.tags}
	defaultCategoryId={dialogCategoryId}
/>
<CategoryDialog bind:open={categoryDialogOpen} category={editingCategory} />
