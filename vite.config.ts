import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  // On Vercel: a malformed backend URL stops the build. A missing one only
  // warns, so the site can go up before the backend; it then shows a
  // "backend not connected" notice until VITE_BACKEND_URL is set.
  if (command === 'build' && process.env.VERCEL) {
    const backend = loadEnv(mode, process.cwd(), 'VITE_').VITE_BACKEND_URL ?? '';
    if (!backend) {
      console.warn(
        '\n⚠ VITE_BACKEND_URL is not set: the site will build, but it cannot load data until you set it ' +
        "(Vercel → Project → Settings → Environment Variables) and redeploy.\n",
      );
    } else if (!/^https:\/\/[^/]+/.test(backend) || backend.endsWith('/') || backend.endsWith('/api')) {
      throw new Error(
        `VITE_BACKEND_URL must be the backend's https URL without /api or a trailing slash ` +
        `(e.g. https://blocra-api.onrender.com); got "${backend}".`,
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