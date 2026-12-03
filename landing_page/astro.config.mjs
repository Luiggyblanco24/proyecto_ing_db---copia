import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  vite: {
    // El servidor solo permite ejecutar scripts cargados desde el propio sitio.
    build: { assetsInlineLimit: (file) => /\.m?js$/i.test(file) ? false : undefined },
    plugins: [tailwindcss()],
    server: { proxy: { '/api/auth': 'http://127.0.0.1:3000', '/api/chatbot/visitante': 'http://127.0.0.1:3000' } },
  },
});
