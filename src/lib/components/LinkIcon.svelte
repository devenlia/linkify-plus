<script lang="ts">
	import { plate } from '#lib/actions/plate.ts';
	import { ui } from '#lib/stores/ui.svelte.ts';
	import { isIconifyId, isImageUrl, LOGO_PREFIX, type LinkView } from '#lib/types.ts';

	let {
		link,
		size = 'md',
		plates = true
	}: {
		link: LinkView;
		size?: 'xs' | 'row' | 'sm' | 'md';
		/** Contrast plate behind image icons that would vanish on the tile. */
		plates?: boolean;
	} = $props();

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
	const box = $derived(
		'shrink-0 ' +
			(size === 'xs' ? 'size-5 text-[0.6rem]' : size === 'row' ? 'size-6 text-[0.65rem]' : size === 'sm' ? 'size-7 text-xs' : 'size-10 text-base')
	);
	const plateOptions = $derived({ enabled: plates, dark: ui.dark });
</script>

{#if logo && link.themedLogo}
	<!-- The logo ships a light and a dark variant: the theme picks the file,
	     so no plate is needed. Both stay in the DOM so the theme toggle needs
	     no reload. -->
	<img
		src="/logos/{link.themedLogo.light}.svg"
		alt=""
		loading="lazy"
		class="{box} rounded-md object-contain dark:hidden"
	/>
	<img
		src="/logos/{link.themedLogo.dark}.svg"
		alt=""
		loading="lazy"
		class="{box} hidden rounded-md object-contain dark:block"
	/>
{:else if logo}
	<img
		src="/logos/{logo}.svg"
		alt=""
		loading="lazy"
		use:plate={plateOptions}
		class="{box} rounded-md object-contain"
	/>
{:else if link.iconSvg}
	<svg viewBox={link.iconSvg.viewBox} class="{box} p-0.5" aria-hidden="true">
		{@html link.iconSvg.body}
	</svg>
{:else if emoji}
	<!-- Decorative like the images: the link is named by its title alone. -->
	<span
		class="{box} grid place-items-center leading-none {size === 'md' ? 'text-2xl' : 'text-base'}"
		aria-hidden="true">{emoji}</span
	>
{:else if url}
	<img
		src={url}
		alt=""
		loading="lazy"
		use:plate={plateOptions}
		class="{box} rounded-md object-contain"
	/>
{:else if link.iconHash}
	<img
		src="/icons/{link.iconHash}"
		alt=""
		loading="lazy"
		use:plate={plateOptions}
		class="{box} rounded-md object-contain"
	/>
{:else}
	<span
		class="{box} bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200 grid shrink-0 place-items-center rounded-md font-semibold"
		aria-hidden="true"
	>
		{initials}
	</span>
{/if}
