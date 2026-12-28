<!-- src/routes/(app)/timetable/+page.svelte -->
<script lang="ts">
	import { enhance, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		CalendarDays, MapPin, User, Clock, LayoutGrid, List, AlignLeft,
		Plus, Pencil, Trash2, X, Save, AlertTriangle, Loader2, DownloadCloud,
		LockKeyhole,
	} from '@lucide/svelte';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const DAY_LABELS: Record<string, { short: string; full: string }> = {
		MONDAY:    { short: 'Mon', full: 'Monday'    },
		TUESDAY:   { short: 'Tue', full: 'Tuesday'   },
		WEDNESDAY: { short: 'Wed', full: 'Wednesday' },
		THURSDAY:  { short: 'Thu', full: 'Thursday'  },
		FRIDAY:    { short: 'Fri', full: 'Friday'    },
		SATURDAY:  { short: 'Sat', full: 'Saturday'  },
		SUNDAY:    { short: 'Sun', full: 'Sunday'    },
	};
	const DAY_COLORS: Record<string, string> = {
		MONDAY:    'text-rose-600 dark:text-rose-400',
		TUESDAY:   'text-orange-600 dark:text-orange-400',
		WEDNESDAY: 'text-amber-600 dark:text-amber-400',
		THURSDAY:  'text-emerald-600 dark:text-emerald-400',
		FRIDAY:    'text-teal-600 dark:text-teal-400',
		SATURDAY:  'text-blue-600 dark:text-blue-400',
		SUNDAY:    'text-violet-600 dark:text-violet-400',
	};

	const TODAY_KEY = (
		['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'] as const
	)[new Date().getDay()];

	type ViewMode = 'timeline' | 'grid' | 'list';
	let view = $state<ViewMode>('timeline');

	function formatMinutes(mins: number): string {
		const h = Math.floor(mins / 60), m = mins % 60;
		const period = h >= 12 ? 'PM' : 'AM';
		const displayH = h % 12 === 0 ? 12 : h % 12;
		return `${displayH}:${m.toString().padStart(2, '0')} ${period}`;
	}
	function timeStrToMinutes(t: string): number {
		if (!t) return 0;
		const [h, m] = t.split(':').map(Number);
		return h * 60 + m;
	}
	function minutesToTimeStr(mins: number): string {
		return `${Math.floor(mins / 60).toString().padStart(2, '0')}:${(mins % 60).toString().padStart(2, '0')}`;
	}

	const TL_START = 7 * 60, TL_END = 21 * 60, HOUR_PX = 56;
	const HOURS = Array.from({ length: (TL_END - TL_START) / 60 }, (_, i) => {
		const h = i + 7;
		return `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? 'PM' : 'AM'}`;
	});

	function minsToPx(m: number)   { return ((m - TL_START) / 60) * HOUR_PX; }
	function entryTopPx(e: any)    { return minsToPx(e.startMinutes); }
	function entryHeightPx(e: any) { return Math.max(minsToPx(e.endMinutes) - minsToPx(e.startMinutes), 34); }

	function layoutDayEntries(entries: any[]) {
		const sorted = [...entries].sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);
		const result: Array<{ entry: any; col: number; cols: number }> = [];
		let cluster: Array<{ entry: any; col: number }> = [];
		let columnEnds: number[] = [];
		let clusterEnd = -Infinity;
		function flush() {
			if (!cluster.length) return;
			const cols = columnEnds.length;
			for (const item of cluster) result.push({ ...item, cols });
			cluster = []; columnEnds = [];
		}
		for (const entry of sorted) {
			if (entry.startMinutes >= clusterEnd) { flush(); clusterEnd = -Infinity; }
			let col = columnEnds.findIndex((end) => end <= entry.startMinutes);
			if (col === -1) { col = columnEnds.length; columnEnds.push(entry.endMinutes); }
			else columnEnds[col] = entry.endMinutes;
			cluster.push({ entry, col });
			clusterEnd = Math.max(clusterEnd, entry.endMinutes);
		}
		flush();
		return result;
	}

	const hasAnyCourses = $derived((data.registeredCourses ?? []).length > 0);
	const hasAnyEntry   = $derived(data.days.some((d: string) => (data.byDay[d]?.length ?? 0) > 0));

	const lockedCount = $derived(
		(data.registeredCourses ?? []).filter((c: any) => c.manuallyOverridden).length
	);

	const dateRange = $derived.by(() => {
		if (!data.weekStart || !data.weekEnd) return null;
		const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
		return `${new Date(data.weekStart).toLocaleDateString(undefined, opts)} – ${new Date(data.weekEnd).toLocaleDateString(undefined, opts)}`;
	});

	const inputClass = 'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';

	function emptyAdd(day?: string) {
		return {
			day: day ?? data.days[0],
			startTime: '09:00',
			endTime: '11:00',
			courseId: data.registeredCourses?.[0]?.id ?? '',
			venue: '',
			lecturerName: '',
		};
	}

	// Lecturer-only state
	let showAdd     = $state(false);
	let newEntry    = $state(emptyAdd());
	let editEntry   = $state<any | null>(null);
	let deleteTarget = $state<any | null>(null);
	let saving      = $state(false);
	let formError   = $state('');

	// Shared
	let syncing  = $state(false);
	let syncMsg  = $state('');

	function openAdd(day?: string) {
		if (!data.isLecturer) return;
		newEntry  = emptyAdd(day);
		formError = '';
		showAdd   = true;
	}
	function openEdit(entry: any) {
		if (!data.isLecturer) return;
		editEntry = {
			id:           entry.id,
			day:          entry.day,
			startTime:    minutesToTimeStr(entry.startMinutes),
			endTime:      minutesToTimeStr(entry.endMinutes),
			courseId:     entry.courseId,
			venue:        entry.venue ?? '',
			lecturerName: entry.lecturerName ?? '',
		};
		formError = '';
	}

	// Drag — lecturer only
	let dragging      = $state<any | null>(null);
	let dragOverDay   = $state<string | null>(null);
	let dragOverHourIdx = $state<number | null>(null);
	let dragError     = $state('');
	let justDragged   = $state(false);

	function onDragStart(e: DragEvent, entry: any) {
		if (!data.isLecturer) return;
		dragging = entry;
		e.dataTransfer!.effectAllowed = 'move';
	}
	function onDragOverSlot(e: DragEvent, day: string, hourIdx: number) {
		if (!data.isLecturer || !dragging) return;
		e.preventDefault();
		dragOverDay     = day;
		dragOverHourIdx = hourIdx;
	}
	async function onDrop(e: DragEvent, day: string, hourIdx: number) {
		if (!data.isLecturer) return;
		e.preventDefault();
		dragOverDay = null; dragOverHourIdx = null;
		justDragged = true;
		setTimeout(() => (justDragged = false), 300);
		if (!dragging) return;
		const entry = dragging; dragging = null;
		const duration = entry.endMinutes - entry.startMinutes;
		const newStart = TL_START + hourIdx * 60;
		const newEnd   = newStart + duration;
		if (entry.day === day && entry.startMinutes === newStart) return;
		const body = new FormData();
		body.set('id', entry.id);
		body.set('day', day);
		body.set('startMinutes', String(newStart));
		body.set('endMinutes',   String(newEnd));
		dragError = '';
		const res    = await fetch('?/movePersonal', { method: 'POST', body });
		const result = deserialize(await res.text());
		if (result.type === 'success')  await invalidateAll();
		else if (result.type === 'failure') dragError = (result.data as any)?.message ?? 'Move failed.';
	}

	async function syncFromSabify() {
		syncing = true; syncMsg = '';
		const res    = await fetch('?/syncFromSabify', { method: 'POST', body: new FormData() });
		const result = deserialize(await res.text());
		syncing = false;
		if (result.type === 'success') { syncMsg = (result.data as any)?.message ?? 'Synced.'; await invalidateAll(); }
		else if (result.type === 'failure') syncMsg = (result.data as any)?.message ?? 'Sync failed.';
	}

	const formFlash = $derived(form && 'message' in form ? String((form as any).message) : '');
