<!-- INTENDED PATH: src/routes/(app)/profile/+page.svelte -->
<!-- Sabify-linked accounts: fully read-only, all fields All fields synced from Sabify. /api/v1/me.
     Unlinked accounts: local editable bio / location / secondary contacts. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import {
		Card,
		CardContent,
		CardHeader,
		CardTitle,
		CardDescription
	} from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import * as Avatar from '$lib/components/ui/avatar';
	import {
		BookOpen,
		MapPin,
		Phone,
		FileText,
		CheckCircle2,
		AlertCircle,
		Pencil,
		X,
		Search,
		ChevronDown,
		Check,
		Link2,
		Lock,
		User,
		Mail,
		Calendar
	} from '@lucide/svelte';
	import { onMount } from 'svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let profile = $derived(data.profile);
	let hasSabifyLinked = $derived(data.hasSabifyLinked ?? false);
	let profileLocked = $derived(data.profileLocked ?? false);
	let sabify = $derived(data.sabify);

	let isEditing = $state(false);
	let loading = $state(false);

	let bio = $state(profile?.bio ?? '');
	let stateVal = $state(profile?.state ?? '');
	let lgaVal = $state(profile?.lga ?? '');
	let address = $state(profile?.address ?? '');
	let secondaryPhone = $state(profile?.secondaryPhone ?? '');
	let secondaryEmail = $state(profile?.secondaryEmail ?? '');

	let statesList = $state<string[]>([]);
	let lgasList = $state<string[]>([]);
	let emailError = $state<string | null>(null);
	let stateSearch = $state('');
	let isStateOpen = $state(false);
	let lgaSearch = $state('');
	let isLgaOpen = $state(false);

	let filteredStates = $derived(
		statesList.filter((s) => s.toLowerCase().includes(stateSearch.toLowerCase()))
	);
	let filteredLgas = $derived(
		lgasList.filter((l) => l.toLowerCase().includes(lgaSearch.toLowerCase()))
	);

	$effect(() => {
		if (!isEditing && profile) {
			bio = profile.bio ?? '';
			stateVal = profile.state ?? '';
			lgaVal = profile.lga ?? '';
			address = profile.address ?? '';
			secondaryPhone = profile.secondaryPhone ?? '';
			secondaryEmail = profile.secondaryEmail ?? '';
		}
	});

	// Locked profiles never enter edit mode
	$effect(() => {
		if (profileLocked) isEditing = false;
	});

	onMount(async () => {
		if (profileLocked) return;
		try {
			const res = await fetch('https://apinigeria.vercel.app/api/v1/states');
			const dataJson = await res.json();
			if (dataJson?.states && Array.isArray(dataJson.states)) {
				statesList = dataJson.states;
			}
		} catch (e) {
			console.error('Failed to load states from custom API:', e);
		}
		if (stateVal) {
			await fetchLgas(stateVal);
		}
	});

	async function fetchLgas(selectedState: string) {
		if (!selectedState) {
			lgasList = [];
			return;
		}
		try {
			const res = await fetch(
				`https://apinigeria.vercel.app/api/v1/lga?state=${encodeURIComponent(selectedState)}`
			);
			const dataJson = await res.json();
			if (dataJson?.lgas && Array.isArray(dataJson.lgas)) {
				lgasList = dataJson.lgas;
			} else {
				lgasList = [];
			}
		} catch (e) {
			console.error('Failed to load LGAs from custom API:', e);
			lgasList = [];
		}
	}

	async function selectState(st: string) {
		stateVal = st;
		lgaVal = '';
		lgaSearch = '';
		isStateOpen = false;
		stateSearch = '';
		await fetchLgas(st);
	}

	function selectLga(lga: string) {
		lgaVal = lga;
		isLgaOpen = false;
		lgaSearch = '';
	}

	async function validateEmail(email: string) {
		if (!email) return true;
		try {
			const res = await fetch(
				`https://apinigeria.vercel.app/api/checkemail?email=${encodeURIComponent(email)}`
			);
			const dataJson = await res.json();
			if (dataJson?.disposable) {
				emailError = 'Disposable or temporary email addresses are not allowed.';
				return false;
			}
		} catch {
			const disposableDomains = [
				'mailinator.com',
				'tempmail.com',
				'10minutemail.com',
				'trashmail.com',
				'guerrillamail.com'
			];
			const domain = email.split('@')[1]?.toLowerCase();
			if (domain && disposableDomains.includes(domain)) {
				emailError = 'Disposable or temporary email addresses are not allowed.';
				return false;
			}
		}
		emailError = null;
		return true;
	}
