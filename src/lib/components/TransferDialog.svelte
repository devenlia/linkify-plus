<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { resultError } from '#lib/forms.ts';
	import { locale, t } from '#lib/i18n/index.ts';
	import { toasts } from '#lib/stores/toasts.svelte.ts';
	import { ui } from '#lib/stores/ui.svelte.ts';
	import type { BookmarkFolder, ImportPreview } from '#lib/types.ts';

	type Counts = { links: number; categories: number; tags: number };
	let { open = $bindable(), current }: { open: boolean; current: Counts } = $props();
	const uid = $props.id();

	let dialog = $state<HTMLDialogElement | null>(null);
	let form = $state<HTMLFormElement | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let preview = $state.raw<ImportPreview | null>(null);
	/** Positions of the chosen bookmarks in the file. */
	let selected = $state.raw<ReadonlySet<number>>(new Set());
	/** Two-step restore: it replaces everything. */
	let confirming = $state(false);

	const empty = $derived(!current.links && !current.categories && !current.tags);
	const entries = $derived(
		preview?.kind === 'bookmarks' ? preview.folders.flatMap((folder) => folder.entries) : []
	);
	const duplicates = $derived(entries.filter((entry) => entry.duplicate).length);

	const describe = (counts: Counts) =>
		[
			t.transfer.links(counts.links),
			t.transfer.categories(counts.categories),
			t.transfer.tags(counts.tags)
		].join(', ');

	function discard() {
		error = null;
		preview = null;
		confirming = false;
	}

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			discard();
			form?.reset();
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	const chosenIn = (folder: BookmarkFolder) =>
		folder.entries.filter((entry) => selected.has(entry.index)).length;

	function select(list: BookmarkFolder['entries'], on: boolean) {
		const next = new Set(selected);
		for (const { index } of list) {
			if (on) next.add(index);
			else next.delete(index);
		}
		selected = next;
	}

	/** Shared by the preview and both ways to confirm; the submitter picks the action. */
	const submit: SubmitFunction = () => {
		busy = true;
		error = null;
		return async ({ result, update }) => {
			busy = false;
			const message =
				result.type === 'error' && result.status === 413
					? t.transfer.tooLarge
					: resultError(result, t.transfer.importFailed);
			if (message) {
				error = message;
				confirming = false;
				return;
			}
			const data = result.type === 'success' ? result.data : undefined;
			if (data?.preview) {
				preview = data.preview as ImportPreview;
				// Duplicates stay out unless they are asked for.
				selected = new Set(entries.filter((entry) => !entry.duplicate).map((entry) => entry.index));
				return;
			}
			open = false;
			// A search or tag filter from before could hide everything that just arrived.
			ui.reset();
			toasts.show(
				typeof data?.imported === 'number'
					? t.transfer.imported(data.imported)
					: t.transfer.restored
			);
			await update({ reset: false });
		};
	};
</script>

