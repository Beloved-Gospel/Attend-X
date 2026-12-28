<!-- INTENDED PATH: src/routes/(app)/courses/+page.svelte -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card';
	import {
		BookOpen,
		ArrowRight,
		Filter,
		X,
		Layers,
		Link2
	} from '@lucide/svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let showFilterDialog = $state(false);
	let draftSession = $state(data.selectedSessionId ?? '');
	let draftSemester = $state<'all' | '1' | '2'>(data.selectedSemester ?? 'all');

	$effect(() => {
		draftSession = data.selectedSessionId;
		draftSemester = data.selectedSemester;
	});

	function applyFilters() {
		const params = new URLSearchParams($page.url.searchParams);
		if (draftSession) params.set('session', draftSession);
		else params.delete('session');
		if (draftSemester && draftSemester !== 'all') params.set('semester', draftSemester);
		else params.delete('semester');
		showFilterDialog = false;
		goto(`?${params.toString()}`, { invalidateAll: true });
	}

	function semesterChip(s: string) {
		if (s === '1') return '1st';
		if (s === '2') return '2nd';
		return null;
	}
</script>


<svelte:head>
	<title>Courses — AttendX</title>
</svelte:head>

<div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
				<BookOpen class="size-6 text-indigo-600" />
				<span>My Courses</span>
			</h1>
						<p class="text-sm text-neutral-500 dark:text-neutral-400">
				Courses you've registered for in your current session, level and department.
			</p>
		</div>
		{#if data.totalCount > 0}
			<button
				type="button"
				onclick={() => (showFilterDialog = true)}
				class="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 self-start"
			>
				<Filter class="size-3.5 text-indigo-600" />
				<span class="truncate max-w-[12rem]">{data.currentSessionName}</span>
				<span class="text-neutral-400">·</span>
				<span>
					{#if data.selectedSemester === '1'}1st semester
					{:else if data.selectedSemester === '2'}2nd semester
					{:else}All semesters{/if}
				</span>
			</button>
		{/if}
	</div>

	{#if data.totalCount === 0}
		<Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl">
			<CardContent class="flex flex-col items-center justify-center py-16 text-center px-4">
				<div
					class="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400 mb-3"
				>
					<Layers class="size-6" />
				</div>
				<p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">
					You haven't registered for any courses yet.
				</p>
				<p class="text-xs text-neutral-500 mt-1 max-w-sm">
					Sync your Sabify registrations to start taking attendance.
				</p>
				<Button
					href="/courses-reg"
					class="mt-4 bg-indigo-600 hover:bg-indigo-500 text-white h-9 rounded-xl"
				>
					Sync from Sabify
				</Button>
			</CardContent>
		</Card>
	{:else if data.courses.length === 0}
		<div
			class="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-5 py-10 text-center space-y-3"
		>
			<p class="text-sm font-medium">No courses for this filter</p>
			<p class="text-sm text-neutral-500">Try another semester or session.</p>
			<button type="button" onclick={() => (showFilterDialog = true)} class="text-sm text-indigo-600 hover:underline">
				Change filter
			</button>
		</div>
	{:else}
		<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
			{#each data.courses as c (c.id)}
				{@const sem = semesterChip(c.semester)}
				<Card
					class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs flex flex-col justify-between hover:border-neutral-300 dark:hover:border-neutral-700 transition-all"
				>
					<div>
						<CardHeader class="space-y-2">
							<div class="flex items-center justify-between gap-2">
								<Badge
									variant="outline"
									class="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg text-indigo-600 dark:text-indigo-400"
								>
									{c.code}
								</Badge>
								<div class="flex items-center gap-1.5">
									{#if sem}
										<span class="text-[10px] text-neutral-500 border rounded px-1.5 py-0.5">{sem}</span>
									{/if}
									{#if c.sabifyCourseId}
										<span
											class="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
										>
											<Link2 class="size-3" /> Sabify
										</span>
									{/if}
								</div>
							</div>
							<CardTitle class="text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
								{c.title}
							</CardTitle>
							<CardDescription class="text-xs">
								{c.department ?? '—'}
								{#if c.level} · {c.level} Level{/if}
								{#if c.creditUnits != null} · {c.creditUnits} units{/if}
							</CardDescription>
						</CardHeader>
						<CardContent class="pt-0 text-xs text-neutral-500">
							{#if c.sessionName}
								<p>Session: {c.sessionName}</p>
							{/if}
							<p class="mt-1">
								Enrolled {new Date(c.enrolledAt).toLocaleDateString()}
							</p>
						</CardContent>
					</div>
					<CardFooter class="pt-4 border-t border-neutral-100 dark:border-neutral-800/60">
						<Button
							variant="ghost"
							href="/courses"
							class="w-full justify-between h-9 text-xs rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 group"
						>
							<span>View attendance</span>
							<ArrowRight class="size-3.5 group-hover:translate-x-0.5 transition-transform" />
						</Button>
					</CardFooter>
				</Card>
			{/each}
		</div>
	{/if}
</div>

{#if showFilterDialog}
	<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
		onclick={() => (showFilterDialog = false)}
		role="presentation"
	>
		<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
		<div
			class="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl p-5 sm:p-6 space-y-5"
			onclick={(e) => e.stopPropagation()}
			role="dialog"
			aria-modal="true"
		>
			<div class="flex items-center justify-between">
				<h2 class="text-base font-semibold">Session &amp; semester</h2>
				<button
					type="button"
					onclick={() => (showFilterDialog = false)}
					class="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
					aria-label="Close"
				>
					<X class="size-4" />
				</button>
			</div>
			<div class="space-y-2">
				<p class="text-xs font-semibold uppercase tracking-wide text-neutral-500">Academic session</p>
				{#if data.sessions.length === 0}
					<p class="text-sm text-neutral-500">
						{#if !data.hasSabifyToken}
							Link Sabify to load academic sessions.
						{:else}
							No sessions returned from Sabify yet.
						{/if}
					</p>
				{:else}
										<label
						class="flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer {draftSession ===
						'all'
							? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
							: 'border-neutral-200 dark:border-neutral-800'}"
					>
						<input
							type="radio"
							name="session"
							value="all"
							bind:group={draftSession}
							class="accent-indigo-600"
						/>
						<span class="text-sm font-medium flex-1">All sessions</span>
					</label>
					{#each data.sessions as s (s.id)}
						<label
							class="flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer {draftSession ===
							s.id
								? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
								: 'border-neutral-200 dark:border-neutral-800'}"
						>
							<input
								type="radio"
								name="session"
								value={s.id}
								bind:group={draftSession}
								class="accent-indigo-600"
							/>
							<span class="text-sm font-medium flex-1">{s.name}</span>
							{#if s.isActive}
								<Badge variant="secondary" class="text-[10px]">Current</Badge>
							{/if}
						</label>
					{/each}
				{/if}
			</div>
			<div class="space-y-2">
				<p class="text-xs font-semibold uppercase tracking-wide text-neutral-500">Semester</p>
				<div class="grid grid-cols-3 gap-2">
					{#each [
						{ value: 'all', label: 'All' },
						{ value: '1', label: '1st' },
						{ value: '2', label: '2nd' }
					] as opt}
						<button
							type="button"
							onclick={() => (draftSemester = opt.value as 'all' | '1' | '2')}
							class="h-10 rounded-xl border text-sm font-medium {draftSemester === opt.value
								? 'border-indigo-600 bg-indigo-600 text-white'
								: 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'}"
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>
			<Button
				type="button"
				onclick={applyFilters}
				class="w-full h-10 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl"
			>
				Apply filter
			</Button>
		</div>
	</div>
{/if}
