<!-- src/routes/(app)/notifications/+page.svelte -->
<script lang="ts">
    import { Card, CardContent } from '$lib/components/ui/card';
    import { Button } from '$lib/components/ui/button';
    import { Badge } from '$lib/components/ui/badge';
    import { Bell, CheckCheck, Trash2, Calendar, Megaphone, AlertCircle, Info } from '@lucide/svelte';

    let { data } = $props();
    
    // Local state for notifications interaction if client-side management is desired
    let notifications = $state(data.notifications ?? [
        {
            id: '1',
            title: 'Attendance Session Opened',
            message: 'Dr. Smith opened an attendance session for CSC 301. Check in now.',
            type: 'attendance',
            read: false,
            createdAt: '10 mins ago'
        },
        {
            id: '2',
            title: 'Course Registration Successful',
            message: 'You have successfully registered for MTH 301 for the current semester.',
            type: 'system',
            read: true,
            createdAt: '2 hours ago'
        },
        {
            id: '3',
            title: 'System Maintenance Notice',
            message: 'The portal will undergo routine maintenance tonight from 12:00 AM to 2:00 AM.',
            type: 'announcement',
            read: true,
            createdAt: '1 day ago'
        }
    ]);

    function markAllAsRead() {
        notifications = notifications.map(n => ({ ...n, read: true }));
    }

    function clearAll() {
        notifications = [];
    }

    function toggleRead(id: string) {
        notifications = notifications.map(n => n.id === id ? { ...n, read: !n.read } : n);
    }
</script>


<svelte:head>
	<title>Notifications — AttendX</title>
</svelte:head>

<div class="space-y-6 p-4 sm:p-6 pb-12">
    <!-- Header Section -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-2xl shadow-xs">
        <div class="flex items-center gap-4">
            <div class="size-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 ring-2 ring-indigo-600/10">
                <Bell class="size-6" />
            </div>
            <div>
                <h1 class="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">Notifications</h1>
                <p class="text-xs text-neutral-500 dark:text-neutral-400">Stay updated with course activities, check-ins, and announcements.</p>
            </div>
        </div>
        <div class="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <Button 
                variant="outline" 
                size="sm" 
                onclick={markAllAsRead}
                disabled={notifications.length === 0}
                class="gap-1.5 text-xs h-9 rounded-xl"
            >
                <CheckCheck class="size-3.5" />
                <span>Mark all read</span>
            </Button>
            <Button 
                variant="outline" 
                size="sm" 
                onclick={clearAll}
                disabled={notifications.length === 0}
                class="gap-1.5 text-xs h-9 rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 border-rose-200 dark:border-rose-900/50"
            >
                <Trash2 class="size-3.5" />
                <span>Clear all</span>
            </Button>
        </div>
    </div>

    <!-- Notifications List -->
    <div class="space-y-3">
        {#each notifications as item (item.id)}
            <Card class={`border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs transition-all ${!item.read ? 'bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-200/60 dark:border-indigo-900/40' : 'bg-white dark:bg-neutral-900'}`}>
                <CardContent class="p-4 sm:p-5 flex items-start gap-3.5">
                    <div class="mt-0.5 shrink-0">
                        {#if item.type === 'attendance'}
                            <div class="size-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                                <Calendar class="size-4" />
                            </div>
                        {:else if item.type === 'announcement'}
                            <div class="size-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
                                <Megaphone class="size-4" />
                            </div>
                        {:else}
                            <div class="size-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-400">
                                <Info class="size-4" />
                            </div>
                        {/if}
                    </div>

                    <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between gap-2 mb-1">
                            <h3 class={`text-xs sm:text-sm font-semibold truncate ${!item.read ? 'text-indigo-950 dark:text-indigo-200' : 'text-neutral-900 dark:text-white'}`}>
                                {item.title}
                            </h3>
                            <span class="text-[11px] text-neutral-400 dark:text-neutral-500 shrink-0 font-mono">{item.createdAt}</span>
                        </div>
                        <p class="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed mb-3">
                            {item.message}
                        </p>
                        <div class="flex items-center gap-2">
                            <Button 
                                variant="ghost" 
                                size="sm" 
                                onclick={() => toggleRead(item.id)}
                                class="h-7 text-[11px] px-2.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                            >
                                {item.read ? 'Mark as unread' : 'Mark as read'}
                            </Button>
                            {#if !item.read}
                                <span class="size-2 rounded-full bg-indigo-600 animate-pulse"></span>
                            {/if}
                        </div>
                    </div>
                </CardContent>
            </Card>
        {:else}
            <Card class="border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xs py-12 text-center bg-white dark:bg-neutral-900">
                <CardContent class="flex flex-col items-center justify-center space-y-3">
                    <div class="size-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400">
                        <Bell class="size-6" />
                    </div>
                    <div class="space-y-1">
                        <h3 class="text-sm font-semibold text-neutral-900 dark:text-white">All caught up!</h3>
                        <p class="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm">You do not have any new notifications right now. Check back later for session alerts and updates.</p>
                    </div>
                </CardContent>
            </Card>
        {/each}
    </div>
</div>