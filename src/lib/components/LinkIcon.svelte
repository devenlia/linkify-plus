<script lang="ts">
	import { isIconifyId, isImageUrl, LOGO_PREFIX, type LinkView } from '$lib/types';

	let { link, size = 'md' }: { link: LinkView; size?: 'sm' | 'md' } = $props();

	const override = $derived(link.iconOverride?.trim() ?? '');
	/** A logo from the vendored library, served from our own origin. */
	const logo = $derived(override.startsWith(LOGO_PREFIX) ? override.slice(LOGO_PREFIX.length) : null);
	/** A pasted image URL. */
	const url = $derived(!logo && !link.iconSvg && override && isImageUrl(override) ? override : null);
	/**
	 * Anything else non-empty is a legacy emoji — except an icon id that no
	 * longer resolves, which would otherwise show up as raw text.
	 */
	const emoji = $derived(
		!logo && !link.iconSvg && override && !url && !isIconifyId(override) ? override : null
	);

	const initials = $derived(
		link.name
			.split(/\s+/)
			.slice(0, 2)
			.map((word) => word[0] ?? '')
			.join('')
			.toUpperCase()
	);
	const box = $derived(size === 'sm' ? 'size-6 text-xs' : 'size-10 text-base');
</script>

{#if logo}
	<img src="/logos/{logo}.svg" alt="" loading="lazy" class="{box} rounded-md object-contain" />
{:else if link.iconSvg}
	<svg viewBox={link.iconSvg.viewBox} class="{box} p-0.5" aria-hidden="true">
		{@html link.iconSvg.body}
	</svg>
{:else if emoji}
	<!-- Decorative like the images: the link is named by its title alone. -->
	<span class="{box} grid place-items-center text-2xl leading-none" aria-hidden="true">{emoji}</span>
{:else if url}
	<img src={url} alt="" loading="lazy" class="{box} rounded-md object-contain" />
{:else if link.iconHash}
	<img
		src="/icons/{link.iconHash}"
		alt=""
		loading="lazy"
		class="{box} rounded-md object-contain"
	/>
{:else}
	<span
		class="{box} bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200 grid place-items-center rounded-md font-semibold"
		aria-hidden="true"
	>
		{initials}
	</span>
{/if}
