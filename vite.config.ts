/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { tesseractAssets } from './vite/tesseractAssets';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    tesseractAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'For Worship',
        short_name: 'For Worship',
        description: 'Пісні з акордами, тюнер і метроном для гітариста групи прославлення',
        lang: 'uk',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#06070a',
        theme_color: '#06070a',
        start_url: '.',
        scope: '.',
        // Android: виділити текст у браузері → «Поділитися» → For Worship.
        share_target: {
          action: './',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
        // Усі розміри окремо, щоб ярлик Windows (.ico 16–256) був точно як іконка.
        icons: [
          ...[16, 32, 48, 64, 96, 128, 192, 256, 512].map((s) => ({
            src: `icons/icon-${s}.png`,
            sizes: `${s}x${s}`,
            type: 'image/png',
          })),
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}', 'tesseract/**/*.{js,gz}'],
        // Userscript для SongSelect: не кешувати стару версію й не підміняти його на index.html при відкритті.
        globIgnores: ['**/*.user.js'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\.user\.js$/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'generativelanguage.googleapis.com',
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    globals: true,
  },
});
