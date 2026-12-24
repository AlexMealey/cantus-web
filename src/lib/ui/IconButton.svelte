<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon, { type IconName } from './Icon.svelte';

	/**
	 * A button that is only an icon, with its label as a tooltip. With `words`
	 * the label is shown as long as the surrounding `.actions` row is wide enough.
	 */
	type Props = Omit<HTMLButtonAttributes, 'children'> & {
		label: string;
		icon: IconName;
		words?: boolean;
		/** Makes it a link */
		href?: string;
	};
	let { label, icon, words = false, href, class: look = 'quiet', ...rest }: Props = $props();
</script>

{#if href}
	<a {href} class={['button', !words && 'icon', look]} aria-label={label} title={label}>
		<Icon name={icon} />{#if words}<span class="words">{label}</span>{/if}
	</a>
{:else}
	<button type="button" class={[!words && 'icon', look]} aria-label={label} title={label} {...rest}>
		<Icon name={icon} />{#if words}<span class="words">{label}</span>{/if}
	</button>
{/if}
