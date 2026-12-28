<!-- src/lib/components/dashboard/topbar.svelte -->
<script lang="ts">
    import * as Sidebar from '$lib/components/ui/sidebar/index.js';
    import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
    import * as Avatar from '$lib/components/ui/avatar/index.js';
    import { Separator } from '$lib/components/ui/separator/index.js';
    import { Button } from '$lib/components/ui/button/index.js';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { navigating } from '$app/stores';
    import SessionClock from './session-clock.svelte';
    import { Bell, LogOut, Settings, ChevronLeft, LoaderCircle } from '@lucide/svelte';
    import type { Snippet } from 'svelte';
    import { cn } from '$lib/utils.js';

    let {
        title,
        description,
        userName,
        userInitials,
        userAvatar,
        actions,
        backHref,
        compact = false
    }: {
        title: string;
        description?: string;
        userName?: string;
        userInitials?: string;
        userAvatar?: string | null;
        actions?: Snippet;
        backHref?: string | true;
        compact?: boolean;
    } = $props();

    let isNavigating = $state(false);

    $effect(() => {
        const unsubscribe = navigating.subscribe((nav) => {
            isNavigating = nav !== null;
        });
        return unsubscribe;
    });

    function handleBack() {
        if (backHref === true) {
            history.back();
        } else if (backHref) {
            goto(backHref);
        }
    }

    let currentUser = $derived(page.data.user);
    
    function formatFullName(u: any): string {
        if (!u) return 'Guest';
        
        // Use the exact property keys mapped in session.ts
        const first = u.firstname || '';
        const other = u.othername || '';
        const sur = u.surname || '';
        
        // Construct the name string
        const fullName = u.name || [sur, first, other].filter(Boolean).join(' ');
        
        return fullName || 'Guest';
    }
    
    let resolvedName = $derived(formatFullName(currentUser));
    
    let resolvedInitials = $derived(
        userInitials ?? 
        (resolvedName !== 'Guest' ? resolvedName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : '?')
    );
    
    let avatarUrl = $derived(userAvatar ?? currentUser?.avatar ?? undefined);
    let profileHref = '/profile';
</script>

