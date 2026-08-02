import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // OneDrive-synced folders often swallow native FS events, so poll instead
    // to keep hot-reload reliable.
    watch: { usePolling: true, interval: 300 },
  },
});
