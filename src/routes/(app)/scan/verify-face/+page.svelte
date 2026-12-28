<!-- src/routes/(app)/scan/verify-face/+page.svelte -->
<script lang="ts">
    import type { PageData } from './$types';
    import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
    import { Button } from '$lib/components/ui/button';
    import { ScanFace, CheckCircle2, AlertCircle, Loader2 } from '@lucide/svelte';

    let { data }: { data: PageData } = $props();

    let starting = $state(false);
    let startError = $state<string | null>(null);
    let enrolUrl = $state<string | null>(null);
    let needsSignIn = $state(false);

    const FACE_MESSAGES: Record<string, string> = {
        match: 'Attendance confirmed!',
        no_match: "We couldn't match your face. Please try again, facing the camera directly.",
        liveness_failed: 'Liveness check failed. Please try again and follow the on-screen prompts.',
        not_enrolled: 'Face verification is not set up on your Sabify account yet.',
        rate_limited: 'Too many tries. Wait a moment and try again.',
        error: 'Something went wrong. Please try again.',
        expired: 'That verification expired. Please start again.',
        needs_sign_in: 'Your Sabify sign-in needs refreshing. Sign in with Sabify again.',
        pending: "Verification wasn't finished on Sabify. Please try again.",
        out_of_range: 'You appear to be outside the class location, so check-in was not recorded.',
        location_required: 'Location is required to check in. Please enable it and try again.'
    };

    const face = $derived(data.face);
    const success = $derived(face === 'match');
    const resultMessage = $derived(face ? (FACE_MESSAGES[face] ?? FACE_MESSAGES.error) : null);
    const showSignIn = $derived(needsSignIn || face === 'needs_sign_in');

    function getLocation(): Promise<{ latitude: number; longitude: number }> {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocation is not supported on this device.'));
                return;
            }
            navigator.geolocation.getCurrentPosition(
                (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
                (err) => reject(err),
                { enableHighAccuracy: true, timeout: 10000 }
            );
        });
    }

    async function startVerification() {
        starting = true;
        startError = null;
        enrolUrl = null;
        needsSignIn = false;

        try {
            let coords;
            try {
                coords = await getLocation();
            } catch {
                startError = 'Location access is required to check in. Please enable it and try again.';
                return;
            }

            const res = await fetch('/api/face/sabify/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(coords)
            });

            const out = await res.json().catch(() => null);

            if (res.ok && out?.ok && out.verifyUrl) {
                // Hand over to Sabify; it sends the student back to /api/face/return.
                window.location.href = out.verifyUrl;
                return;
            }

            startError = out?.message ?? 'Could not start face verification. Please try again.';
            enrolUrl = out?.enrolUrl ?? null;
            needsSignIn = out?.reason === 'needs_sign_in';
        } catch (err) {
            console.error('Face start error:', err);
            startError = 'Could not start face verification. Please try again.';
        } finally {
            starting = false;
        }
    }
</script>

<svelte:head>
    <title>Face ID Verification — AttendX</title>
</svelte:head>

<div class="space-y-6 p-6 max-w-xl mx-auto">
    <div class="flex flex-col gap-1 text-center">
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center justify-center gap-2">
            <ScanFace class="size-6 text-indigo-600" />
            <span>Face ID Verification</span>
        </h1>
        <p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">Confirm it's really you to complete your check-in.</p>
    </div>

    <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
        <CardHeader class="space-y-1 text-center">
            <div class="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 mb-2">
                <ScanFace class="size-6" />
            </div>
            <CardTitle class="text-lg font-bold tracking-tight">Verify Your Identity</CardTitle>
            <CardDescription class="text-xs">You'll be taken to Sabify for a quick face check, then brought back here.</CardDescription>
        </CardHeader>
        <CardContent class="space-y-6">
            {#if resultMessage}
                <div class="p-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 {success ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900'}">
                    {#if success}
                        <CheckCircle2 class="size-4 shrink-0" />
                    {:else}
                        <AlertCircle class="size-4 shrink-0" />
                    {/if}
                    <span>{resultMessage}</span>
                </div>
            {/if}

            {#if startError}
                <div class="p-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
                    <AlertCircle class="size-4 shrink-0" />
                    <span>{startError}</span>
                </div>
            {/if}

            {#if enrolUrl}
                <a
                    href={enrolUrl}
                    class="block text-center text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                    Set up Face ID on Sabify
                </a>
            {/if}

            {#if success}
                <Button
                    href="/dashboard"
                    class="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-md"
                >
                    Back to dashboard
                </Button>
            {:else if showSignIn}
                <Button
                    href="/api/auth/callback"
                    data-sveltekit-reload
                    class="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-md"
                >
                    Sign in with Sabify
                </Button>
            {:else if data.hasSession}
                <Button
                    type="button"
                    onclick={startVerification}
                    disabled={starting}
                    class="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-md"
                >
                    {#if starting}
                        <Loader2 class="size-4 mr-2 animate-spin" />
                        Opening Sabify…
                    {:else if face}
                        Try again
                    {:else}
                        Verify with Sabify
                    {/if}
                </Button>
            {:else}
                <Button
                    href="/scan"
                    class="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-md"
                >
                    Start a new check-in
                </Button>
            {/if}
        </CardContent>
    </Card>
</div>