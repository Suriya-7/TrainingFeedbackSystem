import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // Development only (npm run dev): forward /api calls to the backend, so the
    // website can call "/api" exactly like it does when hosted on the server.
    proxy: { "/api": "http://localhost:5000" },
  },
});
