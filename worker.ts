import {
  createD1Adapter,
  createR2MediaStore,
  type D1DatabaseLike,
  type R2BucketLike,
  type RuntimeEnv,
} from './server/sql.ts';
import { handleApiRequest } from './server/api.ts';
import { ensureD1Schema } from './server/d1-migrate.ts';

export interface CloudflareAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv extends RuntimeEnv {
  DB: D1DatabaseLike;
  ASSETS?: R2BucketLike;
  STATIC_ASSETS?: CloudflareAssetsBinding;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
      const db = createD1Adapter(env.DB);
      await ensureD1Schema(db);
      const media = env.ASSETS ? createR2MediaStore(env.ASSETS) : undefined;
      return handleApiRequest(request, {
        db,
        media,
        env,
        runtime: 'cloudflare-worker',
      });
    }

    // Serve SPA assets for shopcom.in AND wildcard *.shopcom.in (e.g. sellfix.shopcom.in) or custom domains.
    // The SPA calls GET /api/public/resolve-host on boot so the browser renders that tenant's live website directly!
    if (env.STATIC_ASSETS) {
      return env.STATIC_ASSETS.fetch(request);
    }

    return new Response('ShopCom static assets binding not configured.', { status: 404 });
  },
};
