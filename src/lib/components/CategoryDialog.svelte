<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { Category } from '$lib/types';

	let {
		open = $bindable(),
		category
	}: { open: boolean; category: Category | null } = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let error = $state<string | null>(null);
	let nameInput = $state<HTMLInputElement | null>(null);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			error = null;
			dialog.showModal();
			nameInput?.focus();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	class="m-auto max-h-[90vh] w-[min(26rem,92vw)] overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<form
		method="POST"
		action={category ? '?/updateCategory' : '?/createCategory'}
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
		{#if category}<input type="hidden" name="id" value={category.id} />{/if}

		<h2 class="text-lg font-semibold">
			{category ? 'Kategorie bearbeiten' : 'Neue Kategorie'}
		</h2>

		<div class="flex gap-3">
			<label class="grid w-20 gap-1.5 text-sm">
				<span class="font-medium">Icon</span>
				<input
					name="icon"
					value={category?.icon ?? ''}
					placeholder="🏠"
					class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-center dark:border-slate-700 dark:bg-slate-950"
				/>
			</label>
			<label class="grid flex-1 gap-1.5 text-sm">
				<span class="font-medium">Name</span>
				<input
					name="name"
					value={category?.name ?? ''}
					required
					bind:this={nameInput}
					class="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
				/>
			</label>
		</div>

		{#if error}<p class="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>{/if}

		<div class="mt-2 flex items-center justify-between gap-3">
			{#if category}
				<button
					type="submit"
					formaction="?/deleteCategory"
					class="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
					title="Die Links bleiben erhalten und rutschen nach „Ohne Kategorie“."
				>
					Löschen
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
