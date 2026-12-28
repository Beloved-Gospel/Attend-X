<!-- src/routes/(admin)/admin/+page.svelte  ->  /admin (institution admin home) -->
<script lang="ts">
	let { data } = $props();
</script>

<svelte:head><title>Institution Admin · AttendX</title></svelte:head>

<div class="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
	<header>
		<p class="text-sm text-muted-foreground">{data.institutionName} · Institution Admin Portal</p>
		<h1 class="text-2xl font-semibold">Welcome, {data.me.name}</h1>
	</header>

	<div class="grid gap-4 sm:grid-cols-3">
		<div class="rounded-xl border p-5">
			<p class="text-sm text-muted-foreground">Lecturers</p>
			<p class="mt-1 text-3xl font-semibold">{data.stats.lecturers}</p>
		</div>
		<div class="rounded-xl border p-5">
			<p class="text-sm text-muted-foreground">Students</p>
			<p class="mt-1 text-3xl font-semibold">{data.stats.students}</p>
		</div>
		<div class="rounded-xl border p-5">
			<p class="text-sm text-muted-foreground">Courses</p>
			<p class="mt-1 text-3xl font-semibold">{data.stats.courses}</p>
		</div>
	</div>
</div>