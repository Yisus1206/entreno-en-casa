import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' permite publicar la app en cualquier subcarpeta (por ejemplo GitHub Pages).
export default defineConfig({
  base: './',
  // La carpeta del proyecto tiene tildes y espacios: revisar cambios por sondeo es más confiable.
  server: { watch: { usePolling: true, interval: 300 } },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icono.svg'],
      manifest: {
        name: 'Entreno en casa',
        short_name: 'Entreno',
        description: 'Rutina guiada, registro de series y comidas.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0e1116',
        theme_color: '#0e1116',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'],
        navigateFallback: 'index.html'
      }
    })
  ]
});
