import { defineConfig } from 'vite';

export default defineConfig({
  // Sin <script> en línea ni eval: el build debe servirse bajo script-src 'self' (spike S1).
  build: { target: 'es2022', sourcemap: false },
  server: { port: 5173 },
});
