<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { SubmitFunction } from '$app/forms';
	import IconPicker from './IconPicker.svelte';
	import LogoPicker from './LogoPicker.svelte';
	import { resultError } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';
	import { toasts } from '#lib/stores/toasts.svelte.ts';
	import {
		faviconErrorMessage,
		iconModeOf,
		isImageUrl,
		LOGO_PREFIX,
		tagColor,
		type Category,
		type IconMarkup,
		type IconMode,
		type LinkView,
		type Tag
	} from '#lib/types.ts';

	let {
		open = $bindable(),
		link,
		categories,
		knownTags,
		defaultCategoryId = null
	}: {
		open: boolean;
		link: LinkView | null;
		categories: Category[];
		knownTags: Tag[];
		defaultCategoryId?: number | null;
	} = $props();

	const MODES: IconMode[] = ['auto', 'icon', 'logo'];

	const uid = $props.id();
	const deleteFormId = `link-delete-${uid}`;
	const refreshFormId = `link-refresh-${uid}`;

	let dialog = $state<HTMLDialogElement | null>(null);
	let url = $state('');
	let name = $state('');
	// Controlled like every other field: the <dialog> is never destroyed, so an
	// uncontrolled input keeps whatever an abandoned edit left in the DOM and
	// silently saves it the next time the dialog is opened.
	let categoryId = $state('');
	let description = $state('');
	let previewHash = $state<string | null>(null);
	let lookingUp = $state(false);
	let refreshing = $state(false);
	let error = $state<string | null>(null);
	let iconNote = $state<string | null>(null);
	/** Two-step delete, like for tags. */
	let confirmingDelete = $state(false);
	/** Guards against a slow lookup overwriting the result for a newer URL. */
	let lookupRequest = 0;

	let iconMode = $state<IconMode>('auto');
	/** Selection in "Symbol" mode. */
	let iconMarkup = $state<IconMarkup | null>(null);
	/** Selection in "Logo" mode. */
	let logoName = $state<string | null>(null);
	/** Free field in "Logo" mode: an image URL, or a legacy emoji. */
	let customIcon = $state('');
	let iconPickerOpen = $state(false);
	let logoPickerOpen = $state(false);
	/** Only names that exist in `knownTags`; new tags come from the tag manager. */
	let selectedTags = $state<string[]>([]);

	// The stored value is derived from the mode, so switching modes never
	// leaves a stale override behind.
	const iconOverride = $derived(
		iconMode === 'auto'
			? ''
			: iconMode === 'icon'
				? (iconMarkup?.id ?? '')
				: logoName
					? `${LOGO_PREFIX}${logoName}`
					: customIcon.trim()
	);

	const activeHint = $derived(t.linkDialog.modes[iconMode].hint);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			url = link?.url ?? '';
			name = link?.name ?? '';
			previewHash = link?.iconHash ?? null;
			error = null;
			iconNote = null;
			confirmingDelete = false;
			refreshing = false;
			lookupRequest += 1;

			const stored = link?.iconOverride?.trim() ?? '';
			iconMode = iconModeOf(stored);
			iconMarkup = link?.iconSvg ?? null;
			logoName = stored.startsWith(LOGO_PREFIX) ? stored.slice(LOGO_PREFIX.length) : null;
			customIcon = iconMode === 'logo' && !logoName ? stored : '';
			categoryId = String(link?.categoryId ?? defaultCategoryId ?? '');
			description = link?.description ?? '';
			selectedTags = [...(link?.tags ?? [])];

			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	function toggleTag(name: string) {
		selectedTags = selectedTags.includes(name)
			? selectedTags.filter((entry) => entry !== name)
			: [...selectedTags, name];
	}

	/** Prefills title and icon from the site itself once a URL is entered. */
	async function lookup() {
		const value = url.trim();
		if (!value) return;
		const token = ++lookupRequest;
		lookingUp = true;
		iconNote = null;
		try {
			// The title only fills an empty name, so skip fetching it otherwise.
			const title = name.trim() ? '&title=0' : '';
			const response = await fetch(`/api/metadata?url=${encodeURIComponent(value)}${title}`);
			if (!response.ok || token !== lookupRequest) return;
			const data = await response.json();
			// The field may have been edited while the request was running.
			if (token !== lookupRequest || url.trim() !== value) return;
			url = data.url;
			previewHash = data.iconHash;
			// Say why there is no icon instead of just showing none.
			iconNote = faviconErrorMessage(data.error);
			if (!name.trim() && data.title) name = data.title;
		} catch {
			// Offline or unreachable host — the user can still save by hand.
		} finally {
			if (token === lookupRequest) lookingUp = false;
		}
	}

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
				action.search.includes('deleteLink')
					? t.toast.linkDeleted
					: link
						? t.toast.linkSaved(name || link.name)
						: t.toast.linkCreated(name || url)
			);
			await update({ reset: false });
		};
	};

	/**
	 * Reloading the icon keeps the dialog open: it is a side action in the
	 * middle of an edit, and closing would throw that edit away.
	 */
	const handleRefresh: SubmitFunction = () => {
		refreshing = true;
		iconNote = null;
		return async ({ result }) => {
			refreshing = false;
			if (result.type === 'success' || result.type === 'failure') {
				const data = result.data as { iconHash?: string | null; error?: string } | undefined;
				if (data?.iconHash !== undefined) previewHash = data.iconHash;
				if (result.type === 'failure') iconNote = String(data?.error ?? t.linkDialog.reloadFailed);
				// Updates the tile behind the dialog; the dialog's own fields are
				// only initialised on open, so the edit in progress survives.
				await invalidateAll();
			} else if (result.type === 'error') {
				iconNote = t.linkDialog.reloadFailed;
			}
		};
	};
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-labelledby="link-dialog-title-{uid}"
	class="m-auto max-h-[90vh] w-[min(32rem,92vw)] overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<form
		method="POST"
		action={link ? '?/updateLink' : '?/createLink'}
		use:enhance={handleResult}
		class="flex flex-col gap-4 p-6"
	>
		<!-- Delete and "Reload icon" submit forms of their own (below). As
		     submit buttons of this form, whichever came first in the DOM was the
		     default button, so Enter in any field deleted the link or reloaded
		     its icon instead of saving. -->
		{#if link}<input type="hidden" name="id" value={link.id} />{/if}
		<input type="hidden" name="iconOverride" value={iconOverride} />

		<h2 id="link-dialog-title-{uid}" class="text-lg font-semibold">
			{link ? t.linkDialog.titleEdit : t.linkDialog.titleNew}
		</h2>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">{t.linkDialog.url}</span>
			<input
				name="url"
				bind:value={url}
				onblur={lookup}
				required
				placeholder={t.linkDialog.urlPlaceholder}
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			/>
		</label>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">{t.linkDialog.name}</span>
			<input
				name="name"
				bind:value={name}
				placeholder={t.linkDialog.namePlaceholder}
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			/>
		</label>

		<div class="grid gap-2 text-sm">
			<span class="font-medium">{t.linkDialog.icon}</span>

			<div class="flex gap-1.5">
				{#each MODES as mode (mode)}
					<button
						type="button"
						onclick={() => (iconMode = mode)}
						aria-pressed={iconMode === mode}
						class="flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition
							{iconMode === mode
							? 'bg-brand-600 text-white'
							: 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}"
					>
						{t.linkDialog.modes[mode].label}
					</button>
				{/each}
			</div>

			<div
				class="flex items-center gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
			>
				<div class="grid size-10 shrink-0 place-items-center">
					{#if iconMode === 'auto'}
						{#if previewHash}
							<img src="/icons/{previewHash}" alt="" class="size-10 rounded-md object-contain" />
						{:else}
							<span class="text-[10px] text-slate-500 dark:text-slate-400">{t.linkDialog.noIcon}</span>
						{/if}
					{:else if iconMode === 'icon'}
						{#if iconMarkup}
							<svg viewBox={iconMarkup.viewBox} class="size-8" aria-hidden="true"
								>{@html iconMarkup.body}</svg
							>
						{:else}
							<span class="text-[10px] text-slate-500 dark:text-slate-400">{t.linkDialog.noSymbol}</span>
						{/if}
					{:else if logoName}
						<img src="/logos/{logoName}.svg" alt="" class="size-10 object-contain" />
					{:else if customIcon && isImageUrl(customIcon)}
						<img src={customIcon} alt="" class="size-10 rounded-md object-contain" />
					{:else if customIcon}
						<span class="text-2xl leading-none">{customIcon}</span>
					{:else}
						<span class="text-[10px] text-slate-500 dark:text-slate-400">{t.linkDialog.noLogo}</span>
					{/if}
				</div>

				<div class="min-w-0 flex-1">
					<p class="text-xs text-slate-500 dark:text-slate-400">{activeHint}</p>

					{#if iconMode === 'auto'}
						{#if lookingUp}
							<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.linkDialog.lookingUp}</p>
						{:else if iconNote}
							<p class="mt-1 text-xs text-amber-600 dark:text-amber-400">{iconNote}</p>
						{/if}
						{#if link}
							<button
								type="submit"
								form={refreshFormId}
								disabled={refreshing}
								class="mt-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs hover:bg-slate-200 disabled:opacity-60 dark:bg-slate-800 dark:hover:bg-slate-700"
							>
								{refreshing ? t.linkDialog.reloading : t.linkDialog.reloadIcon}
							</button>
						{/if}
					{:else if iconMode === 'icon'}
						<button
							type="button"
							onclick={() => (iconPickerOpen = true)}
							class="mt-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
						>
							{iconMarkup ? t.linkDialog.otherSymbol : t.linkDialog.pickSymbol}
						</button>
					{:else}
						<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
							<button
								type="button"
								onclick={() => (logoPickerOpen = true)}
								class="rounded-lg bg-slate-100 px-2.5 py-1 text-xs hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
							>
								{logoName ? t.linkDialog.otherLogo : t.linkDialog.pickLogo}
							</button>
							{#if logoName}
								<button
									type="button"
									onclick={() => (logoName = null)}
									class="rounded-lg px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
								>
									{t.common.remove}
								</button>
							{/if}
						</div>
					{/if}
				</div>
			</div>

			{#if iconMode === 'logo'}
				<label class="grid gap-1 text-xs">
					<span class="text-slate-500 dark:text-slate-400">{t.linkDialog.customUrl}</span>
					<input
						bind:value={customIcon}
						oninput={() => (logoName = null)}
						placeholder={t.linkDialog.customUrlPlaceholder}
						class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950"
					/>
				</label>
			{/if}
		</div>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">{t.linkDialog.category}</span>
			<select
				name="categoryId"
				bind:value={categoryId}
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			>
				<option value="">{t.dashboard.uncategorized}</option>
				{#each categories as category (category.id)}
					{@const parent = category.parentId
						? categories.find((entry) => entry.id === category.parentId)
						: null}
					<option value={String(category.id)}
						>{parent ? `${parent.name} / ${category.name}` : category.name}</option
					>
				{/each}
			</select>
		</label>

		<div class="grid gap-1.5 text-sm">
			<span class="font-medium">{t.linkDialog.tags}</span>
			<!-- The server ignores unknown names anyway, so offer the existing ones
			     instead of a free field that silently drops what you type. -->
			<input type="hidden" name="tags" value={selectedTags.join(', ')} />
			{#if knownTags.length}
				<div class="flex flex-wrap gap-1.5">
					{#each knownTags as tag (tag.id)}
						{@const selected = selectedTags.includes(tag.name)}
						<!-- The dot keeps the colour readable while unselected, where the
						     chip itself stays neutral so on and off are unmistakable. -->
						<button
							type="button"
							onclick={() => toggleTag(tag.name)}
							aria-pressed={selected}
							style="--tag: {tagColor(tag.color)}"
							class="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition
								{selected
								? 'tag-chip'
								: 'text-slate-500 ring-1 ring-slate-300 hover:bg-slate-100 dark:text-slate-400 dark:ring-slate-700 dark:hover:bg-slate-800'}"
						>
							<span
								class="size-2 shrink-0 rounded-full transition {selected ? '' : 'opacity-50'}"
								style="background: {tagColor(tag.color)}"
							></span>
							{tag.name}
						</button>
					{/each}
				</div>
			{:else}
				<p class="text-xs text-slate-500 dark:text-slate-400">
					{t.linkDialog.noTags} <span class="font-medium">{t.linkDialog.noTagsPath}</span>.
				</p>
			{/if}
		</div>

		<details class="text-sm">
			<summary class="cursor-pointer text-slate-500 dark:text-slate-400 select-none">{t.linkDialog.more}</summary>
			<div class="mt-3 grid gap-4">
				<label class="grid gap-1.5">
					<span class="font-medium">{t.linkDialog.description}</span>
					<input
						name="description"
						bind:value={description}
						class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
					/>
				</label>
			</div>
		</details>

		{#if error}<p class="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>{/if}

		<div class="mt-2 flex items-center justify-between gap-3">
			{#if link && confirmingDelete}
				<button
					type="submit"
					form={deleteFormId}
					disabled={saving}
					class="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-wait disabled:opacity-70"
				>
					{t.common.confirmDelete}
				</button>
			{:else if link}
				<button
					type="button"
					onclick={() => (confirmingDelete = true)}
					class="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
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

	{#if link}
		<form id={deleteFormId} method="POST" action="?/deleteLink" use:enhance={handleResult} hidden>
			<input type="hidden" name="id" value={link.id} />
		</form>
		<form id={refreshFormId} method="POST" action="?/refreshIcon" use:enhance={handleRefresh} hidden>
			<input type="hidden" name="id" value={link.id} />
		</form>
	{/if}
</dialog>

<!-- Both outside the form: their search fields must not become part of it. -->
<IconPicker bind:open={iconPickerOpen} onpick={(picked) => (iconMarkup = picked)} />
<LogoPicker
	bind:open={logoPickerOpen}
	onpick={(picked) => {
		logoName = picked;
		customIcon = '';
	}}
/>
