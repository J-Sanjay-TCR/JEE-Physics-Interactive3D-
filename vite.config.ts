import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.json',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'JEE 3D Physics Lab',
          short_name: 'Physics 3D',
          description:
            'Interactive 3D physics visualization, real-time mechanics, electromagnetism & optics simulations, dynamic equation solvers, and practice questions for JEE Main & JEE Advanced.',
          theme_color: '#030712',
          background_color: '#030611',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,svg,png}'],
          globIgnores: ['**/vendor-rapier*.js', '**/Screenshot_*', '**/*.map'],
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/__aistudio_internal_control_plane\//],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/vendor-rapier.*\.js$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'physics-wasm-cache',
                expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      target: 'es2022',
      sourcemap: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 3500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('@dimforge/rapier3d-compat')) return 'vendor-rapier';
              if (id.includes('/three/')) return 'vendor-three';
              if (id.includes('/d3') || id.includes('/recharts/')) return 'vendor-charts';
              if (id.includes('/jspdf/') || id.includes('/html2canvas/') || id.includes('/dompurify/')) return 'vendor-pdf';
              if (id.includes('/katex/')) return 'vendor-math';
              if (id.includes('/lucide-react/')) return 'vendor-icons';
              if (id.includes('/@google/genai/')) return 'vendor-ai';
              if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/motion/') || id.includes('/framer-motion/')) {
                return 'vendor-react';
              }
            }
            if (id.includes('/src/data/')) return 'app-data';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
