// svelte.config.js
import adapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// Sabify's origin (scheme + host only, no path or trailing slash). Replace with the real one.
const SABIFY_ORIGIN = 'https://sabify.vercel.app';

// Vite HMR websocket etc. Not sent in production builds.
const isDev = process.env.NODE_ENV !== 'production';

const OSM_TILES = [
	'https://a.tile.openstreetmap.org',
	'https://b.tile.openstreetmap.org',
	'https://c.tile.openstreetmap.org'
];

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	compilerOptions: {
		runes: ({ filename }) =>
			filename.split(/[/\\]/).includes('node_modules') ? undefined : true
	},

	onwarn(warning, handler) {
		const suppress = new Set([
			'css_unused_selector',
			'state_referenced_locally',
			'a11y_click_events_have_key_events',
			'a11y_no_static_element_interactions',
			'a11y_interactive_supports_focus',
			'a11y_autofocus',
			'a11y_label_has_associated_control',
			'a11y_invalid_attribute',
			'svelte_component_deprecated',
			'non_reactive_update'
		]);

		if (suppress.has(warning.code)) return;

		handler(warning);
	},

	kit: {
		adapter: adapter(),

		alias: {
			$jobs: 'src/jobs',

			$components: 'src/lib/components',
			$ui: 'src/lib/components/ui',
			$utils: 'src/lib/utils',
			$hooks: 'src/lib/hooks',
			$server: 'src/lib/server',
			$stores: 'src/lib/stores',
			$types: 'src/lib/types',
			$schemas: 'src/lib/schemas',
			$actions: 'src/lib/actions',
			$constants: 'src/lib/constants',
			$config: 'src/lib/config',
			$services: 'src/lib/services',
			$db: 'src/lib/db',
			$auth: 'src/lib/auth',
			$features: 'src/lib/features',
			$api: 'src/lib/api',
			$routes: 'src/lib/routes',
			$errors: 'src/lib/errors',
			$data: 'src/lib/data',
			$security: 'src/lib/security',
			$ai: 'src/lib/server/ai'
		},

		csp: {
			mode: 'auto', // nonces for server-rendered pages, hashes for prerendered ones
			directives: {
				'default-src': ['self'],
				// No 'unsafe-inline': SvelteKit adds a nonce to its own inline scripts.
				'script-src': ['self', 'https://cdn.jsdelivr.net'],
				'worker-src': ['self', 'blob:'],
				'style-src': [
					'self',
					'unsafe-inline', // Svelte transitions / style: directives
					'https://fonts.googleapis.com',
					'https://unpkg.com'
				],
				'font-src': ['self', 'https://fonts.gstatic.com'],
				'img-src': [
					'self',
					'data:',
					'blob:',
					SABIFY_ORIGIN, // files and images now stored by Sabify; remove if AttendX never shows them
					'https://res.cloudinary.com',
					...OSM_TILES,
					'https://unpkg.com'
				],
				'media-src': ['self', 'blob:'],
				'connect-src': [
					'self',
					'https://fonts.gstatic.com',
					...OSM_TILES,
					'https://apinigeria.vercel.app',
					...(isDev ? ['ws://localhost:2605', 'wss://localhost:2605'] : [])
				],
				// Add SABIFY_ORIGIN here only if AttendX embeds Sabify files in an <iframe>
				// (and add AttendX's origin to FRAMING_CLIENT_ORIGINS in Sabify).
				'frame-src': ['self', 'https://docs.google.com'],
				'object-src': ['none'],
				'base-uri': ['self'],
				// "Sign in with Sabify" forms: the redirect to Sabify must be allowed.
				'form-action': ['self', SABIFY_ORIGIN],
				'frame-ancestors': ['none'],
				...(isDev ? {} : { 'upgrade-insecure-requests': true })
			}
		}
	}
};

export default config;