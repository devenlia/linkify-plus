<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.ts';
</script>

<main class="grid flex-1 place-items-center p-10 text-center">
	<div>
		<p class="text-6xl font-semibold text-slate-300 dark:text-slate-700">{page.status}</p>
		<p class="mt-2 text-slate-600 dark:text-slate-400">{page.error?.message ?? t.error.fallback}</p>
		<a href="/" class="text-brand-600 mt-6 inline-block text-sm underline underline-offset-2">
			{t.error.back}
		</a>
	</div>
</main>
