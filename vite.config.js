import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "path";
import fs from "fs";

function cspProduccion() {
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, "vercel.json"), "utf-8"));
  const cabecera = config.headers
    .flatMap((regla) => regla.headers)
    .find((h) => h.key === "Content-Security-Policy");
  // En local se permite además la API de desarrollo.
  return cabecera.value.replace("connect-src 'self'", "connect-src 'self' http://localhost:3000");
}

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },

  server: {
    port: 5173,
  },

  // `npm run preview` sirve el build con la misma CSP de producción (vercel.json)
  // para detectar a tiempo estilos o scripts que la política bloquearía.
  preview: {
    headers: {
      "Content-Security-Policy": cspProduccion(),
    },
  },
});
