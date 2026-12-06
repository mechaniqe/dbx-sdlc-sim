// Builds src/app.html and its modules into one offline file: dist/SDLC_Single_Player_v<VERSION>.html
// (scripts, styles, config and sprites inlined by vite-plugin-singlefile). `python tools/build.py`
// runs this build.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim();

export default defineConfig({
  root: 'src',
  publicDir: false,
  build: {
    outDir: '../dist',
    emptyOutDir: false, // dist/ keeps builds of earlier versions
    target: 'es2022',
    minify: false, // keep the delivered file readable
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    rollupOptions: { input: fileURLToPath(new URL('./src/app.html', import.meta.url)) },
  },
  plugins: [viteSingleFile({ outputFileName: `SDLC_Single_Player_v${version}.html` })],
});
