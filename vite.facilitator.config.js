// Builds the facilitator console (src/facilitator.html) into one file:
// dist/facilitator/facilitator.html, which the session server serves at `/` (server/README.md).
// Separate from vite.config.js, whose single-file build is the game.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: 'src',
  publicDir: false,
  build: {
    outDir: '../dist/facilitator',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    rollupOptions: { input: fileURLToPath(new URL('./src/facilitator.html', import.meta.url)) },
  },
  plugins: [viteSingleFile()],
});
