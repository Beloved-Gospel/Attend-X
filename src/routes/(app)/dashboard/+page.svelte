<!-- INTENDED PATH: src/routes/(app)/dashboard/+page.svelte -->
<script lang="ts">
	import type { PageData } from './$types';
	import { Button } from '$lib/components/ui/button';
	import {
		QrCode,
		BookOpen,
		CheckCircle,
		Clock,
		Building2,
		GraduationCap,
		Calendar,
		AlertCircle,
		ScanFace,
		Link2,
		RefreshCw
	} from '@lucide/svelte';

	let { data }: { data: PageData } = $props();
	let profile = $derived(data.profile);
	let courses = $derived(data.courses);
	let courseCount = $derived(data.courseCount);
</script>

<svelte:head>
	<title>Student Dashboard — AttendX</title>
</svelte:head>

<div
	class="min-h-dvh bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col transition-colors duration-200"
>
	<main class="flex-1 space-y-7 sm:space-y-5 lg:space-y-4 sm:p-3 lg:p-8">
		<!-- WELCOME BANNER -->
		<div
			class="bg-indigo-600 rounded-2xl p-6 md:p-8 text-white shadow-xl shadow-indigo-600/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
		>
			<div class="space-y-2">
				<div class="flex flex-wrap items-center gap-2">
					<div
						class="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full text-xs font-medium backdrop-blur-md"
					>
						<GraduationCap class="w-3.5 h-3.5" />
						<span>Student Portal</span>
					</div>
					{#if profile.hasSabifyLinked}
						<div
							class="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-100 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wide"
						>
							<Link2 class="w-3 h-3" />
							Sabify
						</div>
					{/if}
				</div>
				<h1 class="text-2xl md:text-3xl font-extrabold tracking-tight">
					Welcome back, {profile.firstname || profile.name || 'Student'}! 👋
				</h1>
				<p class="text-indigo-100 text-xs md:text-sm max-w-xl">
					Ready to log attendance? Scan active QR codes or check your course attendance performance
					history below.
				</p>
			</div>
			<Button
				class="bg-white text-indigo-600 hover:bg-neutral-100 font-semibold shadow-lg shadow-black/10 px-6 h-11"
			>
				<QrCode class="w-5 h-5 mr-2" />
				<span>Scan QR Attendance</span>
			</Button>
		</div>

		<!-- FACE ID PROMPT: only when Sabify has told us this student is not enrolled -->
		{#if profile.role === 'student' && profile.faceEnrolled === false}
			<div
				class="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
			>
				<div class="flex items-start gap-3">
					<div
						class="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0"
					>
						<ScanFace class="w-5 h-5" />
					</div>
					<div class="space-y-0.5">
						<p class="text-sm font-semibold text-neutral-900 dark:text-white">Set up Face ID</p>
						<p class="text-xs text-neutral-600 dark:text-neutral-400 max-w-md">
							Sabify doesn't have a face on file for you yet. This is required to check in to
							classes — set it up on Sabify, then try again.
						</p>
					</div>
				</div>
				{#if profile.sabifyUrl}
					<Button
						href={profile.sabifyUrl}
						class="bg-amber-600 hover:bg-amber-500 text-white font-semibold shadow-md shadow-amber-600/20 px-5 h-10 shrink-0 w-full sm:w-auto"
					>
						<ScanFace class="w-4 h-4 mr-2" />
						<span>Open Sabify</span>
					</Button>
				{/if}
			</div>
		{/if}

		<!-- METRICS -->
		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
			<div
				class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-xl shadow-sm flex items-center justify-between"
			>
				<div class="space-y-1">
					<p
						class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider"
					>
						Registered Courses
					</p>
					<p class="text-2xl font-bold text-neutral-900 dark:text-white">{courseCount}</p>
				</div>
				<div
					class="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400"
				>
					<BookOpen class="w-5 h-5" />
				</div>
			</div>

			<div
				class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-xl shadow-sm flex items-center justify-between"
			>
				<div class="space-y-1">
					<p
						class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider"
					>
						Classes Attended
					</p>
					<p class="text-2xl font-bold text-neutral-900 dark:text-white">--</p>
				</div>
				<div
					class="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400"
				>
					<CheckCircle class="w-5 h-5" />
				</div>
			</div>

			<div
				class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-xl shadow-sm flex items-center justify-between"
			>
				<div class="space-y-1">
					<p
						class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider"
					>
						Average Rate
					</p>
					<p class="text-2xl font-bold text-neutral-900 dark:text-white">--%</p>
				</div>
				<div
					class="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-400"
				>
					<Clock class="w-5 h-5" />
				</div>
			</div>

			<div
				class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-xl shadow-sm flex items-center justify-between"
			>
				<div class="space-y-1">
					<p
						class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider"
					>
						Academic Level
					</p>
					<p class="text-2xl font-bold text-neutral-900 dark:text-white">
						{profile.level ? `${profile.level} Level` : '—'}
					</p>
				</div>
				<div
					class="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 dark:text-amber-400"
				>
					<Building2 class="w-5 h-5" />
				</div>
			</div>
		</div>

		<!-- REGISTERED COURSES (from the AttendX database) -->
		<div
			class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-sm space-y-4"
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
					<BookOpen class="w-4 h-4 text-indigo-600" />
					My Registered Courses
				</h2>
				<div class="flex items-center gap-3 text-xs font-medium">
					{#if courseCount > courses.length}
						<a
							href="/courses"
							class="text-neutral-600 dark:text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
						>
							View all {courseCount}
						</a>
					{/if}
					<a
						href="/courses-reg"
						class="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
					>
						<RefreshCw class="w-3 h-3" />
						Refresh courses
					</a>
				</div>
			</div>

			{#if courses.length > 0}
				<ul class="divide-y divide-neutral-100 dark:divide-neutral-800/60">
					{#each courses as c (c.id)}
						<li class="flex items-center justify-between gap-3 py-2.5 text-sm">
							<div class="min-w-0">
								<p class="font-mono font-semibold text-neutral-900 dark:text-white uppercase">
									{c.code}
								</p>
								<p class="text-xs text-neutral-500 dark:text-neutral-400 truncate">{c.title}</p>
							</div>
							{#if c.creditUnits != null}
								<span
									class="shrink-0 text-[11px] font-medium text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800 rounded-full px-2 py-0.5"
								>
									{c.creditUnits} unit{c.creditUnits === 1 ? '' : 's'}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<div
					class="border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl p-8 text-center flex flex-col items-center justify-center space-y-3"
				>
					<div class="space-y-1">
						<p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">
							No registered courses yet
						</p>
						<p class="text-xs text-neutral-500 dark:text-neutral-400">
							Register your courses to see them here and check in to their classes.
						</p>
					</div>
					<Button
						href="/courses-reg"
						class="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold h-9 px-4"
					>
						Register courses
					</Button>
				</div>
			{/if}
		</div>

		<!-- ACTIVITY -->
		<div
			class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-sm space-y-4"
		>
			<div class="flex items-center justify-between">
				<h2 class="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
					<Calendar class="w-4 h-4 text-indigo-600" />
					Recent Attendance Activity
				</h2>
				<span class="text-xs text-neutral-500 dark:text-neutral-400">Semester 1</span>
			</div>

			<div
				class="border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl p-10 text-center flex flex-col items-center justify-center space-y-3"
			>
				<div
					class="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400"
				>
					<AlertCircle class="w-6 h-6" />
				</div>
				<div class="space-y-1">
					<p class="text-sm font-medium text-neutral-700 dark:text-neutral-300">
						No attendance history found
					</p>
					<p class="text-xs text-neutral-500 dark:text-neutral-400">
						Scan your first class QR code to start tracking attendance records.
					</p>
				</div>
			</div>
		</div>
	</main>
</div>