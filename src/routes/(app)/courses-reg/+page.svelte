<!-- INTENDED PATH: src/routes/(app)/courses-reg/+page.svelte -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import {
		BookOpen,
		Check,
		RefreshCw,
		Loader2,
		AlertTriangle,
		Link2Off,
		Sparkles,
		ArrowRightLeft,
		Filter,
		X,
		LayoutGrid,
		List,
		ChevronLeft,
		ChevronRight
	} from '@lucide/svelte';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let showFilterDialog = $state(false);
	let draftSession = $state(data.selectedSessionId);
	let draftSemester = $state(data.selectedSemester);
	let submitting = $state(false);
	let viewMode = $state<'cards' | 'list'>('cards');
	let currentPage = $state(1);
	const PAGE_SIZE = 9;
	let refreshing = $state(false);

	$effect(() => {
		draftSession = data.selectedSessionId;
		draftSemester = data.selectedSemester;
	});
	$effect(() => {
		data.rows;
		currentPage = 1;
	});

	const formError = $derived(form && 'error' in form ? (form.error as string) : null);
	const formNeedsReconnect = $derived(
		form && 'needsReconnect' in form && form.needsReconnect === true
	);
	const formSuccess = $derived(form && 'success' in form && form.success);
	const totalPages = $derived(Math.max(1, Math.ceil(data.rows.length / PAGE_SIZE)));
	const pagedRows = $derived(
		data.rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
	);

	const STATUS_META: Record<string, { label: string; class: string }> = {
		new: {
			label: 'New on Sabify',
			class:
				'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900'
		},
		updated: {
			label: 'Updated',
			class:
				'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'
		},
		removed: {
			label: 'Removed on Sabify',
			class:
				'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900'
		},
		synced: {
			label: 'In sync',
			class:
				'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700'
		}
	};

	function applyFilters() {
		const params = new URLSearchParams($page.url.searchParams);
		if (draftSession) params.set('session', draftSession);
		else params.delete('session');
		if (draftSemester && draftSemester !== 'all') params.set('semester', draftSemester);
		else params.delete('semester');
		showFilterDialog = false;
		goto(`?${params.toString()}`, { invalidateAll: true });
	}

	const toAddIds = $derived(
		data.rows
			.filter((r) => r.status === 'new' || r.status === 'updated')
			.map((r) => r.sabifyCourseId)
			.filter(Boolean) as string[]
	);
	const toRemoveIds = $derived(
		data.rows
			.filter((r) => r.status === 'removed' && r.attendxCourseId)
			.map((r) => r.attendxCourseId!)
	);
	const courseIdsJson = $derived(JSON.stringify(toAddIds));
	const removeIdsJson = $derived(JSON.stringify(toRemoveIds));
</script>


<svelte:head>
	<title>Course Sync — AttendX</title>
</svelte:head>

