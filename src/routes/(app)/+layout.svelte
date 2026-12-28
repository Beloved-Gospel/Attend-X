<!-- src/routes/(app)/+layout.svelte -->
<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { PageData } from './$types';
    import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { AppSidebar, Topbar } from '$lib/components/dashboard';
    import type { Role } from '$lib/components/dashboard';

    let { children, data }: { children: Snippet; data: PageData } = $props();

    // Fallback role handling safely extracted from page server data
    let userRole = $derived((data?.profile?.role ?? 'student') as Role);
    let userName = $derived(data?.profile?.name ?? 'User');
</script>

<Sidebar.Provider>
    <AppSidebar role={userRole} />
    <Sidebar.Inset class="flex flex-col min-h-screen">
        <Topbar title="Dashboard" description={data?.profile?.institution?.name ?? ''} userName={userName} />
        
        <main class="flex-1 p-6">
            {@render children()}
        </main>
    </Sidebar.Inset>
</Sidebar.Provider>