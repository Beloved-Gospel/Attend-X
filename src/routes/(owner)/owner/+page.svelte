<!-- src/routes/(owner)/owner/+page.svelte  ->  /owner (shown in the UI as "Admin") -->
<script lang="ts">
	let { data } = $props();
</script>

<svelte:head><title>Admin · AttendX</title></svelte:head>

<div class="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
	<header>
		<p class="text-sm text-muted-foreground">{data.me.roleName} Portal</p>
		<h1 class="text-2xl font-semibold">Welcome, {data.me.name}</h1>
	</header>

	<div class="grid gap-4 sm:grid-cols-3">
		<div class="rounded-xl border p-5">
			<p class="text-sm text-muted-foreground">Institutions</p>
			<p class="mt-1 text-3xl font-semibold">{data.stats.institutions}</p>
		</div>
		<div class="rounded-xl border p-5">
			<p class="text-sm text-muted-foreground">Users</p>
			<p class="mt-1 text-3xl font-semibold">{data.stats.users}</p>
		</div>
		<div class="rounded-xl border p-5">
			<p class="text-sm text-muted-foreground">Courses</p>
			<p class="mt-1 text-3xl font-semibold">{data.stats.courses}</p>
		</div>
	</div>
</div>