{#snippet spinner()}
	<span
		class="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white"
		aria-hidden="true"
	></span>
{/snippet}

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-labelledby="transfer-dialog-title-{uid}"
	class="m-auto max-h-[85vh] w-[min(38rem,92vw)] overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<form
		bind:this={form}
		method="POST"
		action="?/previewImport"
		enctype="multipart/form-data"
		use:enhance={submit}
		class="flex max-h-[85vh] flex-col"
	>
		<h2
			id="transfer-dialog-title-{uid}"
			class="border-b border-slate-200 p-6 text-lg font-semibold dark:border-slate-800"
		>
			{t.transfer.title}
		</h2>

		<div class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-6">
			<section aria-labelledby="transfer-backup-{uid}">
				<h3 id="transfer-backup-{uid}" class="text-sm font-medium">{t.transfer.backup}</h3>
				<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.transfer.backupHint}</p>
				<a
					href="/export"
					data-sveltekit-reload
					class="mt-3 inline-block rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
				>
					{t.transfer.download}
				</a>
			</section>

			<section aria-labelledby="transfer-import-{uid}">
				<h3 id="transfer-import-{uid}" class="text-sm font-medium">{t.transfer.import}</h3>
				<p id="transfer-hint-{uid}" class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
					{t.transfer.importHint}
				</p>
				<input
					type="file"
					name="file"
					accept=".json,.html,.htm,application/json,text/html"
					disabled={busy}
					aria-label={t.transfer.file}
					aria-describedby="transfer-hint-{uid}"
					onchange={(event) => {
						discard();
						if (event.currentTarget.files?.length) form?.requestSubmit();
					}}
					class="mt-3 block w-full text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-slate-300 file:bg-transparent file:px-4 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-100 dark:file:border-slate-700 dark:hover:file:bg-slate-800"
				/>

				{#if busy && !preview}
					<p class="mt-3 text-sm text-slate-500 dark:text-slate-400" role="status">{t.transfer.reading}</p>
				{/if}

				{#if preview?.kind === 'backup'}
					<div class="mt-4 rounded-lg bg-slate-100 p-4 text-sm dark:bg-slate-800">
						<p class="font-medium">
							{preview.exportedAt
								? t.transfer.backupFrom(
										new Date(preview.exportedAt).toLocaleString(locale(), {
											dateStyle: 'medium',
											timeStyle: 'short'
										})
									)
								: t.transfer.backupUndated}
						</p>
						<p>{describe(preview)}</p>
						{#if !empty}
							<p class="mt-3 text-red-700 dark:text-red-300">{t.transfer.replaces(describe(current))}</p>
							<a href="/export" data-sveltekit-reload class="mt-1 inline-block underline underline-offset-2">
								{t.transfer.saveFirst}
							</a>
						{/if}
					</div>
				{:else if preview?.kind === 'bookmarks'}
					<input type="hidden" name="selected" value={[...selected].join(',')} />
					<div class="mt-4 text-xs text-slate-500 dark:text-slate-400">
						<p>{t.transfer.folderHint}</p>
						{#if duplicates}<p class="mt-1">{t.transfer.duplicates(duplicates)}</p>{/if}
						{#if preview.skipped}<p class="mt-1">{t.transfer.skipped(preview.skipped)}</p>{/if}
					</div>

					<div class="mt-3 flex items-center justify-between gap-3 px-3 text-sm">
						<label class="flex items-center gap-2 font-medium">
							<input
								type="checkbox"
								checked={selected.size === entries.length}
								indeterminate={selected.size > 0 && selected.size < entries.length}
								onchange={(event) => select(entries, event.currentTarget.checked)}
								class="accent-brand-600 size-4"
							/>
							{t.transfer.selectAll}
						</label>
						<span class="text-xs text-slate-500 dark:text-slate-400" role="status">
							{t.transfer.selected(selected.size, entries.length)}
						</span>
					</div>

					<ul class="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
						{#each preview.folders as folder (folder.path.join('\n'))}
							{@const name = folder.path.join(' / ') || t.dashboard.uncategorized}
							{@const chosen = chosenIn(folder)}
							<li class="flex items-start gap-2 px-3">
								<input
									type="checkbox"
									aria-label={name}
									checked={chosen === folder.entries.length}
									indeterminate={chosen > 0 && chosen < folder.entries.length}
									onchange={(event) => select(folder.entries, event.currentTarget.checked)}
									class="accent-brand-600 mt-3 size-4 shrink-0"
								/>
								<details class="min-w-0 flex-1" open={preview.folders.length === 1}>
									<summary class="cursor-pointer py-2.5 text-sm font-medium break-words">
										{name}
										<span class="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">
											{chosen}/{folder.entries.length}
										</span>
									</summary>
									<ul class="pb-2">
										{#each folder.entries as entry (entry.index)}
											<li>
												<label class="flex items-start gap-2 py-1 text-sm">
													<input
														type="checkbox"
														checked={selected.has(entry.index)}
														onchange={(event) => select([entry], event.currentTarget.checked)}
														class="accent-brand-600 mt-0.5 size-4 shrink-0"
													/>
													<span class="min-w-0 flex-1">
														<span class="block truncate">{entry.name}</span>
														<span class="block truncate text-xs text-slate-500 dark:text-slate-400">{entry.url}</span>
													</span>
													{#if entry.duplicate}
														<span class="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
															{t.transfer.duplicate}
														</span>
													{/if}
												</label>
											</li>
										{/each}
									</ul>
								</details>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>

		<div class="border-t border-slate-200 p-4 dark:border-slate-800">
			{#if error}<p class="mb-3 px-2 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>{/if}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					onclick={() => (open = false)}
					class="rounded-lg px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
				>
					{preview ? t.common.cancel : t.common.close}
				</button>
				{#if preview?.kind === 'bookmarks'}
					<button
						type="submit"
						formaction="?/importBookmarks"
						disabled={busy || !selected.size}
						aria-busy={busy}
						class="bg-brand-600 hover:bg-brand-700 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-70"
					>
						{#if busy}{@render spinner()}{/if}
						{busy ? t.transfer.importing : t.transfer.importCount(selected.size)}
					</button>
				{:else if preview && (confirming || empty)}
					<button
						type="submit"
						formaction="?/restoreBackup"
						disabled={busy}
						aria-busy={busy}
						onclick={(event) => {
							// This button replaces "Restore" in place: a double click there must not confirm.
							if (event.detail > 1) event.preventDefault();
						}}
						{@attach (button) => {
							if (confirming) button.focus();
						}}
						class="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70 {empty
							? 'bg-brand-600 hover:bg-brand-700'
							: 'bg-red-600 hover:bg-red-700'}"
					>
						{#if busy}{@render spinner()}{/if}
						{busy ? t.transfer.restoring : empty ? t.transfer.restore : t.transfer.confirmRestore}
					</button>
				{:else if preview}
					<button
						type="button"
						onclick={() => (confirming = true)}
						class="bg-brand-600 hover:bg-brand-700 rounded-lg px-4 py-2 text-sm font-medium text-white"
					>
						{t.transfer.restore}
					</button>
				{/if}
			</div>
		</div>
	</form>
</dialog>
