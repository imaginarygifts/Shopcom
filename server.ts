import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { db } from './server/db.ts';
import { createNodeSqliteAdapter, type RuntimeEnv } from './server/sql.ts';
import { createLocalMediaStore } from './server/local-media.ts';
import { handleApiRequest } from './server/api.ts';

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function startServer() {
  const app = express();
  const sqlDb = createNodeSqliteAdapter(db);
  const mediaStore = createLocalMediaStore();
  const env = process.env as unknown as RuntimeEnv;

  app.use(['/api', '/media'], express.raw({ type: '*/*', limit: '8mb' }), async (req, res) => {
    try {
      const proto = req.protocol || 'http';
      const host = req.get('host') || 'localhost:3000';
      const fullUrl = `${proto}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (typeof val === 'string') {
          headers.set(key, val);
        } else if (Array.isArray(val)) {
          headers.set(key, val.join(', '));
        }
      }

      const body =
        req.method === 'GET' || req.method === 'HEAD'
          ? undefined
          : Buffer.isBuffer(req.body) && req.body.length > 0
            ? new Uint8Array(req.body)
            : undefined;

      const webRequest = new Request(fullUrl, {
        method: req.method,
        headers,
        body,
      });

      const webResponse = await handleApiRequest(webRequest, {
        db: sqlDb,
        media: mediaStore,
        env,
        runtime: 'node-sqlite',
      });

      res.status(webResponse.status);
      webResponse.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'transfer-encoding') {
          res.setHeader(key, value);
        }
      });
      const out = Buffer.from(await webResponse.arrayBuffer());
      res.send(out);
    } catch (err) {
      console.error('Unhandled API error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error.' });
      }
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(getArg('--port') || process.env.PORT || 3000);
  const host = getArg('--host') || '0.0.0.0';
  const server = app.listen(port, host, () => {
    console.log(`ShopCom SaaS server listening on http://${host}:${port}`);
  });

  server.on('error', (err) => {
    console.error('HTTP server error:', err);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start ShopCom server:', err);
  process.exit(1);
});
