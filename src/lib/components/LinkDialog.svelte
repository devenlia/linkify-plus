<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { faviconErrorMessage, type Category, type Link, type Tag } from '$lib/types';

	let {
		open = $bindable(),
		link,
		categories,
		knownTags,
		defaultCategoryId = null
	}: {
		open: boolean;
		link: Link | null;
		categories: Category[];
		knownTags: Tag[];
		defaultCategoryId?: number | null;
	} = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let url = $state('');
	let name = $state('');
	let previewHash = $state<string | null>(null);
	let lookingUp = $state(false);
	let error = $state<string | null>(null);
	let iconNote = $state<string | null>(null);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			url = link?.url ?? '';
			name = link?.name ?? '';
			previewHash = link?.iconHash ?? null;
			error = null;
			iconNote = null;
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	/** Prefills title and icon from the site itself once a URL is entered. */
	async function lookup() {
		const value = url.trim();
		if (!value) return;
		lookingUp = true;
		iconNote = null;
		try {
			const response = await fetch(`/api/metadata?url=${encodeURIComponent(value)}`);
			if (!response.ok) return;
			const data = await response.json();
			url = data.url;
			previewHash = data.iconHash;
			// Say why there is no icon instead of just showing none.
			iconNote = faviconErrorMessage(data.error);
			if (!name.trim() && data.title) name = data.title;
		} catch {
			// Offline or unreachable host — the user can still save by hand.
		} finally {
			lookingUp = false;
		}
	}
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	class="m-auto max-h-[90vh] w-[min(32rem,92vw)] overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<form
		method="POST"
		action={link ? '?/updateLink' : '?/createLink'}
		use:enhance={() =>
			async ({ result, update }) => {
				if (result.type === 'failure') {
					error = String(result.data?.error ?? 'Speichern fehlgeschlagen.');
					return;
				}
				await update({ reset: true });
				await invalidateAll();
				open = false;
			}}
		class="flex flex-col gap-4 p-6"
	>
		{#if link}<input type="hidden" name="id" value={link.id} />{/if}

		<h2 class="text-lg font-semibold">{link ? 'Link bearbeiten' : 'Neuer Link'}</h2>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">URL</span>
			<input
				name="url"
				bind:value={url}
				onblur={lookup}
				required
				placeholder="grafana.home.lan"
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			/>
			{#if lookingUp}
				<span class="text-xs text-slate-400">Titel und Icon werden geladen…</span>
			{:else if iconNote}
				<span class="text-xs text-amber-600 dark:text-amber-400">
					Kein Icon: {iconNote}
				</span>
			{/if}
		</label>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">Name</span>
			<div class="flex items-center gap-2">
				{#if previewHash}
					<img src="/icons/{previewHash}" alt="" class="size-8 rounded-md object-contain" />
				{/if}
				<input
					name="name"
					bind:value={name}
					placeholder="wird aus der Seite übernommen"
					class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
				/>
			</div>
		</label>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">Kategorie</span>
			<select
				name="categoryId"
				value={String(link?.categoryId ?? defaultCategoryId ?? '')}
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			>
				<option value="">Ohne Kategorie</option>
				{#each categories as category (category.id)}
					<option value={String(category.id)}>{category.name}</option>
				{/each}
			</select>
		</label>

		<label class="grid gap-1.5 text-sm">
			<span class="font-medium">Tags</span>
			<input
				name="tags"
				list="known-tags"
				value={link?.tags.join(', ') ?? ''}
				placeholder="monitoring, intern"
				class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
			/>
			<datalist id="known-tags">
				{#each knownTags as tag (tag.id)}<option value={tag.name}></option>{/each}
			</datalist>
		</label>

		<details class="text-sm">
			<summary class="cursor-pointer text-slate-500 select-none">Mehr</summary>
			<div class="mt-3 grid gap-4">
				<label class="grid gap-1.5">
					<span class="font-medium">Beschreibung</span>
					<input
						name="description"
						value={link?.description ?? ''}
						class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
					/>
				</label>
				<label class="grid gap-1.5">
					<span class="font-medium">Eigenes Icon</span>
					<input
						name="iconOverride"
						value={link?.iconOverride ?? ''}
						placeholder="Emoji oder Bild-URL"
						class="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
					/>
				</label>
			</div>
		</details>

		{#if error}<p class="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>{/if}

		<div class="mt-2 flex items-center justify-between gap-3">
			{#if link}
				<button
					type="submit"
					formaction="?/deleteLink"
					class="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
				>
					Löschen
				</button>
				<button
					type="submit"
					formaction="?/refreshIcon"
					class="mr-auto rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
				>
					Icon neu laden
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
					Abbrechen
				</button>
				<button
					type="submit"
					class="bg-brand-600 hover:bg-brand-700 rounded-lg px-4 py-2 text-sm font-medium text-white"
				>
					Speichern
				</button>
			</div>
		</div>
	</form>
</dialog>
