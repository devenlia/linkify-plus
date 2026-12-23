<script lang="ts">
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import CategoryDialog from '#lib/components/CategoryDialog.svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import LinkDialog from '#lib/components/LinkDialog.svelte';
	import LinkTile from '#lib/components/LinkTile.svelte';
	import SettingsDialog from '#lib/components/SettingsDialog.svelte';
	import TagDialog from '#lib/components/TagDialog.svelte';
	import { resultError } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';
	import { toasts } from '#lib/stores/toasts.svelte.ts';
	import { collapsedCookie } from '#lib/collapsed.ts';
	import { columnCount, COLUMNS_COOKIE, packColumns } from '#lib/columns.ts';
	import { matchesFilter, ui } from '#lib/stores/ui.svelte.ts';
	import { sortLinks, tagColor, UNCATEGORIZED, type CategoryView, type LinkView } from '#lib/types.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// Local copy that only exists during a drag, so the grid can preview the
	// new order before it is persisted.
	let working = $state<LinkView[] | null>(null);
	let draggingId = $state<number | null>(null);

	const links = $derived(working ?? data.links);
	const visible = $derived(links.filter((link) => matchesFilter(link, ui.query, ui.activeTags)));
	/** Tag name to colour, looked up once instead of per tile. */
	const colors = $derived(new Map(data.tags.map((tag) => [tag.name, tag.color])));

	const settings = $derived(data.settings);
	const layout = $derived(settings.layout);
	const plates = $derived(settings.iconPlates === 'auto');
	const variant = $derived(
		layout === 'comfortable' ? 'tile' : layout === 'compact' ? 'compact' : 'row'
	);

	type Group = { category: CategoryView | null; links: LinkView[]; children: Group[] };

	const groups = $derived.by(() => {
		const byCategory = new Map<number | null, LinkView[]>();
		for (const link of visible) {
			const list = byCategory.get(link.categoryId);
			if (list) list.push(link);
			else byCategory.set(link.categoryId, [link]);
		}
		const groupOf = (category: CategoryView): Group => ({
			category,
			links: sortLinks(byCategory.get(category.id) ?? [], category.sortMode),
			children: []
		});
		// While searching, a category without hits is noise — and its "nothing
		// here yet" hint would be plainly wrong.
		const keep = (group: Group) => !ui.filtering || group.links.length || group.children.length;

		const result: Group[] = data.categories
			.filter((category) => category.parentId === null)
			.map((category) => {
				const group = groupOf(category);
				group.children = data.categories
					.filter((child) => child.parentId === category.id)
					.map(groupOf)
					.filter(keep);
				return group;
			})
			.filter(keep);

		const loose = byCategory.get(null) ?? [];
		if (loose.length || (ui.editMode && !ui.filtering)) {
			result.push({ category: null, links: loose, children: [] });
		}
		return result;
	});

	/*
	 * Folded categories. Editing and searching show everything: a link cannot
	 * be dragged into, or found in, a category that is folded away.
	 */
	const collapsible = $derived(!ui.editMode && !ui.filtering);
	let collapsed = $derived(new Set(data.collapsed));
	const groupId = (group: Group) => group.category?.id ?? UNCATEGORIZED;
	const isOpen = (group: Group) => !collapsible || !collapsed.has(groupId(group));

	function toggleGroup(group: Group) {
		const id = groupId(group);
		// Ids of deleted categories are dropped on the way.
		const known = new Set([UNCATEGORIZED, ...data.categories.map((category) => category.id)]);
		const next = new Set([...collapsed].filter((entry) => known.has(entry)));
		if (!next.delete(id)) next.add(id);
		collapsed = next;
		document.cookie = collapsedCookie(next);
	}

	/** A parent that only holds subcategories needs no empty grid of its own. */
	const showsOwnGrid = (group: Group) =>
		group.links.length > 0 || !group.children.length || (ui.editMode && !ui.filtering);

	/*
	 * Column view. The board reports its width; which card sits in which
	 * column is computed from data. The weights come from the saved links, not
	 * the drag preview, so a card never hops to another column mid-drag.
	 */
	let board = $state<HTMLElement | null>(null);
	let fittingColumns = $state<number | null>(null);
	$effect(() => {
		const element = board;
		if (!element) return;
		const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
		const observer = new ResizeObserver(([entry]) => {
			const fit = columnCount(entry.contentRect.width, remPx);
			if (fit === fittingColumns) return;
			fittingColumns = fit;
			document.cookie = `${COLUMNS_COOKIE}=${fit}; path=/; max-age=31536000; samesite=lax`;
		});
		observer.observe(element);
		return () => observer.disconnect();
	});

	const savedCounts = $derived.by(() => {
		const counts = new Map<number | null, number>();
		for (const link of data.links) {
			if (!matchesFilter(link, ui.query, ui.activeTags)) continue;
			counts.set(link.categoryId, (counts.get(link.categoryId) ?? 0) + 1);
		}
		return counts;
	});

	/**
	 * Rough card height in rows: header, sub-headers, links (an empty list counts
	 * as one). Folding is ignored on purpose, so it never moves a card elsewhere.
	 */
	function weightOf(group: Group): number {
		const rows = (category: CategoryView | null) =>
			Math.max(1, savedCounts.get(category?.id ?? null) ?? 0);
		return (
			1.5 +
			(showsOwnGrid(group) ? rows(group.category) : 0) +
			group.children.reduce((sum, child) => sum + 1.5 + rows(child.category), 0)
		);
	}

	const columns = $derived.by(() => {
		if (layout !== 'columns') return [];
		const count = Math.max(1, Math.min(fittingColumns ?? data.columnsHint, groups.length));
		return packColumns(groups.map(weightOf), count).map((indices) =>
			indices.map((index) => groups[index])
		);
	});

	/** Columns the frequent grid currently has, so it shows whole rows only. */
	let frequentGrid = $state<HTMLElement | null>(null);
	let frequentColumns = $state(6);
	$effect(() => {
		const grid = frequentGrid;
		if (!grid) return;
		const observer = new ResizeObserver(() => {
			const tracks = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean);
			frequentColumns = Math.max(1, tracks.length);
		});
		observer.observe(grid);
		return () => observer.disconnect();
	});

	const frequent = $derived(
		ui.filtering || ui.editMode || !settings.frequentRows
			? []
			: links
					.filter((link) => link.clickCount > 0)
					.toSorted(
						(a, b) =>
							b.clickCount - a.clickCount || (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0)
					)
					.slice(0, frequentColumns * settings.frequentRows)
	);

	/** Results in the order they are on screen, which is not the stored order. */
	const hits = $derived(
		groups.flatMap((group) => [group.links, ...group.children.map((child) => child.links)].flat())
	);
	$effect(() => {
		ui.hits = ui.filtering ? hits : [];
		ui.hitIndex = 0;
	});

	function orderMap(list: LinkView[]): Map<number | null, number[]> {
		const map = new Map<number | null, number[]>();
		for (const link of list) {
			const entry = map.get(link.categoryId);
			if (entry) entry.push(link.id);
			else map.set(link.categoryId, [link.id]);
		}
		return map;
	}

	/**
	 * Calls a form action directly. The accept header makes SvelteKit answer
	 * with the action result instead of rendering the whole page again.
	 * Every caller reloads the data afterwards, which puts the grid back to
	 * what the server actually saved; a failure only needs to be said out loud,
	 * or the order snaps back without a word.
	 */
	async function postAction(action: string, fields: Record<string, string>): Promise<void> {
		const body = new FormData();
		for (const [key, value] of Object.entries(fields)) body.set(key, value);
		let message: string | null;
		try {
			const response = await fetch(`?/${action}`, {
				method: 'POST',
				body,
				headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
			});
			message =
				response.status === 401
					? t.common.sessionExpired
					: response.ok
						? resultError(deserialize(await response.text()), t.toast.orderFailed)
						: t.toast.orderFailed;
		} catch {
			message = t.common.unreachable;
		}
		if (message) toasts.show(message, 'error');
	}

	const persistOrder = (categoryId: number | null, ids: number[]) =>
		postAction('reorderLinks', {
			categoryId: categoryId === null ? '' : String(categoryId),
			ids: ids.join(',')
		});

	function handleDragStart(event: DragEvent, link: LinkView) {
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

	function handleDragOverTile(link: LinkView) {
		if (draggingId === null || link.id === draggingId) return;
		moveDragged(link.categoryId, link.id);
	}

	function handleDragOverGroup(event: DragEvent, categoryId: number | null) {
		if (draggingId === null) return;
		// The whole grid accepts the drop, the dragged tile included: after the
		// preview has moved it, that tile is exactly what sits under the cursor.
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';

		// Empty grid space only moves a tile into another category. Within its
		// own category the gaps between tiles would fling it to the end and back.
		if (event.target !== event.currentTarget) return;
		const dragged = working?.find((link) => link.id === draggingId);
		if (dragged && dragged.categoryId !== categoryId) moveDragged(categoryId, null);
	}

	function handleDrop(event: DragEvent) {
		// Without this, Firefox treats the drop as a link and navigates to it.
		if (draggingId !== null) event.preventDefault();
	}

	async function handleDragEnd(event: DragEvent) {
		const snapshot = working;
		draggingId = null;
		if (!snapshot) return;

		// Esc, or a drop outside every grid: the browser reports no drop, and
		// the previewed order must not be saved.
		if (event.dataTransfer?.dropEffect === 'none') {
			working = null;
			return;
		}

		const before = orderMap(data.links);
		const after = orderMap(snapshot);
		const changed = [...after].filter(
			([categoryId, ids]) => (before.get(categoryId) ?? []).join() !== ids.join()
		);

		try {
			for (const [categoryId, ids] of changed) await persistOrder(categoryId, ids);
			// Also after a failure, so the grid snaps back to what was saved.
			if (changed.length) await invalidateAll();
		} finally {
			working = null;
		}
	}

	/** Keyboard-reachable alternative to dragging. */
	async function nudge(link: LinkView, direction: -1 | 1) {
		const siblings = links.filter((entry) => entry.categoryId === link.categoryId);
		const index = siblings.findIndex((entry) => entry.id === link.id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= siblings.length) return;

		const ids = siblings.map((entry) => entry.id);
		[ids[index], ids[target]] = [ids[target], ids[index]];
		await persistOrder(link.categoryId, ids);
		await invalidateAll();
	}

	async function moveCategory(category: CategoryView, direction: -1 | 1) {
		// Only among its siblings: top-level categories, or the subcategories of
		// one parent.
		const ids = data.categories
			.filter((entry) => entry.parentId === category.parentId)
			.map((entry) => entry.id);
		const index = ids.indexOf(category.id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= ids.length) return;

		[ids[index], ids[target]] = [ids[target], ids[index]];
		await postAction('reorderCategories', { ids: ids.join(',') });
		await invalidateAll();
	}
</script>

<svelte:head><title>Linkify+</title></svelte:head>

{#snippet title(group: Group, name: string)}
	<!--
		Always the same element, only disabled where nothing folds, and the header
		around it keeps its width: either change would break the browser's scroll
		anchoring, and the page would jump when edit mode changes the height above.
		The ::after covers the count and the chevron, so the whole header is the
		target.
	-->
	<button
		type="button"
		disabled={!collapsible}
		onclick={() => toggleGroup(group)}
		aria-expanded={collapsible ? isOpen(group) : undefined}
		class="rounded text-left [text-transform:inherit] {collapsible
			? 'hover:text-brand-700 dark:hover:text-brand-300 after:absolute after:inset-x-0 after:-inset-y-1'
			: ''}">{name}</button
	>
{/snippet}

{#snippet header(group: Group, level: 2 | 3)}
	{@const id = group.category?.id ?? 'none'}
	{@const name = group.category?.name ?? t.dashboard.uncategorized}
	<div
		class="group/cat relative flex items-center gap-1 {layout === 'columns' ? '' : 'w-fit max-w-full'} {level === 3
			? 'mb-1.5'
			: layout === 'columns'
				? 'mb-1.5 px-1.5'
				: 'mb-2'}"
	>
		{#if level === 2}
			<h2
				id="group-{id}"
				class="flex min-w-0 items-center gap-2 font-semibold {layout === 'columns' ? 'text-base' : 'text-sm'}"
			>
				{#if group.category}
					<CategoryIcon markup={group.category.iconSvg} fallback={group.category.icon} size="size-4" />
				{/if}
				{@render title(group, name)}
			</h2>
		{:else}
			<h3
				id="group-{id}"
				class="text-xs font-semibold text-slate-600 dark:text-slate-400 {layout === 'columns'
					? 'px-1.5 tracking-wide uppercase'
					: ''}"
			>
				{@render title(group, name)}
			</h3>
		{/if}
		<span class="text-xs text-slate-600 dark:text-slate-400" aria-hidden="true">
			{group.links.length + group.children.reduce((sum, child) => sum + child.links.length, 0)}
		</span>
		{#if collapsible}
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				class="size-4 shrink-0 text-slate-500 transition-transform dark:text-slate-400 {layout === 'columns'
					? 'ml-auto'
					: ''} {isOpen(group) ? '' : '-rotate-90'}"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<path d="m6 9 6 6 6-6" />
			</svg>
		{/if}

		{#if ui.editMode && group.category}
			{@const category = group.category}
			<div class="flex items-center gap-0.5">
				<button
					type="button"
					onclick={() => ui.openCategoryDialog(category)}
					aria-label={t.dashboard.editCategory(name)}
					title={t.dashboard.editCategory(name)}
					class="grid size-7 place-items-center rounded-md text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
				>
					<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
					</svg>
				</button>
				{#if category.parentId === null && !ui.filtering}
					<!-- Subcategories go one level deep, so only top-level categories offer this. -->
					<button
						type="button"
						onclick={() => ui.openCategoryDialog(null, category.id)}
						aria-label={t.dashboard.addSubcategoryTo(name)}
						title={t.dashboard.addSubcategoryTo(name)}
						class="grid size-7 place-items-center rounded-md text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
					>
						<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 5v14M5 12h14" />
						</svg>
					</button>
				{/if}
				<button
					type="button"
					onclick={() => moveCategory(category, -1)}
					aria-label={t.dashboard.categoryUp}
					title={t.dashboard.categoryUp}
					class="grid size-7 place-items-center rounded-md text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
					>↑</button
				>
				<button
					type="button"
					onclick={() => moveCategory(category, 1)}
					aria-label={t.dashboard.categoryDown}
					title={t.dashboard.categoryDown}
					class="grid size-7 place-items-center rounded-md text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
					>↓</button
				>
				{#if category.sortMode !== 'manual'}
					<!-- Says why links here cannot be dragged into place. -->
					<span
						class="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
					>
						{t.dashboard.sortedBy(t.sortModes[category.sortMode])}
					</span>
				{/if}
			</div>
		{/if}
	</div>
{/snippet}

<!-- Arrows follow the list's direction: rows stack, and compact tiles stack on a phone. -->
{#snippet arrow(direction: -1 | 1)}
	{#if variant === 'row'}
		{direction < 0 ? '↑' : '↓'}
	{:else if variant === 'compact'}
		<span class="max-sm:hidden">{direction < 0 ? '←' : '→'}</span><span class="sm:hidden"
			>{direction < 0 ? '↑' : '↓'}</span
		>
	{:else}
		{direction < 0 ? '←' : '→'}
	{/if}
{/snippet}

{#snippet grid(group: Group)}
	{@const manual = !group.category || group.category.sortMode === 'manual'}
	<div
		class="{layout === 'columns'
			? 'flex min-h-8 flex-col gap-1'
			: layout === 'compact'
				? `tile-grid-compact min-h-14 ${ui.editMode ? 'max-sm:grid-cols-1' : ''}`
				: 'tile-grid min-h-24'} rounded-xl p-1 {draggingId !== null
			? 'ring-1 ring-slate-300 ring-dashed dark:ring-slate-700'
			: ''}"
		role="list"
		ondragover={(event) => handleDragOverGroup(event, group.category?.id ?? null)}
		ondrop={handleDrop}
	>
		{#each group.links as link (link.id)}
			<div class="group/tile relative h-full">
				<LinkTile
					{link}
					{colors}
					{plates}
					{variant}
					nudging={ui.editMode && manual}
					selected={ui.topHit?.id === link.id}
					onedit={(entry) => ui.openLinkDialog(entry)}
					ondragstart={handleDragStart}
					ondragover={(_, entry) => handleDragOverTile(entry)}
					ondragend={handleDragEnd}
				/>
				{#if ui.editMode && manual}
					<div
						class="pointer-events-none absolute flex gap-1 opacity-0 transition group-has-[:focus-visible]/tile:pointer-events-auto group-has-[:focus-visible]/tile:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100
							{variant === 'tile'
							? 'inset-x-0 -bottom-3 justify-center'
							: 'top-1/2 right-10 -translate-y-1/2'}"
					>
						<button
							type="button"
							onclick={() => nudge(link, -1)}
							aria-label={t.dashboard.linkEarlier(link.name)}
							title={t.dashboard.linkEarlier(link.name)}
							class="grid size-6 place-items-center rounded-full bg-slate-800 text-xs text-white dark:bg-slate-200 dark:text-slate-900 [@media(hover:none)]:size-7"
							>{@render arrow(-1)}</button
						>
						<button
							type="button"
							onclick={() => nudge(link, 1)}
							aria-label={t.dashboard.linkLater(link.name)}
							title={t.dashboard.linkLater(link.name)}
							class="grid size-6 place-items-center rounded-full bg-slate-800 text-xs text-white dark:bg-slate-200 dark:text-slate-900 [@media(hover:none)]:size-7"
							>{@render arrow(1)}</button
						>
					</div>
				{/if}
			</div>
		{/each}

		{#if ui.editMode && !ui.filtering}
			<button
				type="button"
				onclick={() => ui.openLinkDialog(null, group.category?.id ?? null)}
				aria-label={t.dashboard.addLinkTo(group.category?.name ?? t.dashboard.uncategorized)}
				title={t.dashboard.addLinkTo(group.category?.name ?? t.dashboard.uncategorized)}
				class="hover:border-brand-500 hover:text-brand-700 dark:hover:text-brand-300 flex items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 text-sm font-medium text-slate-600 transition dark:border-slate-700 dark:text-slate-400
					{variant === 'tile' ? 'min-h-20' : variant === 'compact' ? 'h-11' : 'h-9'}"
			>
				<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M12 5v14M5 12h14" />
				</svg>
				{t.dashboard.addLink}
			</button>
		{:else if !group.links.length}
			<p class="col-span-full self-center px-1.5 py-2 text-sm text-slate-600 dark:text-slate-400">
				{t.dashboard.emptyGroup}
			</p>
		{/if}
	</div>
{/snippet}

{#snippet groupSection(group: Group)}
	<section
		class={layout === 'columns'
			? 'rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900 dark:ring-white/10'
			: layout === 'compact'
				? 'mb-5'
				: 'mb-8'}
		aria-labelledby="group-{group.category?.id ?? 'none'}"
	>
		{@render header(group, 2)}
		{#if isOpen(group) && showsOwnGrid(group)}
			{@render grid(group)}
		{/if}

		{#each isOpen(group) ? group.children : [] as child (child.category?.id)}
			<section
				class={layout === 'columns'
					? 'mt-3 border-t border-slate-200 pt-3 dark:border-slate-800'
					: 'mt-3 ml-2 border-l border-slate-300 pl-3 dark:border-slate-700'}
				aria-labelledby="group-{child.category?.id}"
			>
				{@render header(child, 3)}
				{#if isOpen(child)}
					{@render grid(child)}
				{/if}
			</section>
		{/each}
	</section>
{/snippet}

<main class="mx-auto w-full flex-1 px-4 py-6 {layout === 'columns' ? 'max-w-[112rem]' : 'max-w-6xl'}">
	{#if data.tags.length}
		<div class="mb-6 flex flex-wrap items-center gap-1.5">
			{#each data.tags as tag (tag.id)}
				<button
					type="button"
					onclick={() => ui.toggleTag(tag.name)}
					aria-pressed={ui.activeTags.includes(tag.name)}
					style="--tag: {tagColor(tag.color)}"
					class="tag-chip rounded-full px-2.5 py-1 text-xs font-medium transition"
				>
					{tag.name}
				</button>
			{/each}
			{#if ui.filtering}
				<button
					type="button"
					onclick={() => ui.reset()}
					class="ml-1 text-xs text-slate-600 dark:text-slate-400 underline underline-offset-2"
				>
					{t.dashboard.resetFilter}
				</button>
			{/if}
		</div>
	{/if}

	{#if frequent.length}
		<section class="mb-6" aria-labelledby="group-frequent">
			<h2
				id="group-frequent"
				class="mb-2 text-xs font-semibold tracking-wider text-slate-600 dark:text-slate-400 uppercase"
			>
				{t.dashboard.frequent}
			</h2>
			<div bind:this={frequentGrid} class={layout === 'comfortable' ? 'tile-grid' : 'tile-grid-compact'}>
				{#each frequent as link (link.id)}
					<LinkTile
						{link}
						{colors}
						{plates}
						variant={layout === 'comfortable' ? 'tile' : 'compact'}
					/>
				{/each}
			</div>
		</section>
	{/if}

	{#if layout === 'columns'}
		<div bind:this={board} class="flex items-start justify-center gap-4">
			{#each columns as column, index (index)}
				<div class="flex max-w-[30rem] min-w-0 flex-1 flex-col gap-4">
					{#each column as group (group.category?.id ?? 0)}
						{@render groupSection(group)}
					{/each}
				</div>
			{/each}
		</div>
	{:else}
		{#each groups as group (group.category?.id ?? 0)}
			{@render groupSection(group)}
		{/each}
	{/if}

	{#if ui.editMode && !ui.filtering}
		<button
			type="button"
			onclick={() => ui.openCategoryDialog()}
			class="hover:border-brand-500 hover:text-brand-700 dark:hover:text-brand-300 mb-8 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 py-4 text-sm font-medium text-slate-600 transition dark:border-slate-700 dark:text-slate-400"
		>
			<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M12 5v14M5 12h14" />
			</svg>
			{t.dashboard.addCategory}
		</button>
	{/if}

	{#if !data.links.length && !ui.editMode}
		<div class="rounded-2xl bg-white p-10 text-center dark:bg-slate-900">
			<p class="text-slate-600 dark:text-slate-400">{t.dashboard.noLinks}</p>
			<button
				type="button"
				onclick={() => {
					ui.editMode = true;
					ui.openLinkDialog();
				}}
				class="bg-brand-600 hover:bg-brand-700 mt-4 rounded-lg px-4 py-2 text-sm font-medium text-white"
			>
				{t.dashboard.firstLink}
			</button>
		</div>
	{:else if !visible.length && ui.filtering}
		<p class="py-10 text-center text-slate-600 dark:text-slate-400">
			{#if ui.query.trim()}
				{t.dashboard.noMatches(ui.query.trim())}
			{:else}
				{t.dashboard.noTagMatches}
			{/if}
		</p>
	{/if}
</main>

<LinkDialog
	bind:open={ui.linkDialog.open}
	link={ui.linkDialog.link}
	categories={data.categories}
	knownTags={data.tags}
	defaultCategoryId={ui.linkDialog.categoryId}
/>
<CategoryDialog
	bind:open={ui.categoryDialog.open}
	category={ui.categoryDialog.category}
	categories={data.categories}
	defaultParentId={ui.categoryDialog.parentId}
/>
<TagDialog bind:open={ui.tagDialogOpen} tags={data.tags} />
<SettingsDialog bind:open={ui.settingsDialogOpen} {settings} />
