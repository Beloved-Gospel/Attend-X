<!-- INTENDED PATH: src/routes/+page.svelte (or marketing landing) -->
<script lang="ts">
	import { QrCode, ScanFace, MapPin, ArrowRight, Link2 } from '@lucide/svelte';

	/** Students start here — Sabify SSO (creates/links AttendX account) */
	const studentStart = '/api/auth/callback';
	/** Lecturers / admins keep password sign-in */
	const staffSignIn = '/signin';
</script>

<svelte:head>
	<title>AttendX — Real-Time Attendance for Nigerian Universities</title>
</svelte:head>

<div
	class="min-h-dvh bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col font-sans"
>
	<!-- Nav -->
	<header
		class="sticky top-0 z-50 bg-white/80 dark:bg-neutral-950/80 backdrop-blur border-b border-neutral-200 dark:border-neutral-800"
	>
		<div class="px-5 h-14 flex items-center justify-between">
			<a href="/" class="flex items-center gap-2 group">
				<div
					class="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow shadow-indigo-600/30 group-hover:bg-indigo-500 transition-colors"
				>
					<QrCode class="w-4 h-4 text-white" />
				</div>
				<span class="font-bold text-base tracking-tight"
					>Attend<span class="text-indigo-600 dark:text-indigo-400">X</span></span
				>
			</a>
			<div class="flex items-center gap-2">
				<a
					href={staffSignIn}
					class="text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors px-3 py-1.5"
				>
					Sign In
				</a>
				<a
					href={studentStart}
					class="inline-flex items-center gap-1.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-1.5 rounded-lg shadow shadow-indigo-600/20 transition-colors"
				>
					Get Started <ArrowRight class="w-3.5 h-3.5" />
				</a>
			</div>
		</div>
	</header>

	<!-- Hero -->
	<main
		class="flex-1 flex flex-col items-center justify-center px-5 py-20 sm:py-28 text-center relative overflow-hidden"
	>
		<div class="absolute inset-0 pointer-events-none">
			<div
				class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-indigo-500/8 dark:bg-indigo-500/12 rounded-full blur-3xl"
			></div>
		</div>

		<div class="relative z-10 max-w-2xl mx-auto">
			<div
				class="inline-flex items-center gap-2 mb-8 px-3 py-1 rounded-full border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-xs font-semibold text-indigo-700 dark:text-indigo-300 tracking-wide"
			>
				<span class="relative flex w-1.5 h-1.5">
					<span
						class="absolute inline-flex w-full h-full rounded-full bg-indigo-500 animate-ping opacity-75"
					></span>
					<span class="relative inline-flex w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
				</span>
				LIVE ATTENDANCE SYSTEM
			</div>

			<h1
				class="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-neutral-900 dark:text-white"
			>
				No more paper.<br />
				<span class="text-indigo-600 dark:text-indigo-400">No more proxy.</span>
			</h1>

			<p
				class="mt-5 text-base sm:text-lg text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-lg mx-auto"
			>
				Students check in with their face and location. Lecturers see it happen in real time.
				Attendance records write themselves.
			</p>

			<div class="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
				<a
					href={studentStart}
					class="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm h-11 px-7 rounded-xl shadow-lg shadow-indigo-600/25 transition-colors"
				>
					<span class="inline-flex items-center gap-1.5">
						<Link2 class="w-4 h-4" />
						Student: continue with Sabify
					</span>
					<ArrowRight class="w-4 h-4" />
				</a>
				<a
					href={staffSignIn}
					class="w-full sm:w-auto inline-flex items-center justify-center text-sm font-medium h-11 px-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-colors"
				>
					Lecturer / admin sign in
				</a>
			</div>

			<p class="mt-4 text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
				Students use their campus <strong class="font-medium text-neutral-700 dark:text-neutral-300"
					>Sabify</strong
				> account — no separate AttendX password. Staff keep email &amp; password sign-in.
			</p>
		</div>

		<!-- trust signals -->
		<div class="relative z-10 mt-20 w-full max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
			<div
				class="flex flex-col items-center gap-3 p-5 rounded-2xl border border-neutral-100 dark:border-neutral-800/60 bg-neutral-50/50 dark:bg-neutral-900/40"
			>
				<div
					class="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400"
				>
					<ScanFace class="w-5 h-5" />
				</div>
				<div class="text-center">
					<p class="text-sm font-semibold text-neutral-900 dark:text-white">Face Verification</p>
					<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
						Confirms the right student is present — not just their ID card.
					</p>
				</div>
			</div>

			<div
				class="flex flex-col items-center gap-3 p-5 rounded-2xl border border-neutral-100 dark:border-neutral-800/60 bg-neutral-50/50 dark:bg-neutral-900/40"
			>
				<div
					class="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400"
				>
					<MapPin class="w-5 h-5" />
				</div>
				<div class="text-center">
					<p class="text-sm font-semibold text-neutral-900 dark:text-white">Location Geofencing</p>
					<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
						Check-in only works inside the classroom. No remote signing.
					</p>
				</div>
			</div>

			<div
				class="flex flex-col items-center gap-3 p-5 rounded-2xl border border-neutral-100 dark:border-neutral-800/60 bg-neutral-50/50 dark:bg-neutral-900/40"
			>
				<div
					class="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400"
				>
					<QrCode class="w-5 h-5" />
				</div>
				<div class="text-center">
					<p class="text-sm font-semibold text-neutral-900 dark:text-white">Rolling Session Code</p>
					<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
						Code changes every few seconds. Screenshots are useless.
					</p>
				</div>
			</div>
		</div>
	</main>

	<!-- Footer -->
	<footer class="border-t border-neutral-100 dark:border-neutral-800/60 py-6 px-5">
		<div
			class="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-400 dark:text-neutral-600"
		>
			<span>© 2026 AttendX. Built for Nigerian universities.</span>
			<div class="flex items-center gap-5">
				<a href={staffSignIn} class="hover:text-neutral-600 dark:hover:text-neutral-400 transition-colors"
					>Sign In</a
				>
				<a
					href={studentStart}
					class="hover:text-neutral-600 dark:hover:text-neutral-400 transition-colors"
					>Students · Sabify</a
				>
			</div>
		</div>
	</footer>
</div>