<!-- src/routes/(auth)/signout/+page.svelte  (or wherever this lives) -->
<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button';
	import { LogOut, ShieldCheck } from '@lucide/svelte';
	import { fade, fly, scale } from 'svelte/transition';
	import { quintOut, backOut } from 'svelte/easing';

	const REDIRECT_SECONDS = 10;
	const STORAGE_KEY = 'attendx_signout_redirect_target';

	let isSigningOut = $state(true);
	let signoutForm = $state<HTMLFormElement | null>(null);
	let secondsLeft = $state(REDIRECT_SECONDS);
	let redirectInterval: ReturnType<typeof setInterval> | undefined;

	function clearRedirectStorage() {
		if (typeof window !== 'undefined') {
			sessionStorage.removeItem(STORAGE_KEY);
		}
	}

	function getOrSetTargetTime(): number {
		const stored = sessionStorage.getItem(STORAGE_KEY);
		const now = Date.now();

		if (stored) {
			const targetTime = parseInt(stored, 10);
			if (!isNaN(targetTime)) {
				return targetTime;
			}
		}

		const newTarget = now + REDIRECT_SECONDS * 1000;
		sessionStorage.setItem(STORAGE_KEY, newTarget.toString());
		return newTarget;
	}

	function startRedirectCountdown() {
		const targetTime = getOrSetTargetTime();

		const update = () => {
			const remaining = Math.ceil((targetTime - Date.now()) / 1000);

			if (remaining <= 0) {
				secondsLeft = 0;
				stopRedirectCountdown();
				clearRedirectStorage();
				goto('/login');
			} else {
				secondsLeft = remaining;
			}
		};

		update(); // set initial value immediately
		redirectInterval = setInterval(update, 250);
	}

	function stopRedirectCountdown() {
		if (redirectInterval) {
			clearInterval(redirectInterval);
			redirectInterval = undefined;
		}
	}

	onMount(() => {
		// If a previous countdown is still running (e.g. after refresh),
		// skip the spinner and resume the redirect timer.
		const stored = sessionStorage.getItem(STORAGE_KEY);
		if (stored) {
			const targetTime = parseInt(stored, 10);
			if (!isNaN(targetTime) && targetTime > Date.now()) {
				isSigningOut = false;
				startRedirectCountdown();
				return;
			}
			// Expired or invalid — clean up
			clearRedirectStorage();
		}

		// Fresh visit → auto-submit the signout form
		if (signoutForm) {
			signoutForm.requestSubmit();
		}
	});

	onDestroy(() => {
		stopRedirectCountdown();
	});
</script>

<svelte:head>
	<title>Signing out — AttendX</title>
</svelte:head>

<!-- Hidden form that auto-submits to the server action -->
<form
	bind:this={signoutForm}
	method="POST"
	use:enhance={() => {
		return async ({ result }) => {
			// Don't follow any server redirect — we handle the delay ourselves
			isSigningOut = false;
			startRedirectCountdown();
		};
	}}
	class="sr-only"
	aria-hidden="true"
>
	<button type="submit">Sign out</button>
</form>

<div
	class="min-h-dvh bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col items-center justify-center p-6 transition-colors duration-200"
>
	<div
		class="w-full max-w-[420px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 shadow-xl shadow-neutral-950/5"
	>
		<div class="flex flex-col items-center text-center space-y-4">
			{#if isSigningOut}
				<div
					class="flex flex-col items-center gap-4"
					out:fade={{ duration: 400 }}
				>
					<div
						class="size-8 animate-spin rounded-full border-2 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 dark:border-t-indigo-400"
					></div>
					<p class="text-sm text-neutral-500 dark:text-neutral-400">
						Signing you out securely...
					</p>
				</div>
			{:else}
				<div
					class="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-sm"
					in:scale={{ duration: 900, delay: 200, start: 0.4, easing: backOut }}
				>
					<ShieldCheck class="w-6 h-6" />
				</div>

				<div
					class="space-y-1.5"
					in:fly={{ y: 12, duration: 800, delay: 700, easing: quintOut }}
				>
					<h1 class="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">
						You've been signed out
					</h1>
					<p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
						Your session has ended securely.
					</p>
					<p class="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
						Redirecting to sign in in {secondsLeft}s…
					</p>
				</div>

				<div
					class="w-full pt-4"
					in:fly={{ y: 12, duration: 800, delay: 1100, easing: quintOut }}
				>
					<Button
						href="/login"
						class="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium h-10 shadow-md shadow-indigo-600/20"
						onclick={() => clearRedirectStorage()}
					>
						Back to sign in
					</Button>
				</div>
			{/if}
		</div>
	</div>
</div>