<!-- src/routes/lecturer/attendance/+page.svelte -->
<script lang="ts">
    import { enhance } from '$app/forms';
    import type { ActionData, PageData } from './$types';
    import { Card, CardContent } from '$lib/components/ui/card';
    import { Button } from '$lib/components/ui/button';
    import { Badge } from '$lib/components/ui/badge';
    import { ClipboardList, Layers, Users, MapPin } from '@lucide/svelte';

    let { data, form }: { data: PageData; form: ActionData } = $props();
    let sessions = $derived(data.sessions);

    let closingId = $state<string | null>(null);

    function formatDate(d: Date | string) {
        return new Date(d).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
</script>

<div class="space-y-6 p-6 max-w-6xl mx-auto">
    <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
            <ClipboardList class="size-6 text-indigo-600" />
            <span>Attendance Sessions</span>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">Sessions you've opened, and who's checked in to each one.</p>
    </div>

    {#if form?.message}
        <div class="p-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 {form.success ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900'}">
            <span>{form.message}</span>
        </div>
    {/if}

    {#if sessions.length === 0}
        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardContent class="flex flex-col items-center justify-center py-16 text-center px-4">
                <div class="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400 mb-3">
                    <Layers class="size-6" />
                </div>
                <p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">No attendance sessions yet</p>
                <p class="text-xs text-neutral-500 mt-1 max-w-sm">Open a session to start collecting check-ins for a class.</p>
            </CardContent>
        </Card>
    {:else}
        <div class="space-y-3">
            {#each sessions as s (s.id)}
                <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs hover:border-neutral-300 dark:hover:border-neutral-700 transition-all">
                    <CardContent class="p-4 flex items-center justify-between gap-4 flex-wrap">
                        <a href="/lecturer/attendance/{s.id}" class="flex items-center gap-4 min-w-0 flex-1">
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <Badge variant="outline" class="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400">
                                        {s.courseCode}
                                    </Badge>
                                    <Badge class={s.isOpen ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
                                        {s.isOpen ? 'Open' : 'Closed'}
                                    </Badge>
                                    <span class="font-mono text-xs text-neutral-500">{s.code}</span>
                                </div>
                                <p class="text-sm font-medium text-neutral-900 dark:text-white mt-1 truncate">{s.courseTitle ?? s.courseCode}</p>
                                <div class="flex items-center gap-4 mt-1 text-[11px] text-neutral-500">
                                    <span class="flex items-center gap-1">
                                        <Users class="size-3" />
                                        {s.checkedInCount} checked in
                                    </span>
                                    <span class="flex items-center gap-1">
                                        <MapPin class="size-3" />
                                        {s.radiusMeters}m radius
                                    </span>
                                    <span>{formatDate(s.opensAt)}</span>
                                </div>
                            </div>
                        </a>

                        {#if s.isOpen}
                            <form
                                method="POST"
                                action="?/close"
                                use:enhance={() => {
                                    closingId = s.id;
                                    return async ({ update }) => {
                                        closingId = null;
                                        await update();
                                    };
                                }}
                            >
                                <input type="hidden" name="sessionId" value={s.id} />
                                <Button
                                    type="submit"
                                    variant="outline"
                                    disabled={closingId === s.id}
                                    class="h-8 text-xs rounded-lg border-neutral-200 dark:border-neutral-800"
                                >
                                    {closingId === s.id ? 'Closing…' : 'Close session'}
                                </Button>
                            </form>
                        {/if}
                    </CardContent>
                </Card>
            {/each}
        </div>
    {/if}
</div>