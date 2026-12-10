<script lang="ts">
	import { enhance } from '$app/forms';
	import { t } from '#lib/i18n/index.ts';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
	let submitting = $state(false);
	let passwordInput = $state<HTMLInputElement | null>(null);

	$effect(() => passwordInput?.focus());
</script>

<svelte:head><title>{t.login.title} · Linkify+</title></svelte:head>

<main class="flex min-h-full items-center justify-center p-6">
	<form
		method="POST"
		use:enhance={() => {
			submitting = true;
			return async ({ update }) => {
				await update();
				submitting = false;
			};
		}}
		class="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl ring-1 ring-slate-900/5 dark:bg-slate-900 dark:ring-white/10"
	>
		<h1 class="text-2xl font-semibold tracking-tight">
			Linkify<span class="text-brand-500">+</span>
		</h1>
		<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
			{t.login.prompt}
		</p>

		<label class="mt-6 block text-sm font-medium" for="password">{t.login.password}</label>
		<input
			id="password"
			name="password"
			type="password"
			autocomplete="current-password"
			required
			bind:this={passwordInput}
			class="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
		/>

		{#if form?.error}
			<p class="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">{form.error}</p>
		{/if}

		<button
			type="submit"
			disabled={submitting}
			class="bg-brand-600 hover:bg-brand-700 mt-6 w-full rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
		>
			{submitting ? t.login.submitting : t.login.submit}
		</button>
	</form>
</main>
