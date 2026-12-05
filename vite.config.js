import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fetchDeezerRelatedArtists } from './api/related.js'

function localRelatedArtistsMiddleware() {
  return {
    name: 'octav-local-related-api',
    configureServer(server) {
      server.middlewares.use('/api/related', async (req, res, next) => {
        try {
          const parsed = new URL(req.url || '/', 'http://localhost');
          const artist = String(parsed.searchParams.get('artist') || '').trim();
          const limit = Math.min(12, Math.max(1, Number(parsed.searchParams.get('limit') || 8)));
          res.setHeader('Content-Type', 'application/json');
          if (!artist) {
            res.statusCode = 400;
            res.end(JSON.stringify({ success: false, relatedArtists: [] }));
            return;
          }
          const relatedArtists = await fetchDeezerRelatedArtists(artist, limit);
          res.statusCode = 200;
          res.end(JSON.stringify({ success: relatedArtists.length > 0, artist, relatedArtists }));
        } catch {
          next();
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    localRelatedArtistsMiddleware(),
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

