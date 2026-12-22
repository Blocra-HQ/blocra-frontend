import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  // The app calls its own /api (and /uploads). In development Vite forwards
  // them to the backend, so the session cookie is first-party exactly as in
  // production, where vercel.json rewrites them to the API host.
  const env = loadEnv(mode, process.cwd(), '');
  const backend = env.BACKEND_PROXY_TARGET || env.VITE_BACKEND_URL || 'http://127.0.0.1:5000';
  const proxy = {
    '/api': { target: backend, changeOrigin: false, xfwd: true },
    '/uploads': { target: backend, changeOrigin: false },
  };
  if (command === 'build' && process.env.VERCEL) {
    console.log('Vercel build: /api is rewritten to the backend by vercel.json');
  }

  const config = {
    server: {
      host: "::",
      port: 8080,
      proxy,
    },
    preview: {
      port: 8080,
      proxy,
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

  return config;
});