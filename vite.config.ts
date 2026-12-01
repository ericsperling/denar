import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// base './' = relative Pfade, damit die App unter
// https://<name>.github.io/denar/ (GitHub Pages) genauso läuft wie lokal.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    // PWA: Manifest (Home-Bildschirm) + Service Worker (offline).
    // Der Service Worker speichert alle Dateien der App vor – danach startet sie ohne Netz.
    VitePWA({
      registerType: 'autoUpdate', // neue Version wird beim nächsten Öffnen still übernommen
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'DENAR',
        short_name: 'DENAR',
        description: 'Persönliche Finanzen – Einnahmen, Ausgaben, Konten, Schulden, Sparziele.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0a0a0b',
        theme_color: '#0a0a0b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        // Hash-Router: jede Adresse lädt index.html
        navigateFallback: 'index.html',
      },
    }),
  ],
  server: { port: 5180, host: true },
})
