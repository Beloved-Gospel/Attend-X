<!-- src/lib/components/dashboard/stat-card.svelte -->
<script lang="ts">
	import type { Component } from 'svelte';
	import * as Card from '$lib/components/ui/card/index.js';
	import { cn } from '$lib/utils';

	let {
		label,
		value,
		delta,
		deltaTone = 'neutral',
		icon: Icon,
		accent = 'primary'
	}: {
		label: string;
		value: string;
		delta?: string;
		deltaTone?: 'up' | 'down' | 'neutral';
		icon?: Component<any>;
		accent?: 'primary' | 'gold' | 'danger';
	} = $props();

	const accentBg: Record<string, string> = {
		primary: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-900/50',
		gold: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/50',
		danger: 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/50'
	};

	const deltaColor: Record<string, string> = {
		up: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md inline-block w-fit',
		down: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 rounded-md inline-block w-fit',
		neutral: 'text-neutral-500 dark:text-neutral-400'
	};
</script>

<Card.Root class="p-6 rounded-2xl border-neutral-200/80 dark:border-neutral-800/80 shadow-sm hover:shadow-md transition-all duration-200 bg-white dark:bg-neutral-900">
	<div class="flex items-start justify-between gap-4">
		<div class="flex flex-col gap-1.5 min-w-0">
			<span class="text-xs font-bold tracking-wider text-neutral-400 dark:text-neutral-500 uppercase truncate">{label}</span>
			<span class="text-2xl font-extrabold tracking-tight text-neutral-900 dark:text-white">{value}</span>
			{#if delta}
				<span class={cn('text-xs font-semibold mt-1', deltaColor[deltaTone])}>{delta}</span>
			{/if}
		</div>
		{#if Icon}
			<div class={cn('flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-xs', accentBg[accent])}>
				<Icon class="size-5" />
			</div>
		{/if}
	</div>
</Card.Root>