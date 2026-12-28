<!-- src/routes/lecturer/students/+page.svelte -->
<script lang="ts">
    import { enhance } from '$app/forms';
    import type { ActionData, PageData } from './$types';
    import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '$lib/components/ui/card';
    import { Button } from '$lib/components/ui/button';
    import { Badge } from '$lib/components/ui/badge';
    import { Users, Layers, Trash2, Mail } from '@lucide/svelte';

    let { data, form }: { data: PageData; form: ActionData } = $props();
    let { courses } = data;

    let removingId = $state<string | null>(null);
</script>

<div class="space-y-6 p-6 max-w-6xl mx-auto">
    <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
            <Users class="size-6 text-indigo-600" />
            <span>Students</span>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">Students enrolled in the courses you manage.</p>
    </div>

    {#if form?.message}
        <div class="p-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 {form.success ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900'}">
            <span>{form.message}</span>
        </div>
    {/if}

    {#if courses.length === 0}
        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardContent class="flex flex-col items-center justify-center py-16 text-center px-4">
                <div class="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400 mb-3">
                    <Layers class="size-6" />
                </div>
                <p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">No courses yet</p>
                <p class="text-xs text-neutral-500 mt-1 max-w-sm">Create a course first — students will appear here once they register.</p>
            </CardContent>
        </Card>
    {:else}
        <div class="space-y-6">
            {#each courses as c (c.id)}
                <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
                    <CardHeader class="flex flex-row items-center justify-between space-y-0">
                        <div>
                            <CardTitle class="text-base font-bold tracking-tight flex items-center gap-2">
                                <Badge variant="outline" class="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400">
                                    {c.courseCode}
                                </Badge>
                                <span>{c.courseTitle}</span>
                            </CardTitle>
                            <CardDescription class="text-xs mt-1">{c.students.length} student{c.students.length === 1 ? '' : 's'} enrolled</CardDescription>
                        </div>
                    </CardHeader>
                    <CardContent class="pt-0">
                        {#if c.students.length === 0}
                            <p class="text-xs text-neutral-500 py-4 text-center">No students enrolled yet.</p>
                        {:else}
                            <div class="divide-y divide-neutral-100 dark:divide-neutral-800/60">
                                {#each c.students as s (s.enrollmentId)}
                                    <div class="flex items-center justify-between py-3 gap-3">
                                        <div class="min-w-0">
                                            <p class="text-sm font-medium text-neutral-900 dark:text-white truncate">
                                                {s.name ?? `${s.surname ?? ''} ${s.firstname ?? ''}`.trim() ?? 'Unnamed student'}
                                            </p>
                                            <div class="flex items-center gap-3 mt-0.5">
                                                {#if s.matricNumber}
                                                    <span class="text-[11px] font-mono text-neutral-500">{s.matricNumber}</span>
                                                {/if}
                                                <span class="flex items-center gap-1 text-[11px] text-neutral-500 truncate">
                                                    <Mail class="size-3 shrink-0" />
                                                    {s.email}
                                                </span>
                                            </div>
                                        </div>
                                        <form
                                            method="POST"
                                            action="?/unenroll"
                                            use:enhance={() => {
                                                removingId = s.enrollmentId;
                                                return async ({ update }) => {
                                                    removingId = null;
                                                    await update();
                                                };
                                            }}
                                        >
                                            <input type="hidden" name="enrollmentId" value={s.enrollmentId} />
                                            <input type="hidden" name="courseId" value={c.id} />
                                            <Button
                                                type="submit"
                                                variant="ghost"
                                                size="icon"
                                                disabled={removingId === s.enrollmentId}
                                                class="size-8 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0"
                                                title="Remove from course"
                                            >
                                                <Trash2 class="size-4" />
                                            </Button>
                                        </form>
                                    </div>
                                {/each}
                            </div>
                        {/if}
                    </CardContent>
                </Card>
            {/each}
        </div>
    {/if}
</div>
