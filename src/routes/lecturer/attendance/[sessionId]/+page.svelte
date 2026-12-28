<!-- src/routes/lecturer/attendance/[sessionId]/+page.svelte -->
<script lang="ts">
    import { enhance } from '$app/forms';
    import type { ActionData, PageData } from './$types';
    import { Card, CardContent } from '$lib/components/ui/card';
    import { Badge } from '$lib/components/ui/badge';
    import { ArrowLeft, ShieldCheck, ShieldAlert, MapPin } from '@lucide/svelte';

    let { data, form }: { data: PageData; form: ActionData } = $props();
    let { session, records } = data;

    let savingId = $state<string | null>(null);

    function formatTime(d: Date | string) {
        return new Date(d).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function statusColor(status: string) {
        if (status === 'present') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400';
        if (status === 'late') return 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400';
        return 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400';
    }
</script>

<div class="space-y-6 p-6 max-w-6xl mx-auto">
    <div class="flex flex-col gap-1">
        <a href="/lecturer/attendance" class="flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 w-fit">
            <ArrowLeft class="size-3.5" />
            All sessions
        </a>
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2 mt-1">
            <span>{session.courseTitle ?? session.courseCode}</span>
            <Badge class={session.isOpen ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
                {session.isOpen ? 'Open' : 'Closed'}
            </Badge>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 flex items-center gap-3">
            <span class="font-mono">{session.code}</span>
            <span class="flex items-center gap-1"><MapPin class="size-3" /> {session.radiusMeters}m radius</span>
            <span>{records.length} checked in</span>
        </p>
    </div>

    {#if form?.message}
        <div class="p-3 rounded-xl text-xs font-medium flex items-center gap-2 {form.success ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900'}">
            <span>{form.message}</span>
        </div>
    {/if}

    {#if records.length === 0}
        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardContent class="flex flex-col items-center justify-center py-16 text-center px-4">
                <p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">No check-ins yet</p>
                <p class="text-xs text-neutral-500 mt-1">Students who check in with this session code will show up here.</p>
            </CardContent>
        </Card>
    {:else}
        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs overflow-hidden">
            <div class="divide-y divide-neutral-100 dark:divide-neutral-800/60">
                {#each records as r (r.id)}
                    <div class="flex items-center justify-between gap-3 p-4 flex-wrap">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-2">
                                <p class="text-sm font-medium text-neutral-900 dark:text-white truncate">
                                    {r.name ?? `${r.surname ?? ''} ${r.firstname ?? ''}`.trim() ?? 'Unnamed student'}
                                </p>
                                {#if r.faceVerified}
                                    <ShieldCheck class="size-3.5 text-emerald-500 shrink-0" />
                                {:else}
                                    <ShieldAlert class="size-3.5 text-amber-500 shrink-0" />
                                {/if}
                            </div>
                            <div class="flex items-center gap-3 mt-0.5 text-[11px] text-neutral-500">
                                {#if r.matricNumber}
                                    <span class="font-mono">{r.matricNumber}</span>
                                {/if}
                                <span>{formatTime(r.checkedInAt)}</span>
                                {#if r.distanceMeters !== null}
                                    <span>{Math.round(r.distanceMeters)}m away</span>
                                {/if}
                            </div>
                        </div>

                        <form
                            method="POST"
                            action="?/updateStatus"
                            use:enhance={() => {
                                savingId = r.id;
                                return async ({ update }) => {
                                    savingId = null;
                                    await update();
                                };
                            }}
                            class="flex items-center gap-2"
                        >
                            <input type="hidden" name="recordId" value={r.id} />
                            <select
                                name="status"
                                value={r.status}
                                disabled={savingId === r.id}
                                onchange={(e) => e.currentTarget.form?.requestSubmit()}
                                class="h-8 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-2 font-medium {statusColor(r.status)}"
                            >
                                <option value="present">Present</option>
                                <option value="late">Late</option>
                                <option value="absent">Absent</option>
                            </select>
                        </form>
                    </div>
                {/each}
            </div>
        </Card>
    {/if}
</div>