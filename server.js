import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import app from './server/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.join(__dirname, 'frontend', 'dist');

  if (!isProd) {
    const frontendRequire = createRequire(path.join(__dirname, 'frontend', 'package.json'));
    const viteEntry = frontendRequire.resolve('vite');
    const { createServer: createViteServer } = await import(pathToFileURL(viteEntry).href);
    const vite = await createViteServer({
      root: path.join(__dirname, 'frontend'),
      server: {
        middlewareMode: true,
        allowedHosts: 'all',
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`PlaceMentor AI server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
