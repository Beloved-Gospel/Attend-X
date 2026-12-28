// vite.config.ts
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { SvelteKitPWA } from '@vite-pwa/sveltekit';


export default defineConfig(() => {
  return {
    plugins: [
      tailwindcss(),
      sveltekit(),
      basicSsl(),
       SvelteKitPWA({
        // The service worker file SvelteKit PWA generates.
        filename: 'service-worker.js',

        // Automatically register and update the service worker.
        registerType: 'autoUpdate',

        // Automatically inject the registration.
        injectRegister: 'auto',

        manifest: {
          name: 'AttendX',
          short_name: 'AttendX',
          description: 'Semper Praesens',
          theme_color: '#000000',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: '/',
          icons: [
            {
              src: '/icons/icon-72.png',
              sizes: '72x72',
              type: 'image/png',
            },
            {
              src: '/icons/icon-96.png',
              sizes: '96x96',
              type: 'image/png',
            },
            {
              src: '/icons/icon-128.png',
              sizes: '128x128',
              type: 'image/png',
            },
            {
              src: '/icons/icon-144.png',
              sizes: '144x144',
              type: 'image/png',
            },
            {
              src: '/icons/icon-180.png',
              sizes: '180x180',
              type: 'image/png',
            },
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/icons/icon-384.png',
              sizes: '384x384',
              type: 'image/png',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
          ],
           screenshots: [
            {
              src: '/screenshots/desktop-wide.png',
              sizes: '1280x800',
              type: 'image/png',
              form_factor: 'wide',
              label: 'AttendX on desktop',
            },
            {
              src: '/screenshots/mobile-narrow.png',
              sizes: '750x1334',
              type: 'image/png',
              label: 'AttendX on mobile',
            },
          ],
        },
      }),
    ],

    server: {
      host: '0.0.0.0',
      port: 1211,
      https: true,
      proxy: {
        '/ws': {
          target: 'ws://localhost:1213',
          ws: true,
        },
      },
    },

    optimizeDeps: {
      exclude: [''
      ],
    },

    ssr: {
      external: [
        'pg',
        'ws',
        'crypto',
        '@node-rs/argon2',
        '@vladmandic/human',
        '@tensorflow/tfjs-backend-wasm',
        'canvas',
        'sharp'
      ],
    },

    define: {
      'process.env': {},
      'global': 'globalThis',
    },

    build: {
      commonjsOptions: {
        transformMixedEsModules: true,
        exclude: [''],
      },
      rollupOptions: {
        external: [''],
      },
    },
  };
});