import { defineConfig } from 'vite';
import { languagePages } from './tools/pages.ts';

export default defineConfig({
  // Relative addresses, so the built page also works in a subfolder such as GitHub Pages.
  base: './',
  // No routes: an address that does not exist is an error, not the start page.
  appType: 'mpa',
  plugins: [languagePages()],
  build: {
    target: 'es2022',
    // The program is one piece on purpose. It is needed as a whole before the first picture.
    chunkSizeWarningLimit: 3000,
  },
});
