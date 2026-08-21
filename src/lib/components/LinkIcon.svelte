<script lang="ts">
	import type { Link } from '$lib/types';

	let { link, size = 'md' }: { link: Link; size?: 'sm' | 'md' } = $props();

	// An emoji override is anything short that is not a URL.
	const isEmoji = $derived(
		Boolean(link.iconOverride) && !/^(https?:)?\/\//i.test(link.iconOverride ?? '')
	);
	const src = $derived(
		isEmoji ? null : (link.iconOverride ?? (link.iconHash ? `/icons/${link.iconHash}` : null))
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

{#if isEmoji}
	<span class="{box} grid place-items-center text-2xl leading-none">{link.iconOverride}</span>
{:else if src}
	<img {src} alt="" loading="lazy" class="{box} rounded-md object-contain" />
{:else}
	<span
		class="{box} bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200 grid place-items-center rounded-md font-semibold"
	>
		{initials}
	</span>
{/if}
