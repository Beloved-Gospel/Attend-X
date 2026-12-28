// src/lib/components/dashboard/index.ts

// Components
export { default as AppSidebar } from './app-sidebar.svelte';
export { default as Topbar } from './topbar.svelte';
export { default as SessionClock } from './session-clock.svelte';
export { default as PagePlaceholder } from './page-placeholder.svelte';
export { default as StatCard } from './stat-card.svelte';

// Types & Config
export type { NavItem, NavSection, Role } from './nav-config';
export { navByRole, roleLabel } from './nav-config';