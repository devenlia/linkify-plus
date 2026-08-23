<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import CategoryIcon from './CategoryIcon.svelte';
	import IconPicker from './IconPicker.svelte';
	import type { CategoryView, IconMarkup } from '$lib/types';

	let {
		open = $bindable(),
		category
	}: { open: boolean; category: CategoryView | null } = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let error = $state<string | null>(null);
	let nameInput = $state<HTMLInputElement | null>(null);
	// Controlled, for the same reason as the fields in the link dialog: the
	// dialog element survives, so an abandoned rename would come back.
	let name = $state('');
	/** The stored value: an Iconify id, or a legacy emoji on old categories. */
	let icon = $state('');
	let iconSvg = $state<IconMarkup | null>(null);
	let pickerOpen = $state(false);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			error = null;
			name = category?.name ?? '';
			icon = category?.icon ?? '';
			iconSvg = category?.iconSvg ?? null;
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
		<input type="hidden" name="icon" value={icon} />

		<h2 class="text-lg font-semibold">
			{category ? 'Kategorie bearbeiten' : 'Neue Kategorie'}
		</h2>

		<div class="flex items-end gap-3">
			<div class="grid shrink-0 gap-1.5 text-sm">
				<span class="font-medium">Icon</span>
				<button
					type="button"
					onclick={() => (pickerOpen = true)}
					aria-label="Icon auswählen"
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
				<span class="font-medium">Name</span>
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

<!-- Outside the form on purpose: its search field must not become part of the
     category form, where Enter would submit it. -->
<IconPicker
	bind:open={pickerOpen}
	onpick={(picked) => {
		icon = picked?.id ?? '';
		iconSvg = picked;
	}}
/>
