import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)/, priority: 30 },
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase/, priority: 25 },
            { name: 'vendor-motion', test: /node_modules[\\/]motion/, priority: 20 },
          ],
        },
      },
    },
  },
})