<header class="sticky top-0 z-20 flex flex-col border-b border-neutral-200/80 dark:border-neutral-800/80 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md transition-colors duration-200">
    <div class={cn('flex items-center justify-between gap-2 sm:gap-4', compact ? 'px-3 py-2' : 'px-4 py-3 sm:px-6 sm:py-3.5')}>
        <div class="flex min-w-0 items-center gap-3">
            <Sidebar.Trigger class="shrink-0 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white" />
            <Separator orientation="vertical" class="hidden h-5! sm:block bg-neutral-200 dark:bg-neutral-800" />
           {#if backHref}
        <Button
          variant="ghost"
          size="icon"
          class="shrink-0"
          aria-label="Go back"
          onclick={handleBack}
        >
          <ChevronLeft class="size-4.5" />
        </Button>
      {/if}
      <div class="flex min-w-0 flex-col">
        <h1
          class={cn(
            "truncate font-semibold leading-tight",
            compact ? "text-sm" : "text-sm sm:text-base",
          )}
        >
          {title}
        </h1>
        <!-- Description now always renders when present — on mobile it's
				     the only place the page's context shows up at all, since the
				     sidebar (which carries the role/portal label) is collapsed
				     by default there. Previously this was sm:block-only, which
				     hid it entirely on small screens. -->
        {#if description}
          <p
            class="truncate text-[11px] leading-tight text-muted-foreground sm:text-xs"
          >
            {description}
          </p>
        {/if}
            </div>
        </div>

        <div class="flex shrink-0 items-center gap-2 sm:gap-3">
            {#if actions}
                <div class="hidden items-center gap-2 sm:flex">
                    {@render actions()}
                </div>
                <Separator orientation="vertical" class="hidden h-5! sm:block bg-neutral-200 dark:bg-neutral-800" />
            {/if}

            {#if !compact}
                <SessionClock class="hidden md:flex bg-neutral-100 dark:bg-neutral-800/50 px-2.5 py-1 rounded-lg border border-neutral-200/50 dark:border-neutral-700/50" />
            {/if}

            <Button href="/notifications" variant="ghost" size="icon" class="relative text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded-xl" aria-label="Notifications">
                <Bell class="size-4.5" />
                <span class="absolute top-2 right-2 size-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-neutral-900 animate-pulse"></span>
            </Button>

            <!-- Direct Signout Button in Topbar -->
            <Button href="/signout" variant="ghost" size="icon" class="text-neutral-600 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors" aria-label="Sign out">
                <LogOut class="size-4.5" />
            </Button>

            <DropdownMenu.Root>
                <DropdownMenu.Trigger>
                            {#snippet child({ props }: { props: Record })}
                        <button
                            {...props}
                            class={cn(
                                'flex items-center gap-2.5 focus-visible:outline-none p-1 rounded-xl transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800/50',
                                compact ? 'pl-1' : 'pl-1.5 sm:border-l sm:border-neutral-200 dark:sm:border-neutral-800 sm:pl-3'
                            )}
                        >
                            <Avatar.Root class="size-8 rounded-xl ring-1 ring-neutral-200 dark:ring-neutral-800">
                                <Avatar.Image src={avatarUrl} alt={resolvedName} />
                                <Avatar.Fallback class="bg-indigo-600 text-white font-mono text-xs font-bold rounded-xl">
                                    {resolvedInitials}
                                </Avatar.Fallback>
                            </Avatar.Root>
                            {#if !compact}
                                <span class="hidden text-xs font-semibold text-neutral-800 dark:text-neutral-200 lg:inline"
                                >{resolvedName}</span>
                            {/if}
                        </button>
                    {/snippet}
                </DropdownMenu.Trigger>
                <DropdownMenu.Content align="end" class="w-52 p-1 rounded-2xl shadow-xl border-neutral-200 dark:border-neutral-800">
                    {#if actions}
                        <div class="flex flex-col gap-1 border-b border-neutral-200 dark:border-neutral-800 p-1 sm:hidden">
                            {@render actions()}
                        </div>
                    {/if}
                    <DropdownMenu.Item class="rounded-xl gap-2 font-medium">
                        {#snippet child({ props }: { props: Record<string, unknown> })}
                            <a href={profileHref} {...props}>
                                <Settings class="size-4 text-neutral-500" />
                                Account settings
                            </a>
                        {/snippet}
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator class="bg-neutral-200 dark:bg-neutral-800" />
                    <DropdownMenu.Item variant="destructive" class="rounded-xl gap-2 font-medium text-rose-600 dark:text-rose-400 focus:bg-rose-50 dark:focus:bg-rose-950/50">
                        {#snippet child({ props }: { props: Record<string, unknown> })}
                            <a href="/signout" {...props}>
                                <LogOut class="size-4" />
                                Sign out
                            </a>
                        {/snippet}
                    </DropdownMenu.Item>
                </DropdownMenu.Content>
            </DropdownMenu.Root>
        </div>
    </div>

    {#if isNavigating}
        <div class="relative h-0.5 w-full overflow-hidden bg-neutral-100 dark:bg-neutral-800">
            <div class="absolute inset-0 flex items-center">
                <div class="h-0.5 w-full animate-marquee bg-linear-to-r from-transparent via-indigo-600 dark:via-indigo-400 to-transparent"></div>
            </div>
            <div class="absolute right-3 top-1/2 -translate-y-1/2">
                <LoaderCircle class="size-3 animate-spin text-indigo-600 dark:text-indigo-400" />
            </div>
        </div>
    {:else}
        <div class="h-0.5 w-full"></div>
    {/if}
</header>

<style>
  @keyframes marquee {
    0% {
      transform: translateX(-100%);
    }
    100% {
      transform: translateX(100%);
    }
  }
  .animate-marquee {
    animation: marquee 1.5s ease-in-out infinite;
  }
</style>