import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  root: path.join(__dirname, 'frontend'),
  envDir: __dirname,
  publicDir: path.join(__dirname, 'frontend', 'public'),
  plugins: [react()],
  css: {
    postcss: path.join(__dirname, 'postcss.config.js'),
  },
  build: {
    outDir: path.join(__dirname, 'dist'),
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/,
            },
            {
              name: 'd3-vendor',
              test: /node_modules[\\/]d3-[^\\/]+[\\/]/,
            },
            {
              name: 'charts-vendor',
              test: /node_modules[\\/](recharts|victory-)[\\/]/,
            },
            {
              name: 'utils-vendor',
              test: /node_modules[\\/](axios|lucide-react|react-markdown|remark-|unified|mdast-|micromark)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: 'all',
  },
});
