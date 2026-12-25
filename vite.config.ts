import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths let the build run from a subfolder, such as GitHub Pages.
  base: './',
  plugins: [react()],
});
