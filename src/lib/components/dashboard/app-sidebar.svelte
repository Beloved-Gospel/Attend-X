<!-- src/lib/components/dashboard/app-sidebar.svelte -->
<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { page } from '$app/state';
	import { navByRole, roleLabel, type Role } from './nav-config';
	import { GraduationCap, LoaderCircle } from '@lucide/svelte';
	import { cn } from '$lib/utils.js';
	import { goto } from '$app/navigation';
	import * as Tooltip from '$lib/components/ui/tooltip/index.js';
	import { mergeProps, Tooltip as TooltipPrimitive } from 'bits-ui';

	let { role }: { role: Role } = $props();
	const sections = $derived(navByRole[role]);

	const sidebar = Sidebar.useSidebar();
	let loadingHref = $state<string | null>(null);
	const isCollapsed = $derived(sidebar.state === 'collapsed');

	function isActive(href: string) {
		if (href === '/dashboard' || href === '/admin/dashboard' || href === '/owner/dashboard') {
			return page.url.pathname === href;
		}
		return page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	}

	function menuLinkClass(propsClass: unknown) {
		return cn(
			propsClass as string,
			'gap-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 transition-colors duration-150'
		);
	}

	async function handleNavigation(e: MouseEvent, href: string) {
		e.preventDefault();
		if (page.url.pathname === href || loadingHref) return;

		loadingHref = href;
		if (sidebar.isMobile) {
			sidebar.setOpenMobile(false);
		}

		await goto(href);
		setTimeout(() => {
			loadingHref = null;
		}, 300);
	}

	$effect(() => {
		if (loadingHref && page.url.pathname === loadingHref) {
			loadingHref = null;
		}
	});
</script>

<Sidebar.Root collapsible="icon" class="border-r border-neutral-200/80 dark:border-neutral-800/80 bg-neutral-50/50 dark:bg-neutral-950/50 backdrop-blur-xl">
	<Sidebar.Header class="border-b border-neutral-200/50 dark:border-neutral-800/50 px-4 py-3.5">
		<div class="flex items-center gap-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
			<div class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 dark:bg-indigo-500 text-white shadow-md shadow-indigo-600/20">
				<GraduationCap class="size-5" />
			</div>
			<div class="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
				<span class="truncate text-sm font-bold tracking-tight text-neutral-900 dark:text-white">AttendX</span>
				<span class="truncate text-[11px] font-medium text-indigo-600 dark:text-indigo-400">{roleLabel[role]}</span>
			</div>
		</div>
	</Sidebar.Header>

	<Sidebar.Content class="px-2 py-4 space-y-6">
		{#each sections as section, i (i)}
			<Sidebar.Group class="group-data-[collapsible=icon]:py-1">
				{#if section.label}
					<Sidebar.GroupLabel class="px-3 mb-1.5 text-[10px] font-semibold tracking-wider text-neutral-400 dark:text-neutral-500 uppercase group-data-[collapsible=icon]:hidden">
						{section.label}
					</Sidebar.GroupLabel>
				{/if}
				<Sidebar.GroupContent>
					<Sidebar.Menu class="space-y-1 group-data-[collapsible=icon]:space-y-2">
						{#each section.items as item (item.href)}
							{@const itemActive = isActive(item.href)}
							{@const desc = (item as { description?: string }).description}
							<Sidebar.MenuItem>
								<Tooltip.Root delayDuration={80}>
									<!-- Trigger renders no element: its hover/focus props are merged onto the <a> below. -->
									<Tooltip.Trigger>
										{#snippet child({ props: tipProps }: { props: Record<string, unknown> })}
											<Sidebar.MenuButton
												isActive={itemActive}
												size="lg"
												class={cn(
													'rounded-xl text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/50 dark:hover:bg-neutral-800/50',
													itemActive && '!bg-indigo-50 dark:!bg-indigo-950/50 !text-indigo-600 dark:!text-indigo-400 font-semibold shadow-xs'
												)}
											>
												{#snippet child({ props }: { props: Record<string, unknown> })}
													<a
														{...mergeProps(props, tipProps)}
														href={item.href}
														class={menuLinkClass(props.class)}
														aria-current={itemActive ? 'page' : undefined}
														onclick={(e: MouseEvent) => {
															(tipProps.onclick as ((e: MouseEvent) => void) | undefined)?.(e);
															handleNavigation(e, item.href);
														}}
													>
														{#if loadingHref === item.href}
															<LoaderCircle class="size-4.5 shrink-0 animate-spin text-indigo-600 dark:text-indigo-400 group-data-[collapsible=icon]:!size-5" />
														{:else}
															<item.icon class="size-4.5 shrink-0 transition-transform duration-200 group-hover/menu-button:scale-110 group-data-[collapsible=icon]:!size-5" />
														{/if}
														<span class="truncate text-xs font-medium group-data-[collapsible=icon]:hidden">
															{item.label}
														</span>
													</a>
												{/snippet}
											</Sidebar.MenuButton>
										{/snippet}
									</Tooltip.Trigger>

									<!-- AttendX tooltip: solid indigo, same as the header logo chip. Collapsed + desktop only. -->
									{#if isCollapsed && !sidebar.isMobile}
										<TooltipPrimitive.Portal>
											<TooltipPrimitive.Content
												side="right"
												align="center"
												sideOffset={14}
												collisionPadding={12}
												class="animate-in fade-in-0 zoom-in-95 slide-in-from-left-1 z-50 w-max max-w-60 origin-(--bits-tooltip-content-transform-origin) rounded-xl bg-indigo-600 px-3 py-2 text-white shadow-lg shadow-indigo-600/25 ring-1 ring-white/10 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 dark:bg-indigo-500"
											>
												<div class="flex flex-col gap-0.5">
													<span class="text-xs leading-tight font-semibold tracking-tight">{item.label}</span>
													{#if desc}
														<span class="text-[11px] leading-snug text-indigo-100/80">{desc}</span>
													{/if}
													{#if itemActive}
														<span class="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-indigo-100">
															<span class="size-1.5 rounded-full bg-white"></span>
															Current page
														</span>
													{/if}
												</div>
											</TooltipPrimitive.Content>
										</TooltipPrimitive.Portal>
									{/if}
								</Tooltip.Root>
							</Sidebar.MenuItem>
						{/each}
					</Sidebar.Menu>
				</Sidebar.GroupContent>
			</Sidebar.Group>
		{/each}
	</Sidebar.Content>
	<Sidebar.Rail />
</Sidebar.Root>