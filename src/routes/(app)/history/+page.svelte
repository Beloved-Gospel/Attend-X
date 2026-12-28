<!-- src/routes/(app)/history/+page.svelte -->
<script lang="ts">
    import type { PageData } from './$types';
    import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
    import { Badge } from '$lib/components/ui/badge';
    import { Calendar, CheckCircle2, XCircle, Clock, History, BookOpen } from '@lucide/svelte';

    let { data }: { data: PageData } = $props();

    const { records, stats } = data;

    function getStatusBadge(status: string) {
        switch (status) {
            case 'PRESENT':
                return { variant: 'default' as const, class: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900', label: 'Present', icon: CheckCircle2 };
            case 'LATE':
                return { variant: 'secondary' as const, class: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border-amber-200 dark:border-amber-900', label: 'Late', icon: Clock };
            default:
                return { variant: 'destructive' as const, class: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border-rose-200 dark:border-rose-900', label: 'Absent', icon: XCircle };
        }
    }
</script>


<svelte:head>
	<title>Attendance History — AttendX</title>
</svelte:head>

<div class="space-y-6 p-6 max-w-7xl mx-auto">
    <!-- Header Section -->
    <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
            <History class="size-6 text-indigo-600" />
            <span>Attendance History</span>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">Review your past class check-ins and overall attendance performance.</p>
    </div>

    <!-- Summary Metrics Grid -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardHeader class="flex flex-row items-center justify-between pb-2">
                <CardTitle class="text-xs font-semibold uppercase tracking-wider text-neutral-500">Attendance Rate</CardTitle>
                <div class="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600">
                    <CheckCircle2 class="size-4" />
                </div>
            </CardHeader>
            <CardContent>
                <div class="text-2xl font-bold text-neutral-900 dark:text-white">{stats.attendanceRate}%</div>
                <p class="text-[11px] text-neutral-500 mt-1">Based on {stats.totalClasses} total tracked sessions</p>
            </CardContent>
        </Card>

        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardHeader class="flex flex-row items-center justify-between pb-2">
                <CardTitle class="text-xs font-semibold uppercase tracking-wider text-neutral-500">Classes Attended</CardTitle>
                <div class="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
                    <BookOpen class="size-4" />
                </div>
            </CardHeader>
            <CardContent>
                <div class="text-2xl font-bold text-neutral-900 dark:text-white">{stats.presentCount}</div>
                <p class="text-[11px] text-neutral-500 mt-1">Present or marked late</p>
            </CardContent>
        </Card>

        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardHeader class="flex flex-row items-center justify-between pb-2">
                <CardTitle class="text-xs font-semibold uppercase tracking-wider text-neutral-500">Total Sessions</CardTitle>
                <div class="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400">
                    <Calendar class="size-4" />
                </div>
            </CardHeader>
            <CardContent>
                <div class="text-2xl font-bold text-neutral-900 dark:text-white">{stats.totalClasses}</div>
                <p class="text-[11px] text-neutral-500 mt-1">Recorded class sessions</p>
            </CardContent>
        </Card>
    </div>

    <!-- History Table Card -->
    <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs overflow-hidden">
        <CardHeader>
            <CardTitle class="text-lg font-bold tracking-tight">Session Records</CardTitle>
            <CardDescription class="text-xs">Chronological list of all your attendance logs across enrolled courses.</CardDescription>
        </CardHeader>
        <CardContent class="p-0">
            {#if records.length === 0}
                <div class="flex flex-col items-center justify-center py-16 text-center px-4">
                    <div class="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400 mb-3">
                        <History class="size-6" />
                    </div>
                    <p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">No attendance records found</p>
                    <p class="text-xs text-neutral-500 mt-1 max-w-sm">When your instructors take attendance for your classes, your logs will appear here.</p>
                </div>
            {:else}
                <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                            <tr class="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 text-neutral-500 font-semibold uppercase text-[11px] tracking-wider">
                                <th class="py-3 px-4">Course</th>
                                <th class="py-3 px-4">Date & Time</th>
                                <th class="py-3 px-4">Status</th>
                                <th class="py-3 px-4">Notes</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-neutral-200 dark:divide-neutral-800">
                            {#each records as record}
                                {@const badge = getStatusBadge(record.status)}
                                {@const StatusIcon = badge.icon}
                                <tr class="hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30 transition-colors">
                                    <td class="py-3.5 px-4 font-medium text-neutral-900 dark:text-white">
                                        <div class="flex flex-col">
                                            <span>{record.courseName}</span>
                                            <span class="text-[11px] font-mono text-neutral-500">{record.courseCode}</span>
                                        </div>
                                    </td>
                                    <td class="py-3.5 px-4 text-neutral-600 dark:text-neutral-400">
                                        {record.date ? new Date(record.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'N/A'}
                                    </td>
                                    <td class="py-3.5 px-4">
                                        <Badge variant={badge.variant} class="gap-1 px-2.5 py-1 font-semibold rounded-lg border {badge.class}">
                                            <StatusIcon class="size-3.5" />
                                            <span>{badge.label}</span>
                                        </Badge>
                                    </td>
                                    <td class="py-3.5 px-4 text-neutral-500 italic text-xs">
                                        {record.notes ?? '—'}
                                    </td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {/if}
        </CardContent>
    </Card>
</div>