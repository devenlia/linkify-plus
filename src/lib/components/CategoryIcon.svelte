<script lang="ts">
	import type { IconMarkup } from '$lib/types';

	let {
		markup,
		fallback = null,
		size = 'size-4'
	}: {
		markup: IconMarkup | null;
		/** Legacy emoji, for categories created before the icon library. */
		fallback?: string | null;
		size?: string;
	} = $props();
</script>

{#if markup}
	<!-- The body carries its own fill/stroke, so it inherits currentColor. -->
	<svg viewBox={markup.viewBox} class="{size} shrink-0" aria-hidden="true">{@html markup.body}</svg>
{:else if fallback}
	<span class="leading-none" aria-hidden="true">{fallback}</span>
{/if}
