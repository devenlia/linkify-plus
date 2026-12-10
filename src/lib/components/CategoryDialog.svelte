<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import CategoryIcon from './CategoryIcon.svelte';
	import IconPicker from './IconPicker.svelte';
	import { resultError } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';
	import { toasts } from '#lib/stores/toasts.svelte.ts';
	import {
		SORT_MODES,
		type Category,
		type CategoryView,
		type IconMarkup,
		type SortMode
	} from '#lib/types.ts';

	let {
		open = $bindable(),
		category,
		categories = [],
		defaultParentId = null
	}: {
		open: boolean;
		category: CategoryView | null;
		categories?: Category[];
		/** Parent to preselect for a new category, from a category's "+" button. */
		defaultParentId?: number | null;
	} = $props();

	const uid = $props.id();
	const deleteFormId = `category-delete-${uid}`;

	let dialog = $state<HTMLDialogElement | null>(null);
	let error = $state<string | null>(null);
	/** Two-step delete, like for tags. */
	let confirmingDelete = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);
	// Controlled, for the same reason as the fields in the link dialog: the
	// dialog element survives, so an abandoned rename would come back.
	let name = $state('');
	/** The stored value: an Iconify id, or a legacy emoji on old categories. */
	let icon = $state('');
	let iconSvg = $state<IconMarkup | null>(null);
	let pickerOpen = $state(false);
	let parentId = $state('');
	let sortMode = $state<SortMode>('manual');

	/** Only top-level categories can take children, and never itself. */
	const parents = $derived(
		categories.filter((entry) => entry.parentId === null && entry.id !== category?.id)
	);
	/** A category with children of its own has to stay at the top. */
	const hasChildren = $derived(
		category ? categories.some((entry) => entry.parentId === category.id) : false
	);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			error = null;
			confirmingDelete = false;
			name = category?.name ?? '';
			icon = category?.icon ?? '';
			iconSvg = category?.iconSvg ?? null;
			const preset = category ? category.parentId : defaultParentId;
			parentId = preset ? String(preset) : '';
			sortMode = category?.sortMode ?? 'manual';
			dialog.showModal();
			nameInput?.focus();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	/**
	 * Save (and delete, where there is one) close the dialog once the server
	 * agreed. Anything else keeps it open with the input intact.
	 */
	let saving = $state(false);
	const handleResult: SubmitFunction = ({ action }) => {
		saving = true;
		error = null;
		return async ({ result, update }) => {
			saving = false;
			const message = resultError(result);
			if (message) {
				error = message;
				confirmingDelete = false;
				return;
			}
			open = false;
			toasts.show(
				action.search.includes('deleteCategory') ? t.toast.categoryDeleted : t.toast.categorySaved
			);
			await update({ reset: false });
		};
	};
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-labelledby="category-dialog-title-{uid}"
	class="m-auto max-h-[90vh] w-[min(26rem,92vw)] overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<form
		method="POST"
		action={category ? '?/updateCategory' : '?/createCategory'}
		use:enhance={handleResult}
		class="flex flex-col gap-4 p-6"
	>
		{#if category}<input type="hidden" name="id" value={category.id} />{/if}
		<input type="hidden" name="icon" value={icon} />

		<h2 id="category-dialog-title-{uid}" class="text-lg font-semibold">
			{category ? t.categoryDialog.titleEdit : t.categoryDialog.titleNew}
		</h2>

		<div class="flex items-end gap-3">
			<div class="grid shrink-0 gap-1.5 text-sm">
				<span class="font-medium">{t.categoryDialog.icon}</span>
				<button
					type="button"
					onclick={() => (pickerOpen = true)}
					aria-label={t.categoryDialog.pickIcon}
					title={t.categoryDialog.pickIcon}
					class="grid size-[38px] place-items-center rounded-lg border border-slate-300 bg-white hover:border-brand-500 dark:border-slate-700 dark:bg-slate-950"
				>
					{#if iconSvg || icon}
						<CategoryIcon markup={iconSvg} fallback={icon} size="size-5" />
					{:else}
						<svg viewBox="0 0 24 24" class="size-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 5v14M5 12h14" />
						</svg>
					{/if}
				</button>
			</div>

			<!-- min-w-0 matters: an <input> has an intrinsic width of ~180px and
			     would otherwise refuse to shrink and overflow its column. -->
			<label class="grid min-w-0 flex-1 gap-1.5 text-sm">
				<span class="font-medium">{t.categoryDialog.name}</span>
				<input
					name="name"
					bind:value={name}
					required
					maxlength="60"
					bind:this={nameInput}
					class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
				/>
			</label>
		</div>

		<!-- Labelled by id, not by wrapping: a wrapping label would also take the
		     option texts into the name ("Name (A–Z)" then matches "Name"). -->
		<div class="grid gap-1.5 text-sm">
			<label for="category-parent-{uid}" class="font-medium">{t.categoryDialog.parent}</label>
			<select
				id="category-parent-{uid}"
				name="parentId"
				bind:value={parentId}
				disabled={hasChildren}
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"
			>
				<option value="">{t.categoryDialog.noParent}</option>
				{#each parents as parent (parent.id)}
					<option value={String(parent.id)}>{parent.name}</option>
				{/each}
			</select>
			{#if hasChildren}
				<span class="text-xs text-slate-500 dark:text-slate-400">{t.categoryDialog.hasChildren}</span>
			{/if}
		</div>

		<div class="grid gap-1.5 text-sm">
			<label for="category-sort-{uid}" class="font-medium">{t.categoryDialog.sort}</label>
			<select
				id="category-sort-{uid}"
				name="sortMode"
				bind:value={sortMode}
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			>
				{#each SORT_MODES as mode (mode)}
					<option value={mode}>{t.sortModes[mode]}</option>
				{/each}
			</select>
		</div>

		{#if error}<p class="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>{/if}

		<div class="mt-2 flex items-center justify-between gap-3">
			<!-- The delete button belongs to its own form below. As a submit button
			     of this form it came first in the DOM, which made it the default
			     button: Enter in the name field deleted the category. -->
			{#if category && confirmingDelete}
				<button
					type="submit"
					form={deleteFormId}
					disabled={saving}
					class="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-wait disabled:opacity-70"
				>
					{t.common.confirmDelete}
				</button>
			{:else if category}
				<button
					type="button"
					onclick={() => (confirmingDelete = true)}
					class="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
					title={t.categoryDialog.deleteHint}
				>
					{t.common.delete}
				</button>
			{:else}
				<span></span>
			{/if}

			<div class="flex gap-2">
				<button
					type="button"
					onclick={() => (open = false)}
					class="rounded-lg px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
				>
					{t.common.cancel}
				</button>
				<button
					type="submit"
					disabled={saving}
					aria-busy={saving}
					class="bg-brand-600 hover:bg-brand-700 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
				>
					{#if saving}<span class="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true"></span>{/if}
					{saving ? t.common.saving : t.common.save}
				</button>
			</div>
		</div>
	</form>

	{#if category}
		<form id={deleteFormId} method="POST" action="?/deleteCategory" use:enhance={handleResult} hidden>
			<input type="hidden" name="id" value={category.id} />
		</form>
	{/if}
</dialog>

<!-- Outside the form on purpose: its search field must not become part of the
     category form, where Enter would submit it. -->
<IconPicker
	bind:open={pickerOpen}
	onpick={(picked) => {
		icon = picked?.id ?? '';
		iconSvg = picked;
	}}
/>
