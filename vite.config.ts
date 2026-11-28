import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      // Dos apps en el mismo proyecto: gestión (index.html) y familias (familias.html).
      input: { gestion: 'index.html', familias: 'familias.html' },
    },
  },
})
