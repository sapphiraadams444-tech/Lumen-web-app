import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
  },
  server: {
    host: true, // lets you open the dev server from a phone on the same Wi-Fi
  },
});