</script>

<svelte:head>
	<title>Timetable — AttendX</title>
</svelte:head>

<div class="flex flex-col bg-background min-h-[100svh]">
	{#if !hasAnyCourses}
		<div class="flex-1 flex items-center justify-center p-6">
			<div class="flex flex-col items-center gap-4 text-center max-w-sm">
				<CalendarDays class="size-12 text-muted-foreground/40" />
				<div>
					<h3 class="text-lg font-semibold">No timetable yet</h3>
					<p class="mt-1 text-sm text-muted-foreground">
						Sync courses from Sabify first, then pull lecture times here.
					</p>
				</div>
				<a href="/courses-reg" class="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
					Course registration
				</a>
			</div>
		</div>
	{:else}
		<!-- Header -->
		<div class="sticky top-0 z-20 border-b bg-card/95 backdrop-blur-sm">
			<div class="flex items-center gap-2 px-3 py-2.5 sm:px-4 flex-wrap">
				<div class="size-9 sm:size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
					<CalendarDays class="size-4 sm:size-5" />
				</div>
				<div class="flex-1 min-w-0">
					<h1 class="text-base sm:text-lg font-extrabold tracking-tight leading-tight">Timetable</h1>
					{#if dateRange}
						<p class="text-[11px] text-muted-foreground leading-tight truncate">{dateRange}</p>
					{/if}
				</div>
				<div class="flex items-center gap-1.5 shrink-0">
					{#if data.hasSabifyToken}
						<button
							type="button"
							onclick={syncFromSabify}
							disabled={syncing}
							class="inline-flex h-8 items-center gap-1 px-2.5 rounded-md border text-xs font-medium hover:bg-muted disabled:opacity-50"
							title={lockedCount > 0 ? `Sync from Sabify (${lockedCount} course(s) locked by lecturer)` : 'Pull lecture times from Sabify'}
						>
							{#if syncing}<Loader2 class="size-3.5 animate-spin" />{:else}<DownloadCloud class="size-3.5" />{/if}
							<span class="hidden sm:inline">Sync Sabify</span>
							{#if lockedCount > 0}<LockKeyhole class="size-3 text-amber-500" />{/if}
						</button>
					{/if}

					{#if data.isLecturer}
						<button
							type="button"
							class="inline-flex h-8 items-center gap-1 px-2.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90"
							onclick={() => openAdd()}
						>
							<Plus class="size-3.5" /> <span class="hidden sm:inline">Add</span>
						</button>
					{/if}

					<div class="flex items-center gap-0.5 bg-muted border rounded-lg p-0.5">
						{#each ([['timeline', AlignLeft], ['grid', LayoutGrid], ['list', List]] as const) as [v, Icon]}
							<button
								type="button"
								class="size-7 rounded-md flex items-center justify-center transition-colors {view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}"
								onclick={() => (view = v)}
							><Icon class="size-3.5" /></button>
						{/each}
					</div>
				</div>
			</div>
		</div>

		{#if data.conflicts?.length}
			<div class="mx-3 sm:mx-4 mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
				<AlertTriangle class="size-3.5 shrink-0 mt-0.5" />
				<span>{data.conflicts.length} time conflict{data.conflicts.length === 1 ? '' : 's'} on your timetable.</span>
			</div>
		{/if}

		{#if !data.isLecturer && lockedCount > 0}
			<div class="mx-3 sm:mx-4 mt-3 rounded-lg border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex gap-2">
				<LockKeyhole class="size-3.5 shrink-0 mt-0.5" />
				<span>{lockedCount} course(s) have been manually set by a lecturer and will not be overwritten by Sabify sync.</span>
			</div>
		{/if}

		{#if syncMsg || formFlash}
			<div class="mx-3 sm:mx-4 mt-3 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
				{syncMsg || formFlash}
			</div>
		{/if}
		{#if dragError}
			<div class="mx-3 sm:mx-4 mt-2 text-xs text-destructive">{dragError}</div>
		{/if}

		<!-- Timeline -->
		{#if view === 'timeline'}
			<div class="flex-1 overflow-x-auto p-3 sm:p-4">
				<div class="flex gap-2 min-w-[720px]">
					<div class="w-12 shrink-0 relative" style="height:{(TL_END - TL_START) / 60 * HOUR_PX}px">
						{#each HOURS as label, i}
							<div class="absolute text-[10px] text-muted-foreground -translate-y-1/2 right-1" style="top:{i * HOUR_PX}px">{label}</div>
						{/each}
					</div>
					{#each data.days as day}
						{@const entries = data.byDay[day] ?? []}
						{@const laid    = layoutDayEntries(entries)}
						<div class="flex-1 min-w-[88px] relative border rounded-lg bg-card/50" style="height:{(TL_END - TL_START) / 60 * HOUR_PX}px">
							<div class="sticky top-0 z-10 text-center py-1 text-[11px] font-bold border-b bg-card/90 {day === TODAY_KEY ? 'text-primary' : DAY_COLORS[day]} sm:text-muted-foreground">
								{DAY_LABELS[day].short}
							</div>
							{#each HOURS as _, hourIdx}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									class="absolute left-0 right-0 border-t border-border/40 {data.isLecturer && dragOverDay === day && dragOverHourIdx === hourIdx ? 'bg-primary/10' : ''}"
									style="top:{hourIdx * HOUR_PX}px;height:{HOUR_PX}px"
									ondragover={data.isLecturer ? (e) => onDragOverSlot(e, day, hourIdx) : undefined}
									ondrop={data.isLecturer ? (e) => onDrop(e, day, hourIdx) : undefined}
								></div>
							{/each}
							{#each laid as { entry, col, cols }}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									class="tl-entry absolute rounded-md border border-primary/30 bg-primary/10 px-1.5 py-1 overflow-hidden {data.isLecturer ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}"
									style="top:{entryTopPx(entry)}px;height:{entryHeightPx(entry)}px;left:{(col / cols) * 100}%;width:{(1 / cols) * 100}%;"
									draggable={data.isLecturer}
									ondragstart={data.isLecturer ? (e) => onDragStart(e, entry) : undefined}
									onclick={() => { if (data.isLecturer && !justDragged) openEdit(entry); }}
									role={data.isLecturer ? 'button' : undefined}
									tabindex={data.isLecturer ? 0 : undefined}
								>
									<p class="text-[10px] font-bold text-primary truncate leading-tight">{entry.course.code}</p>
									<p class="text-[9px] text-muted-foreground truncate">{formatMinutes(entry.startMinutes)}</p>
									{#if entryHeightPx(entry) >= 46 && entry.venue}
										<p class="text-[9px] text-muted-foreground truncate flex items-center gap-0.5"><MapPin class="size-2.5" />{entry.venue}</p>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
				</div>
			</div>
		{:else if view === 'grid'}
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-3 sm:p-4">
				{#each data.days as day}
					<div class="rounded-xl border bg-card p-3 space-y-2">
						<p class="text-xs font-bold {day === TODAY_KEY ? 'text-primary' : DAY_COLORS[day]}">{DAY_LABELS[day].full}</p>
						{#each data.byDay[day] ?? [] as entry}
							{#if data.isLecturer}
								<button type="button" class="w-full text-left rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-2 space-y-0.5 hover:bg-primary/10 transition-colors" onclick={() => openEdit(entry)}>
									<p class="text-xs font-semibold">{entry.course.code}</p>
									<p class="text-[10px] text-muted-foreground">{formatMinutes(entry.startMinutes)}–{formatMinutes(entry.endMinutes)}</p>
									{#if entry.venue}<p class="text-[10px] text-muted-foreground">{entry.venue}</p>{/if}
								</button>
							{:else}
								<div class="rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-2 space-y-0.5">
									<p class="text-xs font-semibold">{entry.course.code}</p>
									<p class="text-[10px] text-muted-foreground">{formatMinutes(entry.startMinutes)}–{formatMinutes(entry.endMinutes)}</p>
									{#if entry.venue}<p class="text-[10px] text-muted-foreground">{entry.venue}</p>{/if}
								</div>
							{/if}
						{:else}
							<p class="text-[11px] text-muted-foreground py-2">No classes</p>
						{/each}
					</div>
				{/each}
			</div>
		{:else}
			<div class="p-3 sm:p-4 space-y-4 max-w-2xl">
				{#each data.days as day}
					{#if (data.byDay[day] ?? []).length}
						<section class="space-y-2">
							<h2 class="text-sm font-semibold {DAY_COLORS[day]}">{DAY_LABELS[day].full}</h2>
							<ul class="space-y-2">
								{#each data.byDay[day] as entry}
									<li class="rounded-lg border bg-card px-4 py-3 flex justify-between gap-3">
										<div>
											<p class="text-sm font-medium">{entry.course.code} — {entry.course.title}</p>
											<p class="text-xs text-muted-foreground flex flex-wrap gap-x-3 mt-1">
												<span class="inline-flex items-center gap-1"><Clock class="size-3" />{formatMinutes(entry.startMinutes)}–{formatMinutes(entry.endMinutes)}</span>
												{#if entry.venue}<span class="inline-flex items-center gap-1"><MapPin class="size-3" />{entry.venue}</span>{/if}
												{#if entry.lecturerName}<span class="inline-flex items-center gap-1"><User class="size-3" />{entry.lecturerName}</span>{/if}
											</p>
										</div>
										{#if data.isLecturer}
											<div class="flex gap-1 shrink-0">
												<button type="button" class="p-1.5 rounded-md hover:bg-muted" onclick={() => openEdit(entry)}><Pencil class="size-3.5" /></button>
												<button type="button" class="p-1.5 rounded-md hover:bg-muted text-destructive" onclick={() => (deleteTarget = entry)}><Trash2 class="size-3.5" /></button>
											</div>
										{/if}
									</li>
								{/each}
							</ul>
						</section>
					{/if}
				{/each}
				{#if !hasAnyEntry}
					<p class="text-sm text-muted-foreground text-center py-8">No lecture slots. Sync from Sabify to load your timetable.</p>
				{/if}
			</div>
		{/if}
	{/if}
</div>

<!-- Add modal — lecturer only -->
{#if showAdd && data.isLecturer}
	<div class="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onclick={() => (showAdd = false)} role="presentation">
		<div class="bg-card border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl" onclick={(e) => e.stopPropagation()} role="dialog">
			<div class="flex items-center justify-between p-4 border-b">
				<h3 class="font-bold flex items-center gap-2"><Plus class="size-4" /> Add class</h3>
				<button type="button" onclick={() => (showAdd = false)}><X class="size-4" /></button>
			</div>
			<form method="POST" action="?/addPersonal" use:enhance={({ formData }) => {
				formData.set('startMinutes', String(timeStrToMinutes(newEntry.startTime)));
				formData.set('endMinutes',   String(timeStrToMinutes(newEntry.endTime)));
				formData.set('day', newEntry.day);
				saving = true; formError = '';
				return async ({ result, update }) => {
					saving = false;
					if (result.type === 'success')  { showAdd = false; await update(); }
					else if (result.type === 'failure') formError = (result.data as any)?.message ?? 'Failed.';
					else await update();
				};
			}}>
				<div class="p-4 space-y-3">
					{#if formError}
						<div class="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg flex gap-2"><AlertTriangle class="size-3.5" />{formError}</div>
					{/if}
					<p class="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 rounded-lg px-3 py-2 flex gap-1.5 items-start">
						<LockKeyhole class="size-3.5 shrink-0 mt-0.5" />
						Adding a slot locks this course from Sabify sync. Fix on Sabify first if possible.
					</p>
					<div class="grid grid-cols-2 gap-2">
						<div><label class="text-xs font-semibold text-muted-foreground" for="add-day">Day</label>
							<select id="add-day" class={inputClass} bind:value={newEntry.day}>{#each data.days as d}<option value={d}>{DAY_LABELS[d].full}</option>{/each}</select></div>
						<div><label class="text-xs font-semibold text-muted-foreground" for="add-course">Course</label>
							<select id="add-course" class={inputClass} name="courseId" bind:value={newEntry.courseId}>{#each data.registeredCourses as c}<option value={c.id}>{c.code}</option>{/each}</select></div>
					</div>
					<div class="grid grid-cols-2 gap-2">
						<div><label class="text-xs font-semibold text-muted-foreground" for="add-start">Start</label>
							<input id="add-start" type="time" class={inputClass} bind:value={newEntry.startTime} /></div>
						<div><label class="text-xs font-semibold text-muted-foreground" for="add-end">End</label>
							<input id="add-end" type="time" class={inputClass} bind:value={newEntry.endTime} /></div>
					</div>
					<div class="grid grid-cols-2 gap-2">
						<div><label class="text-xs font-semibold text-muted-foreground" for="add-venue">Venue</label>
							<input id="add-venue" class={inputClass} name="venue" bind:value={newEntry.venue} placeholder="LT1" /></div>
						<div><label class="text-xs font-semibold text-muted-foreground" for="add-lec">Lecturer</label>
							<input id="add-lec" class={inputClass} name="lecturerName" bind:value={newEntry.lecturerName} list="lecturer-names" /></div>
					</div>
				</div>
				<div class="flex justify-end gap-2 p-4 border-t">
					<button type="button" class="h-9 px-3 rounded-md border text-sm" onclick={() => (showAdd = false)}>Cancel</button>
					<button type="submit" disabled={saving} class="h-9 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50">{saving ? 'Adding…' : 'Add class'}</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Edit modal — lecturer only -->
{#if editEntry && data.isLecturer}
	<div class="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onclick={() => (editEntry = null)} role="presentation">
		<div class="bg-card border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl" onclick={(e) => e.stopPropagation()} role="dialog">
			<div class="flex items-center justify-between p-4 border-b">
				<h3 class="font-bold flex items-center gap-2"><Pencil class="size-4" /> Edit class</h3>
				<button type="button" onclick={() => (editEntry = null)}><X class="size-4" /></button>
			</div>
			<form method="POST" action="?/updatePersonal" use:enhance={({ formData }) => {
				formData.set('startMinutes', String(timeStrToMinutes(editEntry.startTime)));
				formData.set('endMinutes',   String(timeStrToMinutes(editEntry.endTime)));
				formData.set('day', editEntry.day);
				saving = true; formError = '';
				return async ({ result, update }) => {
					saving = false;
					if (result.type === 'success')  { editEntry = null; await update(); }
					else if (result.type === 'failure') formError = (result.data as any)?.message ?? 'Failed.';
					else await update();
				};
			}}>
				<input type="hidden" name="id"       value={editEntry.id} />
				<input type="hidden" name="courseId" value={editEntry.courseId} />
				<div class="p-4 space-y-3">
					{#if formError}
						<div class="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{formError}</div>
					{/if}
					<p class="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 rounded-lg px-3 py-2 flex gap-1.5 items-start">
						<LockKeyhole class="size-3.5 shrink-0 mt-0.5" />
						Editing locks this course from Sabify sync. Fix on Sabify first if possible.
					</p>
					<div class="grid grid-cols-2 gap-2">
						<div><label class="text-xs font-semibold text-muted-foreground" for="edit-day">Day</label>
							<select id="edit-day" class={inputClass} bind:value={editEntry.day}>{#each data.days as d}<option value={d}>{DAY_LABELS[d].full}</option>{/each}</select></div>
						<div><label class="text-xs font-semibold text-muted-foreground" for="edit-course">Course</label>
							<select id="edit-course" class={inputClass} name="courseId" bind:value={editEntry.courseId}>{#each data.registeredCourses as c}<option value={c.id}>{c.code}</option>{/each}</select></div>
					</div>
					<div class="grid grid-cols-2 gap-2">
						<div><label class="text-xs font-semibold text-muted-foreground" for="edit-start">Start</label>
							<input id="edit-start" type="time" class={inputClass} bind:value={editEntry.startTime} /></div>
						<div><label class="text-xs font-semibold text-muted-foreground" for="edit-end">End</label>
							<input id="edit-end" type="time" class={inputClass} bind:value={editEntry.endTime} /></div>
					</div>
					<div class="grid grid-cols-2 gap-2">
						<div><label class="text-xs font-semibold text-muted-foreground" for="edit-venue">Venue</label>
							<input id="edit-venue" class={inputClass} name="venue" bind:value={editEntry.venue} /></div>
						<div><label class="text-xs font-semibold text-muted-foreground" for="edit-lec">Lecturer</label>
							<input id="edit-lec" class={inputClass} name="lecturerName" bind:value={editEntry.lecturerName} list="lecturer-names" /></div>
					</div>
				</div>
				<div class="flex justify-between gap-2 p-4 border-t">
					<button type="button" class="h-9 px-3 rounded-md border text-sm text-destructive" onclick={() => { deleteTarget = editEntry; editEntry = null; }}>Delete</button>
					<div class="flex gap-2">
						<button type="button" class="h-9 px-3 rounded-md border text-sm" onclick={() => (editEntry = null)}>Cancel</button>
						<button type="submit" disabled={saving} class="h-9 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium inline-flex items-center gap-1">
							<Save class="size-3.5" />{saving ? 'Saving…' : 'Save'}
						</button>
					</div>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Delete confirm — lecturer only -->
{#if deleteTarget && data.isLecturer}
	<div class="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4" onclick={() => (deleteTarget = null)} role="presentation">
		<div class="bg-card border rounded-2xl w-full sm:max-w-sm shadow-2xl" onclick={(e) => e.stopPropagation()} role="dialog">
			<div class="p-4 border-b font-bold">Remove class?</div>
			<p class="p-4 text-sm text-muted-foreground">
				Remove <strong class="text-foreground">{deleteTarget.course?.code ?? ''}</strong> on {DAY_LABELS[deleteTarget.day]?.full}?
			</p>
			<form method="POST" action="?/deletePersonal" use:enhance={() => async ({ result, update }) => { if (result.type === 'success') deleteTarget = null; await update(); }}>
				<input type="hidden" name="id" value={deleteTarget.id} />
				<div class="flex justify-end gap-2 p-4 border-t">
					<button type="button" class="h-9 px-3 rounded-md border text-sm" onclick={() => (deleteTarget = null)}>Cancel</button>
					<button type="submit" class="h-9 px-3 rounded-md bg-destructive text-destructive-foreground text-sm">Remove</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<datalist id="lecturer-names">
	{#each data.lecturerNames ?? [] as name}<option value={name}></option>{/each}
</datalist>

<style>
	@keyframes tl-card-in {
		from { opacity: 0; transform: translateY(4px) scale(0.97); }
		to   { opacity: 1; transform: translateY(0) scale(1); }
	}
	.tl-entry { animation: tl-card-in 0.28s ease-out both; }
	@media (prefers-reduced-motion: reduce) { .tl-entry { animation: none; } }
</style>