import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Replaces Create React App (react-scripts). Kept compatible with the old setup:
// - REACT_APP_* variables still work through process.env.REACT_APP_* (from .env
//   files or from the environment, e.g. the Docker build arg REACT_APP_GOOGLE_KEY).
// - The production build still goes to build/ (the edge Dockerfile copies it).
// - The dev server proxies /api to Site Service like src/setupProxy.js did.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "REACT_APP_");
  const define = {};
  for (const name of ["REACT_APP_BRAND", "REACT_APP_GOOGLE_KEY"]) {
    // Unset stays undefined, as it was under react-scripts.
    define[`process.env.${name}`] = env[name] === undefined ? "undefined" : JSON.stringify(env[name]);
  }

  return {
    plugins: [react()],
    envPrefix: ["VITE_", "REACT_APP_"],
    define,
    build: {
      outDir: "build",
      emptyOutDir: true,
      chunkSizeWarningLimit: 4000,
    },
    server: {
      port: Number(process.env.PORT) || 3001,
      strictPort: true,
      proxy: {
        "/api": {
          target: process.env.API_PROXY_TARGET || "http://127.0.0.1:8080",
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      port: Number(process.env.PORT) || 3001,
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/setupTests.js"],
      css: false,
    },
  };
});