<div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
	<div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">Course sync</h1>
			<p class="text-sm text-neutral-500 dark:text-neutral-400">
				Your Sabify registrations appear here. Confirm to copy them into AttendX for attendance.
			</p>
		</div>
		<div class="flex items-center gap-2 shrink-0">
			{#if data.rows.length > 0}
				<div
					class="inline-flex h-9 items-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-0.5"
				>
					<button
						type="button"
						onclick={() => (viewMode = 'cards')}
						class="inline-flex size-8 items-center justify-center rounded-lg transition-colors {viewMode ===
						'cards'
							? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white'
							: 'text-neutral-500'}"
						aria-label="Card view"
					>
						<LayoutGrid class="size-3.5" />
					</button>
					<button
						type="button"
						onclick={() => (viewMode = 'list')}
						class="inline-flex size-8 items-center justify-center rounded-lg transition-colors {viewMode ===
						'list'
							? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white'
							: 'text-neutral-500'}"
						aria-label="List view"
					>
						<List class="size-3.5" />
					</button>
				</div>
			{/if}
			<button
				type="button"
				onclick={() => (showFilterDialog = true)}
				class="inline-flex h-9 items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800"
			>
				<Filter class="size-3.5 text-indigo-600" />
				<span class="truncate max-w-[10rem]">{data.currentSessionName}</span>
				<span class="text-neutral-400">·</span>
				<span>
					{#if data.selectedSemester === '1'}1st{:else if data.selectedSemester === '2'}2nd{:else}All{/if}
				</span>
			</button>
		</div>
	</div>

	{#if formError}
		<div
			class="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-400 flex flex-col sm:flex-row sm:items-center gap-3"
		>
			<span class="flex-1">{formError}</span>
			{#if formNeedsReconnect}
				<Button
					href="/api/auth/callback"
					class="bg-indigo-600 hover:bg-indigo-500 text-white h-9 rounded-xl shrink-0"
				>
					Reconnect Sabify
				</Button>
			{/if}
		</div>
	{/if}

	{#if formSuccess}
		<div
			class="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400 flex flex-wrap items-center gap-2"
		>
			<Check class="size-4 shrink-0" />
			<span>
				Synced
				{#if 'added' in form && form.added} · {form.added} added{/if}
				{#if 'updated' in form && form.updated} · {form.updated} updated{/if}
				{#if 'removed' in form && form.removed} · {form.removed} removed{/if}
			</span>
			<a
				href="/courses"
				class="text-indigo-600 dark:text-indigo-400 underline text-xs ml-auto"
			>
				My courses
			</a>
		</div>
	{/if}

	{#if !data.hasSabifyToken}
		<div
			class="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-6 py-14 text-center space-y-3"
		>
			<Link2Off class="size-10 mx-auto text-neutral-300" />
			<p class="text-sm font-semibold text-neutral-900 dark:text-white">
				Sabify account not linked
			</p>
			<p class="text-sm text-neutral-500 max-w-sm mx-auto">
				Sign in with Sabify SSO so AttendX can load your official course registrations.
			</p>
			<Button
				href="/api/auth/callback"
				class="bg-indigo-600 hover:bg-indigo-500 text-white h-10 rounded-xl"
			>
				Continue with Sabify
			</Button>
		</div>
	{:else if data.sabifyNeedsReconnect}
		<!-- Silent refresh failed — user stays logged in to AttendX -->
		<div
			class="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-5 py-6 space-y-4"
		>
			<div class="flex items-start gap-3">
				<div
					class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300"
				>
					<AlertTriangle class="size-4" />
				</div>
				<div class="min-w-0 space-y-1">
					<p class="text-sm font-semibold text-neutral-900 dark:text-white">
						Sabify connection needs a refresh
					</p>
					<p class="text-sm text-neutral-600 dark:text-neutral-400">
						{data.sabifyError ??
							'Your link to Sabify is no longer valid. Reconnect once to keep course data in sync.'}
					</p>
				</div>
			</div>
			<div class="flex flex-wrap gap-2">
				<Button
					href="/api/auth/callback"
					class="bg-indigo-600 hover:bg-indigo-500 text-white h-10 rounded-xl"
				>
					Reconnect Sabify
				</Button>
				<a
					href={$page.url.pathname + $page.url.search}
					data-sveltekit-reload
					onclick={() => (refreshing = true)}
					class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 px-3 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 {refreshing
						? 'opacity-70 pointer-events-none'
						: ''}"
				>
					{#if refreshing}
						<Loader2 class="size-3.5 animate-spin" />
					{:else}
						<RefreshCw class="size-3.5" />
					{/if}
					Try again
				</a>
			</div>
		</div>
	{:else if data.sabifyError}
		<div
			class="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2"
		>
			<AlertTriangle class="size-4 shrink-0 mt-0.5" />
			{data.sabifyError}
		</div>
	{:else}
		{#if data.pendingChanges > 0}
			<div
				class="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/30 px-4 py-4 sm:px-5 space-y-3"
			>
				<div class="flex items-start gap-3">
					<div
						class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600"
					>
						<ArrowRightLeft class="size-4" />
					</div>
					<div class="min-w-0 space-y-1">
						<p class="text-sm font-semibold text-neutral-900 dark:text-white">
							{data.pendingChanges} change{data.pendingChanges === 1 ? '' : 's'} from Sabify
						</p>
						<p class="text-xs text-neutral-600 dark:text-neutral-400">
							{#if data.counts.new}{data.counts.new} new{/if}
							{#if data.counts.updated}{#if data.counts.new} · {/if}{data.counts.updated} updated{/if}
							{#if data.counts.removed}{#if data.counts.new || data.counts.updated} · {/if}{data.counts.removed} removed{/if}.
							Confirm to write these into AttendX.
						</p>
					</div>
				</div>
				<form
					method="POST"
					action="?/confirmSync"
					use:enhance={() => {
						submitting = true;
						return async ({ update }) => {
							await update();
							submitting = false;
						};
					}}
					class="flex flex-wrap items-center gap-2"
				>
					<input type="hidden" name="courseIdsJson" value={courseIdsJson} />
					<input type="hidden" name="removeIdsJson" value={removeIdsJson} />
					<Button
						type="submit"
						disabled={submitting}
						class="bg-indigo-600 hover:bg-indigo-500 text-white h-10 rounded-xl gap-2"
					>
						{#if submitting}
							<Loader2 class="size-4 animate-spin" /> Syncing…
						{:else}
							<Check class="size-4" /> Confirm &amp; sync to AttendX
						{/if}
					</Button>
					<a
						href={$page.url.pathname + $page.url.search}
						data-sveltekit-reload
						onclick={() => (refreshing = true)}
						class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 px-3 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 {refreshing
							? 'opacity-70 pointer-events-none'
							: ''}"
					>
						{#if refreshing}
							<Loader2 class="size-3.5 animate-spin" />
						{:else}
							<RefreshCw class="size-3.5" />
						{/if}
						Recheck Sabify
					</a>
				</form>
			</div>
		{:else if data.rows.length > 0}
			<div
				class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3 flex items-center gap-3 text-sm"
			>
				<div
					class="flex size-8 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600"
				>
					<Sparkles class="size-4" />
				</div>
				<p>
					<span class="font-medium">Everything is in sync</span>
					<span class="text-neutral-500">
						· {data.counts.synced} course{data.counts.synced === 1 ? '' : 's'}
					</span>
				</p>
			</div>
		{/if}

		{#if data.rows.length === 0}
			<div
				class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-6 py-14 text-center space-y-3"
			>
				<BookOpen class="size-9 mx-auto text-neutral-300" />
				<p class="text-sm font-medium">No courses for this filter</p>
				<p class="text-sm text-neutral-500">
					Try another semester or session, or register on Sabify first.
				</p>
			</div>
		{:else if viewMode === 'cards'}
			<ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
				{#each pagedRows as row (row.sabifyCourseId ?? row.attendxCourseId ?? row.code)}
					{@const meta = STATUS_META[row.status]}
					<li
						class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 {row.status ===
						'new'
							? 'border-indigo-300 dark:border-indigo-800 ring-1 ring-indigo-200/50'
							: ''} {row.status === 'removed' ? 'opacity-70' : ''}"
					>
						<div class="flex items-start justify-between gap-3">
							<div class="min-w-0 space-y-1">
								<p
									class="text-sm font-semibold font-mono text-indigo-600 dark:text-indigo-400 truncate"
								>
									{row.code}
								</p>
								<p class="text-xs text-neutral-500 line-clamp-2">{row.title}</p>
							</div>
							<span
								class="shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium {meta.class}"
							>
								{meta.label}
							</span>
						</div>
						<div class="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-neutral-500">
							{#if row.department}<span>{row.department}</span>{/if}
							{#if row.creditUnits != null}<span>· {row.creditUnits} units</span>{/if}
							{#if row.level != null}<span>· {row.level}L</span>{/if}
							{#if row.semester}<span>· {row.semester}</span>{/if}
						</div>
						{#if row.status === 'removed'}
							<p class="mt-2 text-[11px] text-rose-600">
								Confirming sync will unenroll this course in AttendX.
							</p>
						{/if}
						{#if row.status === 'synced' && row.attendxCourseId}
							<a
								href="/courses"
								class="mt-2 inline-block text-[11px] text-indigo-600 hover:underline"
							>
								View in My courses
							</a>
						{/if}
					</li>
				{/each}
			</ul>
			{#if totalPages > 1}
				<div class="flex items-center justify-between pt-2">
					<p class="text-xs text-neutral-500">Page {currentPage} of {totalPages}</p>
					<div class="flex gap-1.5">
						<button
							type="button"
							disabled={currentPage <= 1}
							onclick={() => (currentPage = Math.max(1, currentPage - 1))}
							class="h-8 px-2.5 rounded-lg border text-xs disabled:opacity-40"
						>
							<ChevronLeft class="size-3.5 inline" /> Prev
						</button>
						<button
							type="button"
							disabled={currentPage >= totalPages}
							onclick={() => (currentPage = Math.min(totalPages, currentPage + 1))}
							class="h-8 px-2.5 rounded-lg border text-xs disabled:opacity-40"
						>
							Next <ChevronRight class="size-3.5 inline" />
						</button>
					</div>
				</div>
			{/if}
		{:else}
			<ul class="space-y-2">
				{#each data.rows as row (row.sabifyCourseId ?? row.attendxCourseId ?? row.code)}
					{@const meta = STATUS_META[row.status]}
					<li
						class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3.5"
					>
						<div class="flex items-start justify-between gap-3">
							<div class="min-w-0">
								<p class="text-sm font-medium">
									<span class="font-mono text-indigo-600">{row.code}</span> — {row.title}
								</p>
								<div class="flex flex-wrap gap-x-2 text-[11px] text-neutral-500 mt-1">
									{#if row.department}<span>{row.department}</span>{/if}
									{#if row.level != null}<span>· {row.level}L</span>{/if}
								</div>
							</div>
							<span
								class="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium {meta.class}"
							>
								{meta.label}
							</span>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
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
				<p class="text-xs font-semibold uppercase tracking-wide text-neutral-500">
					Academic session
				</p>
				{#if data.sessions.length === 0}
					<p class="text-sm text-neutral-500">No sessions from Sabify yet.</p>
				{:else}
					<label
						class="flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer {!draftSession
							? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
							: 'border-neutral-200 dark:border-neutral-800'}"
					>
						<input
							type="radio"
							name="session"
							value=""
							checked={!draftSession}
							onchange={() => (draftSession = '')}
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
							onclick={() => (draftSemester = opt.value)}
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