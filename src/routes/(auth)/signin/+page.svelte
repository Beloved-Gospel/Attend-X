<!-- src/routes/(auth)/signin/+page.svelte -->
<!-- Sign-in page: Sabify is the only login method (students, lecturers, admins) -->
<script lang="ts">
	import { QrCode, ArrowRight, Loader2 } from '@lucide/svelte';

	let sabifyLoading = $state(false);
</script>

<svelte:head>
	<title>Sign In — AttendX</title>
</svelte:head>

<!-- Reset the button if the user returns via the browser back button (bfcache) -->
<svelte:window
	onpageshow={(e) => {
		if (e.persisted) sabifyLoading = false;
	}}
/>

<div
	class="min-h-dvh bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col items-center justify-center p-6 transition-colors duration-200"
>
	<a href="/" class="relative flex items-center gap-2 mb-8 group">
		<div class="relative w-9 h-9">
			<span
				class="absolute -top-1 -left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-indigo-600/50 rounded-tl-[4px]"
			></span>
			<span
				class="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-indigo-600/50 rounded-br-[4px]"
			></span>
			<div
				class="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30 group-hover:bg-indigo-500 transition-colors"
			>
				<QrCode class="w-5 h-5 text-white" />
			</div>
		</div>
		<span class="font-bold text-xl tracking-tight text-neutral-900 dark:text-white"
			>Attend<span class="text-indigo-600 dark:text-indigo-400">X</span></span
		>
	</a>

	<div
		class="w-full max-w-[400px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-xl shadow-neutral-900/5 dark:shadow-neutral-950/50"
	>
		<div class="h-1 bg-gradient-to-r from-indigo-600 via-indigo-500 to-indigo-600"></div>

		<div class="p-8">
			<div class="flex items-center justify-between mb-6">
				<div>
					<h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white mb-1">
						Welcome back
					</h1>
					<p class="text-sm text-neutral-600 dark:text-neutral-400">
						Sign in to your attendance portal
					</p>
				</div>
				<div
					class="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 border border-indigo-100 dark:border-indigo-900/50 rounded-full px-2 py-1 shrink-0"
				>
					<span class="relative flex w-1.5 h-1.5">
						<span
							class="absolute inline-flex w-full h-full rounded-full bg-indigo-500 animate-ping"
						></span>
						<span class="relative inline-flex w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
					</span>
					Live
				</div>
			</div>

			<!-- Sign in with Sabify (students, lecturers, admins) -->
			<a
				href="/api/auth/callback"
				aria-disabled={sabifyLoading}
				aria-busy={sabifyLoading}
				tabindex={sabifyLoading ? -1 : 0}
				onclick={(e) => {
					if (sabifyLoading) {
						e.preventDefault();
						return;
					}
					sabifyLoading = true;
				}}
				class="group inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md
					bg-indigo-600 text-sm font-semibold text-white shadow-md shadow-indigo-600/20
					transition-all
					hover:bg-indigo-500
					active:scale-[0.98]
					focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none
					{sabifyLoading ? 'pointer-events-none opacity-60' : ''}"
			>
				{#if sabifyLoading}
					<Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
					Redirecting…
				{:else}
					Sign in with Sabify
					<ArrowRight
						class="h-4 w-4 opacity-80 transition-transform group-hover:translate-x-0.5"
					/>
				{/if}
			</a>

			<p class="mt-4 text-center text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
				Students, lecturers and staff — you’ll be redirected to Sabify to authenticate securely.
			</p>

			<p class="mt-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
				Don't have an account?
				<a
					href="https://sbfy.vercel.app/signup"
					class="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
					>Register</a
				>
			</p>
		</div>
	</div>
</div>