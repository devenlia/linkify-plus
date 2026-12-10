<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { t } from '#lib/i18n/index.ts';
	import { LAYOUTS, type Layout, type UiSettings } from '#lib/types.ts';

	let { open = $bindable(), settings }: { open: boolean; settings: UiSettings } = $props();
	const uid = $props.id();

	let dialog = $state<HTMLDialogElement | null>(null);
	let error = $state<string | null>(null);
	// Controlled, so an abandoned change does not survive into the next opening.
	let layout = $state<Layout>('compact');
	let frequentRows = $state('1');
	let iconPlates = $state<'auto' | 'off'>('auto');

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			error = null;
			layout = settings.layout;
			frequentRows = String(settings.frequentRows);
			iconPlates = settings.iconPlates;
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	const handleResult: SubmitFunction = () => async ({ result, update }) => {
		if (result.type === 'failure') {
			error = String(result.data?.error ?? t.common.saveFailed);
			return;
		}
		open = false;
		await update({ reset: false });
	};

	const layouts = LAYOUTS.map((value) => [value, t.settings.layouts[value]] as const);
	const rows = ([0, 1, 2] as const).map((value) => [String(value), t.settings.rows[value]] as const);
	const plateOptions = (['auto', 'off'] as const).map(
		(value) => [value, t.settings.plateOptions[value]] as const
	);
</script>

{#snippet choice(name: string, value: string, label: string, checked: boolean, onpick: () => void)}
	<label
		class="has-focus-visible:outline-brand-500 cursor-pointer rounded-md px-2.5 py-1 text-sm transition has-focus-visible:outline-2 {checked
			? 'bg-white font-semibold text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
			: 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'}"
	>
		<input type="radio" {name} {value} {checked} onchange={onpick} class="sr-only" />
		{label}
	</label>
{/snippet}

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-labelledby="settings-dialog-title-{uid}"
	class="m-auto max-h-[90vh] w-[min(30rem,92vw)] overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100"
>
	<form method="POST" action="?/saveSettings" use:enhance={handleResult} class="flex flex-col gap-5 p-6">
		<h2 id="settings-dialog-title-{uid}" class="text-lg font-semibold">{t.settings.title}</h2>

		<fieldset class="flex flex-wrap items-center justify-between gap-2">
			<legend class="float-left text-sm font-medium">{t.settings.layout}</legend>
			<div class="flex gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
				{#each layouts as [value, label] (value)}
					{@render choice('layout', value, label, layout === value, () => (layout = value))}
				{/each}
			</div>
		</fieldset>

		<fieldset class="flex flex-wrap items-center justify-between gap-2">
			<legend class="float-left text-sm font-medium">{t.settings.frequent}</legend>
			<div class="flex gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
				{#each rows as [value, label] (value)}
					{@render choice('frequentRows', value, label, frequentRows === value, () => (frequentRows = value))}
				{/each}
			</div>
		</fieldset>

		<fieldset class="flex flex-wrap items-center justify-between gap-2">
			<legend class="float-left text-sm font-medium">
				{t.settings.plates}
				<span class="block text-xs font-normal text-slate-500 dark:text-slate-400">
					{t.settings.platesHint}
				</span>
			</legend>
			<div class="flex gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
				{#each plateOptions as [value, label] (value)}
					{@render choice('iconPlates', value, label, iconPlates === value, () => (iconPlates = value))}
				{/each}
			</div>
		</fieldset>

		{#if error}<p class="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>{/if}

		<div class="mt-1 flex justify-end gap-2">
			<button
				type="button"
				onclick={() => (open = false)}
				class="rounded-lg px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
			>
				{t.common.cancel}
			</button>
			<button
				type="submit"
				class="bg-brand-600 hover:bg-brand-700 rounded-lg px-4 py-2 text-sm font-medium text-white"
			>
				{t.common.save}
			</button>
		</div>
	</form>
</dialog>
