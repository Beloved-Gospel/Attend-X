<!-- src/routes/(app)/scan/+page.svelte -->

<script lang="ts">
    import { enhance } from '$app/forms';
    import type { ActionData } from './$types';
    import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
    import { Button } from '$lib/components/ui/button';
    import { Input } from '$lib/components/ui/input';
    import { QrCode, CheckCircle2, ShieldCheck, ScanFace } from '@lucide/svelte';

    let { form }: { form: ActionData } = $props();

    let codeValue = $state('');
    let loading = $state(false);

    $effect(() => {
        if (codeValue) {
            codeValue = codeValue.toUpperCase();
        }
    });
</script>


<svelte:head>
	<title>Scan & Check-In — AttendX</title>
</svelte:head>

<div class="space-y-6 p-6 max-w-xl mx-auto">
    <!-- Header Section -->
    <div class="flex flex-col gap-1 text-center">
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center justify-center gap-2">
            <QrCode class="size-6 text-indigo-600" />
            <span>Scan & Check-In</span>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">Enter your instructor's active class session code to log your attendance.</p>
    </div>

    <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
        <CardHeader class="space-y-1 text-center">
            <div class="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 mb-2">
                <ShieldCheck class="size-6" />
            </div>
            <CardTitle class="text-lg font-bold tracking-tight">Active Session Code</CardTitle>
            <CardDescription class="text-xs">Type the secure session code provided by your lecturer during class.</CardDescription>
        </CardHeader>
        <CardContent class="space-y-6">
            {#if form?.message}
                <div class="p-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 {form.success ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900'}">
                    {#if form.success}
                        <CheckCircle2 class="size-4 shrink-0" />
                    {/if}
                    <span>{form.message}</span>
                </div>
            {/if}

            <form
                method="POST"
                action="?/checkin"
                use:enhance={() => {
                    loading = true;
                    return async ({ update }) => {
                        loading = false;
                        await update();
                    };
                }}
                class="space-y-4"
            >
                <div class="space-y-2">
                    <Input
                        type="text"
                        name="code"
                        bind:value={codeValue}
                        placeholder="e.g. A9B2X7"
                        maxlength={8}
                        class="h-12 text-center text-lg font-mono font-bold tracking-widest uppercase rounded-xl border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50"
                        required
                    />
                </div>

                <div class="flex items-center gap-2 px-1 text-xs text-neutral-500 dark:text-neutral-400">
                    <ScanFace class="size-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span>You'll be asked to verify with Face ID next.</span>
                </div>

                <Button
                    type="submit"
                    disabled={loading || !codeValue}
                    class="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-md"
                >
                    {loading ? 'Verifying code…' : 'Confirm Check-In'}
                </Button>
            </form>
        </CardContent>
    </Card>
</div>