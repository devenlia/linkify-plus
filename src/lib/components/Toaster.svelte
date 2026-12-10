<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import { toasts } from '#lib/stores/toasts.svelte.ts';
</script>

<!--
	Two live regions that are always there (one added together with its first
	message is not announced reliably): errors interrupt, confirmations wait
	their turn. The roles sit on the messages, so an empty region is no alert.
-->
<div
	class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
>
	<div aria-live="polite" class="flex flex-col items-center gap-2">
		{#each toasts.list.filter((toast) => toast.kind === 'success') as toast (toast.id)}
			{@render item(toast.id, toast.message, false)}
		{/each}
	</div>
	<div aria-live="assertive" class="flex flex-col items-center gap-2">
		{#each toasts.list.filter((toast) => toast.kind === 'error') as toast (toast.id)}
			{@render item(toast.id, toast.message, true)}
		{/each}
	</div>
</div>

{#snippet item(id: number, message: string, error: boolean)}
	<div
		role={error ? 'alert' : 'status'}
		class="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-2.5 text-sm shadow-lg ring-1
			{error
			? 'bg-red-600 text-white ring-red-700'
			: 'bg-slate-900 text-white ring-slate-900/10 dark:bg-white dark:text-slate-900'}"
	>
		<span>{message}</span>
		<button
			type="button"
			onclick={() => toasts.dismiss(id)}
			aria-label={t.common.dismiss}
			title={t.common.dismiss}
			class="-mr-1 grid size-6 shrink-0 place-items-center rounded-md opacity-70 hover:opacity-100"
		>
			<svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2.5">
				<path d="M6 6l12 12M18 6 6 18" />
			</svg>
		</button>
	</div>
{/snippet}
