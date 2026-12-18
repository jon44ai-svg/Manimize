import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// React 19 for M0 (see docs/DECISIONS.md). The reversible seam for a future
// Redact swap is resolve.alias here + tsconfig paths — app code imports only
// "react" / "react-dom/client", never framework internals.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  preview: { port: 4173 },
});
