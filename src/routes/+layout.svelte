<!-- src/routes/+layout.svelte -->
<script lang="ts">
    import '../app.css';
    import type { Snippet } from 'svelte';
	import favicon from '$lib/assets/favicon.ico';
    import { ModeWatcher } from 'mode-watcher';
    import { Toaster } from '$lib/components/ui/sonner';

    let { children }: { children: Snippet } = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />

  <!-- Open Graph -->
  <meta property="og:type"         content="website" />
  <meta property="og:site_name"    content="AttendX" />
  <meta property="og:title"        content="AttendX — Smart Attendance for Nigerian Universities" />
  <meta property="og:description"  content="Effortless lecture attendance tracking for students and lecturers. Powered by Sabify SSO." />
  <meta property="og:image"        content="https://attendxii.vercel.app/og-image.png" />
  <meta property="og:image:width"  content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url"          content="https://attendxii.vercel.app" />

  <!-- Twitter / X card -->
  <meta name="twitter:card"        content="summary_large_image" />
  <meta name="twitter:title"       content="AttendX — Smart Attendance for Nigerian Universities" />
  <meta name="twitter:description" content="Effortless lecture attendance tracking for students and lecturers. Powered by Sabify SSO." />
  <meta name="twitter:image"       content="https://attendxii.vercel.app/og-image.png" />
</svelte:head>

<ModeWatcher />
<Toaster richColors position="top-right" />

{@render children()}