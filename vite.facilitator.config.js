// Builds the facilitator console (src/facilitator.html) into one file,
// dist/facilitator/facilitator.html, which the session server serves at `/`; with
// `--mode projector`, the projector page (src/projector.html) into dist/projector/projector.html,
// served at `/projector` (server/README.md). `npm run build:facilitator` builds both.
// Separate from vite.config.js, whose single-file build is the game.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const page = mode === 'projector' ? 'projector' : 'facilitator';
  return {
    root: 'src',
    publicDir: false,
    build: {
      outDir: `../dist/${page}`,
      emptyOutDir: true,
      target: 'es2022',
      minify: false,
      modulePreload: { polyfill: false },
      reportCompressedSize: false,
      rollupOptions: { input: fileURLToPath(new URL(`./src/${page}.html`, import.meta.url)) },
    },
    plugins: [viteSingleFile()],
  };
});