</script>


<svelte:head>
	<title>Profile — AttendX</title>
</svelte:head>

<div class="space-y-6 p-4 sm:p-6 pb-12 max-w-full overflow-hidden">
	<!-- Header -->
	<div
		class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-2xl shadow-xs overflow-hidden"
	>
		<div class="flex items-center gap-4 min-w-0">
			<Avatar.Root class="size-16 rounded-2xl ring-2 ring-indigo-600/20 shadow-md shrink-0">
				{#if profile?.avatar}
					<Avatar.Image
						src={profile.avatar}
						alt={profile?.name ?? 'Avatar'}
						class="rounded-2xl object-cover"
					/>
				{/if}
				<Avatar.Fallback
					class="bg-indigo-600 text-white font-mono text-lg font-bold rounded-2xl"
				>
					{profile?.initials ?? '?'}
				</Avatar.Fallback>
			</Avatar.Root>
			<div class="min-w-0">
				<h1
					class="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-white break-words"
				>
					{profile?.name ?? 'User Profile'}
				</h1>
				<p class="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 truncate">
					{profile?.email}
					{#if profile?.role}
						&bull; <span class="capitalize">{profile.role}</span>
					{/if}
				</p>
			</div>
		</div>

		<div
			class="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end min-w-0"
		>
			<div class="flex flex-wrap items-center gap-2 min-w-0">
				<span
					class="text-[8px] font-semibold uppercase text-indigo-600 dark:text-indigo-400 truncate min-w-0"
				>
					&bull; {profile?.institution?.name ?? 'Institution'}
				</span>
				{#if hasSabifyLinked}
					<span
						class="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide
							text-emerald-700 dark:text-emerald-400
							bg-emerald-50 dark:bg-emerald-950/40
							border border-emerald-200 dark:border-emerald-900/50
							rounded-full px-2 py-0.5"
					>
						<Link2 class="size-3" />
						Sabify
					</span>
				{/if}
				{#if profileLocked}
					<span
						class="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide
							text-neutral-600 dark:text-neutral-400
							bg-neutral-100 dark:bg-neutral-800
							border border-neutral-200 dark:border-neutral-700
							rounded-full px-2 py-0.5"
					>
						<Lock class="size-3" />
						Read-only
					</span>
				{/if}
			</div>

			{#if !profileLocked}
				<Button
					type="button"
					variant={isEditing ? 'destructive' : 'outline'}
					onclick={() => (isEditing = !isEditing)}
					class="gap-2 text-xs h-9 rounded-xl shrink-0"
				>
					{#if isEditing}
						<X class="size-3.5" />
						<span>Cancel</span>
					{:else}
						<Pencil class="size-3.5" />
						<span>Edit Profile</span>
					{/if}
				</Button>
			{/if}
		</div>
	</div>

	{#if profileLocked}
		<div
			class="flex items-start gap-2.5 p-3 rounded-xl text-sm border bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900/50 text-indigo-800 dark:text-indigo-300"
		>
			<Lock class="size-4 shrink-0 mt-0.5" />
			<span>
				This profile is managed by <strong>Sabify</strong>. Update your details there; sign in again
				here to refresh.
			</span>
		</div>
	{/if}

	{#if form?.message}
		<div
			class={`flex items-center gap-2.5 p-3 rounded-xl text-sm border ${
				form.success
					? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400'
					: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400'
			}`}
		>
			{#if form.success}
				<CheckCircle2 class="size-4 shrink-0" />
			{:else}
				<AlertCircle class="size-4 shrink-0" />
			{/if}
			<span>{form.message}</span>
		</div>
	{/if}

	<form
		method="POST"
		use:enhance={async ({ cancel }) => {
			if (profileLocked) {
				cancel();
				return;
			}
			if (secondaryEmail) {
				const isValid = await validateEmail(secondaryEmail);
				if (!isValid) {
					cancel();
					return;
				}
			}
			loading = true;
			return async ({ update }) => {
				loading = false;
				isEditing = false;
				await update();
			};
		}}
		class="grid grid-cols-1 md:grid-cols-2 gap-6"
	>
		<!-- Identity (Sabify or local) -->
		<Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs md:col-span-2">
			<CardHeader class="pb-3 border-b border-neutral-100 dark:border-neutral-800/50">
				<CardTitle class="text-base font-semibold flex items-center gap-2">
					<User class="size-4 text-indigo-600" />
					Identity
				</CardTitle>
				<CardDescription class="text-xs">
					{#if profileLocked}
						All fields synced from Sabify.
					{:else}
						Name and contact from your AttendX account.
					{/if}
				</CardDescription>
			</CardHeader>
			<CardContent class="grid gap-3.5 pt-4 text-sm sm:grid-cols-2">
				
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">Surname</span>
					<span class="font-medium text-neutral-900 dark:text-white">
						{profile?.surname || 'N/A'}
					</span>
				</div>
                <div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">First name</span>
					<span class="font-medium text-neutral-900 dark:text-white">
						{profile?.firstname || 'N/A'}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">Other name</span>
					<span class="font-medium text-neutral-900 dark:text-white">
						{profile?.othername || 'N/A'}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500 flex items-center gap-1">
						<Mail class="size-3" /> Email
					</span>
					<span class="font-medium text-neutral-900 dark:text-white truncate max-w-[60%] text-right">
						{profile?.email || 'N/A'}
					</span>
				</div>
				{#if profile?.dateOfBirth}
					<div
						class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40 sm:col-span-2"
					>
						<span class="text-xs text-neutral-500 flex items-center gap-1">
							<Calendar class="size-3" /> Date of birth
						</span>
						<span class="font-medium text-neutral-900 dark:text-white">
							{profile.dateOfBirth}
						</span>
					</div>
				{/if}
			</CardContent>
		</Card>

		<!-- Academic Credentials -->
		<Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
			<CardHeader class="pb-3 border-b border-neutral-100 dark:border-neutral-800/50">
				<CardTitle class="text-base font-semibold flex items-center gap-2">
					<BookOpen class="size-4 text-indigo-600" />
					Academic Credentials
				</CardTitle>
				<CardDescription class="text-xs">
					{#if profileLocked}
						All fields synced from Sabify.
					{:else}
						Institutional information cannot be modified directly.
					{/if}
				</CardDescription>
			</CardHeader>
			<CardContent class="grid gap-3.5 pt-4 text-sm">
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">Matric Number</span>
					<span class="font-mono font-medium text-neutral-900 dark:text-white uppercase">
						{profile?.matricNumber ?? 'N/A'}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">JAMB Reg No</span>
					<span class="font-mono font-medium text-neutral-900 dark:text-white">
						{profile?.jambRegNo ?? 'N/A'}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">College / Faculty</span>
					<span class="font-medium text-neutral-900 dark:text-white text-right">
						{profile?.college ?? 'N/A'}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">Department</span>
					<span class="font-medium text-neutral-900 dark:text-white">
						{profile?.department ?? 'N/A'}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
				>
					<span class="text-xs text-neutral-500">University</span>
					<span class="font-medium text-neutral-900 dark:text-white text-right">
						{profile?.institution?.name ?? 'N/A'}
					</span>
				</div>
				<div class="flex justify-between items-center py-1">
					<span class="text-xs text-neutral-500">Level</span>
					<Badge variant="outline" class="text-xs font-semibold">
						{profile?.level ? `${profile.level} Level` : 'N/A'}
					</Badge>
				</div>
			</CardContent>
		</Card>

		<!-- Biography -->
		<Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
			<CardHeader class="pb-3 border-b border-neutral-100 dark:border-neutral-800/50">
				<CardTitle class="text-base font-semibold flex items-center gap-2">
					<FileText class="size-4 text-indigo-600" />
					Biography
				</CardTitle>
				<CardDescription class="text-xs">
					{#if profileLocked}
						Synced All fields synced from Sabify.
					{:else}
						Write a short professional or academic bio.
					{/if}
				</CardDescription>
			</CardHeader>
			<CardContent class="pt-4 space-y-4">
				{#if profileLocked}
					<p
						class="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap min-h-[5rem] rounded-xl border border-neutral-100 dark:border-neutral-800/50 bg-neutral-50 dark:bg-neutral-950 p-3"
					>
						{profile?.bio?.trim() ? profile.bio : 'No bio set on Sabify.'}
					</p>
				{:else}
					<div class="space-y-1.5">
						<label
							for="bio"
							class="text-xs font-semibold text-neutral-700 dark:text-neutral-300"
						>
							About Me
						</label>
						<textarea
							id="bio"
							name="bio"
							rows="5"
							disabled={!isEditing}
							bind:value={bio}
							placeholder="Share a bit about your academic interests, goals, or hobbies..."
							class="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-none disabled:opacity-70 disabled:cursor-not-allowed"
						></textarea>
					</div>
				{/if}
			</CardContent>
		</Card>

		<!-- Location & Address -->
		<Card
			class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs overflow-visible relative z-20"
		>
			<CardHeader class="pb-3 border-b border-neutral-100 dark:border-neutral-800/50">
				<CardTitle class="text-base font-semibold flex items-center gap-2">
					<MapPin class="size-4 text-indigo-600" />
					Location & Address
				</CardTitle>
				<CardDescription class="text-xs">
					{#if profileLocked}
						All fields synced from Sabify.
					{:else}
						Update your residential location details.
					{/if}
				</CardDescription>
			</CardHeader>
			<CardContent class="pt-4 space-y-3.5">
				{#if profileLocked}
					<div class="grid gap-3 text-sm">
						<div
							class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
						>
							<span class="text-xs text-neutral-500">State</span>
							<span class="font-medium text-neutral-900 dark:text-white">
								{profile?.state || 'N/A'}
							</span>
						</div>
						<div
							class="flex justify-between items-center py-1 border-b border-neutral-100 dark:border-neutral-800/40"
						>
							<span class="text-xs text-neutral-500">LGA</span>
							<span class="font-medium text-neutral-900 dark:text-white">
								{profile?.lga || 'N/A'}
							</span>
						</div>
						<div class="flex justify-between items-start py-1 gap-4">
							<span class="text-xs text-neutral-500 shrink-0">Address</span>
							<span class="font-medium text-neutral-900 dark:text-white text-right">
								{profile?.address || 'N/A'}
							</span>
						</div>
					</div>
				{:else}
					<div class="grid grid-cols-2 gap-3">
						<div class="space-y-1 relative">
							<label
								for="state-search-input"
								class="text-xs font-semibold text-neutral-700 dark:text-neutral-300"
							>
								State
							</label>
							<input type="hidden" name="state" value={stateVal} />
							<button
								type="button"
								disabled={!isEditing}
								onclick={() => (isStateOpen = !isStateOpen)}
								class="w-full h-9 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm text-neutral-900 dark:text-white flex items-center justify-between focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:opacity-70 disabled:cursor-not-allowed text-left"
							>
								<span class="truncate">{stateVal || 'Select State'}</span>
								<ChevronDown class="size-3.5 opacity-50 shrink-0 ml-1" />
							</button>
							{#if isStateOpen}
								<div
									class="absolute left-0 right-0 z-50 mt-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl p-2 space-y-2"
								>
									<div class="relative">
										<Search class="absolute left-2.5 top-2.5 size-3.5 text-neutral-400" />
										<input
											id="state-search-input"
											type="text"
											bind:value={stateSearch}
											placeholder="Search state..."
											class="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-600"
										/>
									</div>
									<div class="max-h-48 overflow-y-auto space-y-0.5">
										{#each filteredStates as st}
											<button
												type="button"
												onclick={() => selectState(st)}
												class={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
													stateVal === st
														? 'font-semibold text-indigo-600 dark:text-indigo-400'
														: 'text-neutral-700 dark:text-neutral-300'
												}`}
											>
												<span>{st}</span>
												{#if stateVal === st}
													<Check class="size-3.5" />
												{/if}
											</button>
										{:else}
											<p class="text-xs text-neutral-400 text-center py-2">No state found</p>
										{/each}
									</div>
								</div>
							{/if}
						</div>

						<div class="space-y-1 relative">
							<label
								for="lga-search-input"
								class="text-xs font-semibold text-neutral-700 dark:text-neutral-300"
							>
								LGA
							</label>
							<input type="hidden" name="lga" value={lgaVal} />
							<button
								type="button"
								disabled={!isEditing || !stateVal}
								onclick={() => (isLgaOpen = !isLgaOpen)}
								class="w-full h-9 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm text-neutral-900 dark:text-white flex items-center justify-between focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:opacity-70 disabled:cursor-not-allowed text-left"
							>
								<span class="truncate">{lgaVal || 'Select LGA'}</span>
								<ChevronDown class="size-3.5 opacity-50 shrink-0 ml-1" />
							</button>
							{#if isLgaOpen}
								<div
									class="absolute left-0 right-0 z-50 mt-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl p-2 space-y-2"
								>
									<div class="relative">
										<Search class="absolute left-2.5 top-2.5 size-3.5 text-neutral-400" />
										<input
											id="lga-search-input"
											type="text"
											bind:value={lgaSearch}
											placeholder="Search LGA..."
											class="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-600"
										/>
									</div>
									<div class="max-h-48 overflow-y-auto space-y-0.5">
										{#each filteredLgas as lgaItem}
											<button
												type="button"
												onclick={() => selectLga(lgaItem)}
												class={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
													lgaVal === lgaItem
														? 'font-semibold text-indigo-600 dark:text-indigo-400'
														: 'text-neutral-700 dark:text-neutral-300'
												}`}
											>
												<span>{lgaItem}</span>
												{#if lgaVal === lgaItem}
													<Check class="size-3.5" />
												{/if}
											</button>
										{:else}
											<p class="text-xs text-neutral-400 text-center py-2">No LGA found</p>
										{/each}
									</div>
								</div>
							{/if}
						</div>
					</div>

					<div class="space-y-1">
						<label
							for="address"
							class="text-xs font-semibold text-neutral-700 dark:text-neutral-300"
						>
							Residential Address
						</label>
						<input
							type="text"
							id="address"
							name="address"
							disabled={!isEditing}
							bind:value={address}
							placeholder="Street address or hostel name"
							class="w-full h-9 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:opacity-70 disabled:cursor-not-allowed"
						/>
					</div>
				{/if}
			</CardContent>
		</Card>

		<!-- Alternative Contacts (local-only when unlocked) -->
		{#if !profileLocked}
			<Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs">
				<CardHeader class="pb-3 border-b border-neutral-100 dark:border-neutral-800/50">
					<CardTitle class="text-base font-semibold flex items-center gap-2">
						<Phone class="size-4 text-indigo-600" />
						Alternative Contacts
					</CardTitle>
					<CardDescription class="text-xs">Secondary numbers or backup emails.</CardDescription>
				</CardHeader>
				<CardContent class="pt-4 space-y-3.5">
					<div class="space-y-1">
						<label
							for="secondaryPhone"
							class="text-xs font-semibold text-neutral-700 dark:text-neutral-300"
						>
							Secondary Phone Number
						</label>
						<input
							type="tel"
							id="secondaryPhone"
							name="secondaryPhone"
							disabled={!isEditing}
							bind:value={secondaryPhone}
							placeholder="Alternative phone line"
							class="w-full h-9 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:opacity-70 disabled:cursor-not-allowed"
						/>
					</div>
					<div class="space-y-1">
						<label
							for="secondaryEmail"
							class="text-xs font-semibold text-neutral-700 dark:text-neutral-300"
						>
							Secondary Email Address
						</label>
						<input
							type="email"
							id="secondaryEmail"
							name="secondaryEmail"
							disabled={!isEditing}
							bind:value={secondaryEmail}
							oninput={() => validateEmail(secondaryEmail)}
							placeholder="Alternative email address"
							class="w-full h-9 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:opacity-70 disabled:cursor-not-allowed"
						/>
						{#if emailError}
							<p class="text-xs text-rose-600 dark:text-rose-400 mt-1">{emailError}</p>
						{/if}
					</div>
				</CardContent>
			</Card>
		{/if}

		{#if isEditing && !profileLocked}
			<div class="md:col-span-2 flex justify-end animate-in fade-in duration-200">
				<Button
					type="submit"
					disabled={loading || !!emailError}
					class="bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-6 h-10 shadow-md shadow-indigo-600/20 rounded-xl"
				>
					{#if loading}
						<span>Saving Changes...</span>
					{:else}
						<span>Save Profile Changes</span>
					{/if}
				</Button>
			</div>
		{/if}
	</form>
</div>
