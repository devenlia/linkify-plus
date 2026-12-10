<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { resultError } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';
	import { randomTagColor, TAG_COLORS, type Tag } from '#lib/types.ts';

	let { open = $bindable(), tags }: { open: boolean; tags: Tag[] } = $props();
	const uid = $props.id();

	let dialog = $state<HTMLDialogElement | null>(null);
	let error = $state<string | null>(null);
	/** Which row has its palette expanded. */
	let palette = $state<number | null>(null);
	/** Two-step delete: deleting a tag strips it from every link. */
	let confirming = $state<number | null>(null);
	let newColor = $state(randomTagColor());
	let newName = $state('');

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			error = null;
			palette = null;
			confirming = null;
			newName = '';
			newColor = randomTagColor();
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	/** Shared by every row form; keeps the dialog open so more edits can follow. */
	const submit: SubmitFunction = () => async ({ result, update }) => {
		const message = resultError(result);
		if (message) {
			error = message;
			return;
		}
		error = null;
		palette = null;
		confirming = null;
		// `update` re-runs the page load, so the list shows what was saved.
		await update({ reset: false });
	};

	/** Picking a colour saves the row straight away. */
	function pickColor(event: MouseEvent, color: string) {
		const button = event.currentTarget as HTMLButtonElement;
		const form = button.form;
		if (!form) return;
		(form.elements.namedItem('color') as HTMLInputElement).value = color;
		form.requestSubmit();
	}
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-labelledby="tag-dialog-title-{uid}"
	class="m-auto max-h-[85vh] w-[min(34rem,92vw)] overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<div class="flex max-h-[85vh] flex-col">
		<div class="flex items-center justify-between gap-3 border-b border-slate-200 p-6 dark:border-slate-800">
			<div>
				<h2 id="tag-dialog-title-{uid}" class="text-lg font-semibold">{t.tagDialog.title}</h2>
				<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
					{t.tagDialog.hint}
				</p>
			</div>
			<button
				type="button"
				onclick={() => (open = false)}
				class="rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
			>
				{t.common.close}
			</button>
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto p-6">
			{#if error}
				<p class="mb-4 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>
			{/if}

			<div class="flex flex-col gap-2">
				<!-- Rebuilt on every open so a rename that was typed but never saved
				     does not come back the next time. -->
				{#key open}
				{#each tags as tag (tag.id)}
					<form method="POST" action="?/updateTag" use:enhance={submit} class="grid gap-2">
						<input type="hidden" name="id" value={tag.id} />
						<input type="hidden" name="color" value={tag.color} />

						<div class="flex items-center gap-2">
							<button
								type="button"
								onclick={() => (palette = palette === tag.id ? null : tag.id)}
								aria-label={t.tagDialog.changeColor(tag.name)}
								title={t.tagDialog.changeColor(tag.name)}
								class="size-7 shrink-0 rounded-full ring-1 ring-slate-900/10 dark:ring-white/20"
								style="background: {tag.color}"
							></button>

							<input
								name="name"
								value={tag.name}
								maxlength="32"
								required
								aria-label={t.tagDialog.nameOf(tag.name)}
								class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
							/>

							<button
								type="submit"
								class="shrink-0 rounded-lg px-2.5 py-1.5 text-sm text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
							>
								{t.common.save}
							</button>

							{#if confirming === tag.id}
								<!-- formnovalidate: an emptied name field must not block the delete. -->
								<button
									type="submit"
									formaction="?/deleteTag"
									formnovalidate
									class="shrink-0 rounded-lg bg-red-600 px-2.5 py-1.5 text-sm font-medium text-white hover:bg-red-700"
								>
									{t.tagDialog.confirm}
								</button>
							{:else}
								<button
									type="button"
									onclick={() => (confirming = tag.id)}
									aria-label={t.tagDialog.deleteTag(tag.name)}
									class="shrink-0 rounded-lg px-2.5 py-1.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
								>
									{t.common.delete}
								</button>
							{/if}
						</div>

						{#if palette === tag.id}
							<div class="flex flex-wrap gap-1.5 pl-9">
								{#each TAG_COLORS as color (color)}
									<button
										type="button"
										onclick={(event) => pickColor(event, color)}
										aria-label={t.tagDialog.color(color)}
										title={t.tagDialog.color(color)}
										class="size-6 rounded-full ring-1 ring-slate-900/10 dark:ring-white/20
											{color === tag.color ? 'ring-2 ring-slate-900 dark:ring-white' : ''}"
										style="background: {color}"
									></button>
								{/each}
							</div>
						{/if}
					</form>
				{/each}
				{/key}

				{#if !tags.length}
					<p class="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
						{t.tagDialog.empty}
					</p>
				{/if}
			</div>

			<form
				method="POST"
				action="?/createTag"
				use:enhance={() =>
					async ({ result, update }) => {
						const message = resultError(result, t.tagDialog.createFailed);
						if (message) {
							error = message;
							return;
						}
						error = null;
						newName = '';
						// A fresh random colour for the next one.
						newColor = randomTagColor();
						await update({ reset: false });
					}}
				class="mt-6 flex items-center gap-2 border-t border-slate-200 pt-6 dark:border-slate-800"
			>
				<input type="hidden" name="color" value={newColor} />
				<button
					type="button"
					onclick={() => (newColor = randomTagColor())}
					aria-label={t.tagDialog.reroll}
					title={t.tagDialog.reroll}
					class="size-7 shrink-0 rounded-full ring-1 ring-slate-900/10 dark:ring-white/20"
					style="background: {newColor}"
				></button>
				<input
					name="name"
					bind:value={newName}
					maxlength="32"
					required
					placeholder={t.tagDialog.newTag}
					class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
				/>
				<button
					type="submit"
					class="bg-brand-600 hover:bg-brand-700 shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-white"
				>
					{t.tagDialog.create}
				</button>
			</form>
		</div>
	</div>
</dialog>
