import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  // A hosted build without a backend URL would ship a site that can't load
  // any data: stop the Vercel build instead.
  if (command === 'build' && process.env.VERCEL) {
    const backend = loadEnv(mode, process.cwd(), 'VITE_').VITE_BACKEND_URL ?? '';
    if (!/^https:\/\/[^/]+/.test(backend) || backend.endsWith('/') || backend.endsWith('/api')) {
      throw new Error(
        `VITE_BACKEND_URL must be the backend's https URL without /api or a trailing slash ` +
        `(e.g. https://blocra-api.onrender.com); got "${backend}". Set it in the Vercel project's Environment Variables.`,
      );
    }
  }

  const config = {
    server: {
      host: "::",
      port: 8080
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src")
      }
    },
    build: {
      sourcemap: mode === 'development',
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-core': ['react', 'react-dom', 'react-router-dom']
          }
        }
      }
    },
    define: {
      'global': 'globalThis'
    }
  };

  if (mode === 'development') {
    config.plugins.push(componentTagger());
  }

  return config;
});