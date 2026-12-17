import { defineConfig } from 'vite';

// One codebase, two static targets:
//   --mode github      -> dist/github      (ad-free, SDK-free; friend sharing on GitHub Pages)
//   --mode crazygames  -> dist/crazygames  (Basic Launch ZIP; SDK-free no-op adapter)
// base './' keeps every asset URL relative, so the build works at the domain
// root, under /legends-clash/ on GitHub Pages, and inside the CrazyGames iframe.
export default defineConfig(({ mode }) => ({
  base: './',
  define: {
    'import.meta.env.VITE_PLATFORM': JSON.stringify(mode === 'crazygames' ? 'crazygames' : 'standalone'),
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    reportCompressedSize: true,
  },
  server: { host: true },
  preview: { host: true },
}));
