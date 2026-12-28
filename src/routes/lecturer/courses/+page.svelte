<!-- src/routes/lecturer/courses/+page.svelte -->
<script lang="ts">
    import { enhance } from '$app/forms';
    import type { ActionData, PageData } from './$types';
    import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '$lib/components/ui/card';
    import { Button } from '$lib/components/ui/button';
    import { Input } from '$lib/components/ui/input';
    import { Label } from '$lib/components/ui/label';
    import { Badge } from '$lib/components/ui/badge';
    import { BookPlus, Layers, Trash2, GraduationCap, Building2 } from '@lucide/svelte';

    let { data, form }: { data: PageData; form: ActionData } = $props();
    let { courses } = data;

    let creating = $state(false);
    let removingCourseId = $state<string | null>(null);

    let formEl: HTMLFormElement | undefined = $state();
</script>

<div class="space-y-6 p-6 max-w-7xl mx-auto">
    <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
            <BookPlus class="size-6 text-indigo-600" />
            <span>My Courses</span>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">Create courses for your department — students will be able to register for them.</p>
    </div>

    {#if form?.message}
        <div class="p-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 {form.success ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900'}">
            <span>{form.message}</span>
        </div>
    {/if}

    <!-- Create course form -->
    <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
        <CardHeader class="space-y-1">
            <CardTitle class="text-base font-bold tracking-tight">Create a new course</CardTitle>
            <CardDescription class="text-xs">This course becomes visible to students at your institution for registration.</CardDescription>
        </CardHeader>
        <CardContent>
            <form
                bind:this={formEl}
                method="POST"
                action="?/create"
                use:enhance={() => {
                    creating = true;
                    return async ({ update, result }) => {
                        creating = false;
                        if (result.type === 'success') {
                            formEl?.reset();
                        }
                        await update();
                    };
                }}
                class="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
                <div class="space-y-1.5">
                    <Label for="courseCode" class="text-xs font-medium">Course Code</Label>
                    <Input
                        id="courseCode"
                        name="courseCode"
                        placeholder="e.g. PHY201"
                        required
                        class="h-10 rounded-xl text-sm"
                    />
                </div>

                <div class="space-y-1.5">
                    <Label for="courseTitle" class="text-xs font-medium">Course Title</Label>
                    <Input
                        id="courseTitle"
                        name="courseTitle"
                        placeholder="e.g. Classical Mechanics"
                        required
                        class="h-10 rounded-xl text-sm"
                    />
                </div>

                <div class="space-y-1.5">
                    <Label for="department" class="text-xs font-medium">Department</Label>
                    <Input
                        id="department"
                        name="department"
                        placeholder="e.g. Physics"
                        required
                        class="h-10 rounded-xl text-sm"
                    />
                </div>

                <div class="space-y-1.5">
                    <Label for="level" class="text-xs font-medium">Level</Label>
                    <Input
                        id="level"
                        name="level"
                        placeholder="e.g. 200"
                        required
                        class="h-10 rounded-xl text-sm"
                    />
                </div>

                <div class="sm:col-span-2">
                    <Button
                        type="submit"
                        disabled={creating}
                        class="w-full sm:w-auto h-10 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-sm"
                    >
                        {creating ? 'Creating…' : 'Create Course'}
                    </Button>
                </div>
            </form>
        </CardContent>
    </Card>

    <!-- Existing courses -->
    {#if courses.length === 0}
        <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
            <CardContent class="flex flex-col items-center justify-center py-16 text-center px-4">
                <div class="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400 mb-3">
                    <Layers class="size-6" />
                </div>
                <p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">You haven't created any courses yet</p>
                <p class="text-xs text-neutral-500 mt-1 max-w-sm">Use the form above to add your first course.</p>
            </CardContent>
        </Card>
    {:else}
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {#each courses as c (c.id)}
                <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs flex flex-col justify-between hover:border-neutral-300 dark:hover:border-neutral-700 transition-all">
                    <div>
                        <CardHeader class="space-y-2">
                            <Badge variant="outline" class="w-fit font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400">
                                {c.courseCode}
                            </Badge>
                            <CardTitle class="text-lg font-bold tracking-tight text-neutral-900 dark:text-white">{c.courseTitle}</CardTitle>
                        </CardHeader>
                        <CardContent class="space-y-2 pt-0">
                            <div class="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                                <Building2 class="size-4 shrink-0 text-neutral-400" />
                                <span class="font-medium">{c.department}</span>
                            </div>
                            <div class="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                                <GraduationCap class="size-4 shrink-0 text-neutral-400" />
                                <span class="font-medium">{c.level} Level</span>
                            </div>
                        </CardContent>
                    </div>
                    <CardFooter class="pt-4 border-t border-neutral-100 dark:border-neutral-800/60">
                        <form
                            method="POST"
                            action="?/remove"
                            use:enhance={() => {
                                removingCourseId = c.id;
                                return async ({ update }) => {
                                    removingCourseId = null;
                                    await update();
                                };
                            }}
                            class="w-full"
                        >
                            <input type="hidden" name="courseId" value={c.id} />
                            <Button
                                type="submit"
                                variant="outline"
                                disabled={removingCourseId === c.id}
                                class="w-full h-9 text-xs rounded-xl border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-medium"
                            >
                                <Trash2 class="size-3.5 mr-1.5" />
                                {removingCourseId === c.id ? 'Removing…' : 'Remove Course'}
                            </Button>
                        </form>
                    </CardFooter>
                </Card>
            {/each}
        </div>
    {/if}
</div>
