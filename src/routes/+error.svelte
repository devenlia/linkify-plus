<script lang="ts">
	import { page } from '$app/state';
</script>

<main class="grid flex-1 place-items-center p-10 text-center">
	<div>
		<p class="text-6xl font-semibold text-slate-300 dark:text-slate-700">{page.status}</p>
		<p class="mt-2 text-slate-500">{page.error?.message ?? 'Etwas ist schiefgelaufen.'}</p>
		<a href="/" class="text-brand-600 mt-6 inline-block text-sm underline underline-offset-2">
			Zurück zum Dashboard
		</a>
	</div>
</main>
