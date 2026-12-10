<script lang="ts">
	import { isIconifyId, type IconMarkup } from '#lib/types.ts';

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
<!-- An icon id that no longer resolves would otherwise show up as raw text. -->
{:else if fallback && !isIconifyId(fallback)}
	<span class="leading-none" aria-hidden="true">{fallback}</span>
{/if}
