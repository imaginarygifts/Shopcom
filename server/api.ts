import type { MediaStore, RuntimeEnv, SqlDb } from './sql.ts';
import {
  authenticateHeader,
  claimOwnerPasscode,
  createSessionToken,
  getOwnerPasscodeStatus,
  hashPassword,
  normalizePhone,
  randomDigits,
  randomId,
  randomOtpCode,
  verifyOwnerPasscode,
  verifyPassword,
  type TokenPayload,
} from './auth.ts';
import {
  buildStarterTemplateZip,
  decodeBase64ToBytes,
  extractIndexHtmlFromZip,
  validateAndInspectTemplateZip,
} from './templates.ts';

export interface ApiContext {
  db: SqlDb;
  media?: MediaStore;
  env: RuntimeEnv;
  runtime: 'node-sqlite' | 'cloudflare-worker';
}

const RESERVED_SUBDOMAINS = new Set([
  'www', 'admin', 'api', 'app', 'mail', 'smtp', 'ftp', 'cdn', 'assets',
  'portal', 'dashboard', 'login', 'signup', 'billing', 'support', 'help',
  'status', 'blog', 'docs', 'shopcom', 'root', 'system', 'staging', 'dev',
]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}

function matchPattern(pattern: string, pathname: string): Record<string, string> | null {
  const pParts = pattern.split('/').filter(Boolean);
  const uParts = pathname.split('/').filter(Boolean);
  if (pParts.length !== uParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pParts.length; i++) {
    const seg = pParts[i];
    if (seg.startsWith(':')) {
      params[seg.slice(1)] = decodeURIComponent(uParts[i]);
    } else if (seg !== uParts[i]) {
      return null;
    }
  }
  return params;
}

export function cleanSubdomain(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

const ALLOWED_LOGO_TYPES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

function sanitizeLogoUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/media/') || value.startsWith('/src/assets/') || value.startsWith('/assets/')) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeVideoUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/media/')) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function mapTemplateRow(row: Record<string, unknown>, linkedProductCount = 0) {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category || 'ecommerce'),
    description: String(row.description || ''),
    version: String(row.version || '1.0.0'),
    previewImageUrl: String(row.preview_image_url || ''),
    engine: String(row.engine || 'zip_static') === 'builtin_ecommerce' ? 'builtin_ecommerce' : 'zip_static',
    zipMediaKey: String(row.zip_media_key || ''),
    zipSizeBytes: Number(row.zip_size_bytes || 0),
    fileCount: Number(row.file_count || 0),
    manifest: parseJsonSafe<Record<string, unknown>>(row.manifest_json, {}),
    isActive: Boolean(row.is_active),
    linkedProductCount,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapProductRow(row: Record<string, unknown>, templateMap?: Map<string, Record<string, unknown>>) {
  const tplId = row.template_id ? String(row.template_id) : null;
  const tpl = tplId && templateMap ? templateMap.get(tplId) : undefined;
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category || 'website'),
    tagline: String(row.tagline || ''),
    description: String(row.description || ''),
    images: parseJsonSafe<string[]>(row.images_json, []),
    videos: parseJsonSafe<Array<{ id: string; title: string; url: string; thumbnailUrl?: string }>>(row.videos_json, []),
    features: parseJsonSafe<string[]>(row.features_json, []),
    templateId: tplId,
    templateSlug: tpl ? String(tpl.slug) : row.template_slug ? String(row.template_slug) : null,
    templateName: tpl ? String(tpl.name) : row.template_name ? String(row.template_name) : null,
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order || 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPlanRow(p: Record<string, unknown>) {
  const productId = String(p.product_id || p.product_type || 'simple_catalogue');
  return {
    id: String(p.id),
    productId,
    name: String(p.name),
    productType: String(p.product_type || productId),
    audience: String(p.audience || ''),
    tagline: String(p.tagline || ''),
    firstYearPrice: Number(p.first_year_price),
    renewalPrice: Number(p.renewal_price),
    storageLimitMb: Number(p.storage_limit_mb),
    trafficLimitGb: Number(p.traffic_limit_gb),
    trialDays: Number(p.trial_days || 10),
    features: parseJsonSafe<string[]>(p.features_json, []),
    isActive: Boolean(p.is_active),
    sortOrder: Number(p.sort_order || 0),
  };
}

async function saveLogoDataUrl(
  dataUrl: string | undefined,
  folderKey: string,
  media: MediaStore | undefined
): Promise<string | null> {
  if (!dataUrl || !media) return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const contentType = match[1];
  const ext = ALLOWED_LOGO_TYPES.get(contentType);
  if (!ext) return null;
  const bin = atob(match[2]);
  if (bin.length === 0 || bin.length > 2 * 1024 * 1024) return null;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const key = `clients/${folderKey}/img_${Date.now()}_${randomDigits(100, 999)}.${ext}`;
  await media.put(key, bytes, contentType);
  return `/media/${key}`;
}

function isWhatsappConfigured(env: RuntimeEnv): boolean {
  return Boolean((env.WHATSAPP_PHONE_NUMBER_ID || '').trim() && (env.WHATSAPP_ACCESS_TOKEN || '').trim());
}

function isRazorpayConfigured(env: RuntimeEnv): boolean {
  return Boolean((env.RAZORPAY_KEY_ID || '').trim() && (env.RAZORPAY_KEY_SECRET || '').trim());
}

function isShiprocketConfigured(env: RuntimeEnv): boolean {
  return Boolean((env.SHIPROCKET_EMAIL || '').trim() && (env.SHIPROCKET_PASSWORD || '').trim());
}

async function getPlatformSettings(db: SqlDb, env: RuntimeEnv) {
  const rows = await db.all<{ key: string; value: string }>('SELECT key, value FROM system_config');
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    razorpayPlatformFeePercent: Number(map.get('razorpay_platform_fee_percent') ?? '2.5'),
    shiprocketMarkupPercent: Number(map.get('shiprocket_markup_percent') ?? '5'),
    whatsappMessageRateInr: Number(map.get('whatsapp_message_rate_inr') ?? '0.85'),
    whatsappApiConfigured: isWhatsappConfigured(env),
    razorpayConfigured: isRazorpayConfigured(env),
    shiprocketConfigured: isShiprocketConfigured(env),
  };
}

function mapClientRow(row: Record<string, unknown>, secrets?: Record<string, unknown>) {
  const acct = String(row.bank_account_number || '');
  const masked = acct.length > 4 ? `${'*'.repeat(Math.max(4, acct.length - 4))}${acct.slice(-4)}` : acct;
  return {
    id: String(row.id),
    businessName: String(row.business_name),
    ownerName: String(row.owner_name),
    username: String(row.username),
    email: String(row.email),
    phone: String(row.phone),
    userId: row.user_id ? String(row.user_id) : null,
    planId: String(row.plan_id),
    productId: row.product_id ? String(row.product_id) : null,
    templateId: row.template_id ? String(row.template_id) : null,
    planName: row.plan_name ? String(row.plan_name) : undefined,
    productType: row.product_type ? String(row.product_type) : undefined,
    billingStatus: String(row.billing_status),
    trialEndsAt: row.trial_ends_at ? String(row.trial_ends_at) : null,
    planRenewsAt: row.plan_renews_at ? String(row.plan_renews_at) : null,
    createdAt: String(row.created_at),
    subdomain: String(row.subdomain),
    customDomain: row.custom_domain ? String(row.custom_domain) : null,
    domainStatus: String(row.domain_status),
    dnsVerifyToken: String(row.dns_verify_token || ''),
    storageUsedMb: Number(row.storage_used_mb),
    storageLimitMb: Number(row.storage_limit_mb),
    trafficUsedGb: Number(row.traffic_used_gb),
    trafficLimitGb: Number(row.traffic_limit_gb),
    walletBalance: Number(row.wallet_balance),
    allowShopcomRazorpay: Boolean(row.allow_shopcom_razorpay),
    allowShopcomShiprocket: Boolean(row.allow_shopcom_shiprocket),
    allowShopcomWhatsapp: Boolean(row.allow_shopcom_whatsapp),
    razorpayMode: String(row.razorpay_mode),
    shiprocketMode: String(row.shiprocket_mode),
    whatsappMode: String(row.whatsapp_mode),
    hasOwnRazorpay: Boolean(secrets?.razorpay_key_id && secrets?.razorpay_key_secret),
    hasOwnShiprocket: Boolean(secrets?.shiprocket_email && secrets?.shiprocket_password),
    hasOwnWhatsapp: Boolean(secrets?.whatsapp_phone_id && secrets?.whatsapp_access_token),
    storeTagline: String(row.store_tagline || ''),
    gstin: String(row.gstin || ''),
    businessAddress: String(row.business_address || ''),
    pickupAddress: String(row.pickup_address || ''),
    supportEmail: String(row.support_email || ''),
    supportPhone: String(row.support_phone || ''),
    bankAccountName: String(row.bank_account_name || ''),
    bankAccountNumberMasked: masked,
    bankIfsc: String(row.bank_ifsc || ''),
    upiId: String(row.upi_id || ''),
    logoUrl: String(row.logo_url || ''),
    frontendTheme: String(row.frontend_theme || 'light') === 'dark' ? 'dark' : 'light',
    announcementText: String(row.announcement_text || ''),
    aboutUs: String(row.about_us || ''),
    shippingPolicy: String(row.shipping_policy || ''),
    refundPolicy: String(row.refund_policy || ''),
    privacyPolicy: String(row.privacy_policy || ''),
    termsPolicy: String(row.terms_policy || ''),
    instagramUrl: String(row.instagram_url || ''),
    youtubeUrl: String(row.youtube_url || ''),
    facebookUrl: String(row.facebook_url || ''),
    codEnabled: row.cod_enabled === undefined ? true : Boolean(row.cod_enabled),
    advancePaymentEnabled: Boolean(row.advance_payment_enabled),
    shippingFlatFee: Number(row.shipping_flat_fee || 0),
    freeShippingAbove: Number(row.free_shipping_above ?? 999),
  };
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw === 'string' && raw.trim()) return JSON.parse(raw) as T;
    if (raw && typeof raw === 'object') return raw as T;
  } catch {
    // fallback
  }
  return fallback;
}

function canAccessClient(session: TokenPayload | null, clientId: string): boolean {
  if (!session) return false;
  if (session.role === 'owner') return true;
  return session.role === 'client' && session.clientId === clientId;
}

export async function handleApiRequest(request: Request, ctx: ApiContext): Promise<Response> {
  const { db, media, env, runtime } = ctx;
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  try {
    // Media serving (R2 or local)
    if (method === 'GET' && pathname.startsWith('/media/')) {
      if (!media) return json({ error: 'Media storage is not configured.' }, 503);
      const key = decodeURIComponent(pathname.slice('/media/'.length));
      if (!key || key.includes('..')) return json({ error: 'Invalid media key.' }, 400);
      const obj = await media.get(key);
      if (!obj) return json({ error: 'Media file not found.' }, 404);
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': obj.contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return json({
        ok: true,
        service: 'shopcom',
        runtime,
        mediaMode: media?.mode || 'none',
        timestamp: new Date().toISOString(),
      });
    }

    // Resolve real subdomain (e.g. sellfix.shopcom.in) or custom domain from Host header
    if (method === 'GET' && pathname === '/api/public/resolve-host') {
      const hostRaw = String(
        url.searchParams.get('host') || request.headers.get('x-forwarded-host') || request.headers.get('host') || ''
      )
        .split(',')[0]
        .trim()
        .toLowerCase()
        .replace(/:\d+$/, '');

      if (!hostRaw || hostRaw === 'localhost' || hostRaw === '127.0.0.1' || hostRaw.endsWith('.run.app') || hostRaw.endsWith('.workers.dev')) {
        return json({ mode: 'platform', host: hostRaw });
      }
      if (hostRaw === 'shopcom.in' || hostRaw === 'www.shopcom.in') {
        return json({ mode: 'platform', host: hostRaw });
      }
      if (hostRaw.endsWith('.shopcom.in')) {
        const sub = hostRaw.slice(0, -'.shopcom.in'.length);
        if (sub && !RESERVED_SUBDOMAINS.has(sub) && !sub.includes('.')) {
          const c = await db.get<{ subdomain: string; business_name: string }>(
            'SELECT subdomain, business_name FROM clients WHERE subdomain = ?',
            sub
          );
          if (c) {
            return json({ mode: 'tenant', host: hostRaw, subdomain: c.subdomain, businessName: c.business_name });
          }
          return json({ mode: 'not_found', host: hostRaw, subdomain: sub });
        }
        return json({ mode: 'platform', host: hostRaw });
      }
      const byDomain = await db.get<{ subdomain: string; business_name: string }>(
        'SELECT subdomain, business_name FROM clients WHERE lower(custom_domain) = ? OR lower(custom_domain) = ?',
        hostRaw,
        hostRaw.replace(/^www\./, '')
      );
      if (byDomain) {
        return json({ mode: 'tenant', host: hostRaw, subdomain: byDomain.subdomain, businessName: byDomain.business_name });
      }
      return json({ mode: 'platform', host: hostRaw });
    }

    // Public catalog (Dynamic Products, linked Plans, Templates, Offers)
    if (method === 'GET' && pathname === '/api/public/catalog') {
      const templateRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM website_templates WHERE is_active = 1 ORDER BY created_at ASC'
      );
      const templateMap = new Map(templateRows.map((t) => [String(t.id), t]));
      const productRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC'
      );
      const products = productRows.map((p) => mapProductRow(p, templateMap));
      const planRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM plans WHERE is_active = 1 ORDER BY sort_order ASC'
      );
      const plans = planRows.map(mapPlanRow);
      const templates = templateRows.map((t) =>
        mapTemplateRow(t, products.filter((p) => p.templateId === String(t.id)).length)
      );

      const offerRows = await db.all<Record<string, unknown>>('SELECT * FROM offers WHERE is_active = 1');
      const offers = offerRows.map((o) => ({
        id: String(o.id),
        code: String(o.code),
        title: String(o.title),
        discountType: String(o.discount_type),
        discountValue: Number(o.discount_value),
        applicablePlanId: o.applicable_plan_id ? String(o.applicable_plan_id) : null,
        isActive: Boolean(o.is_active),
        validUntil: String(o.valid_until),
      }));

      return json({ products, plans, offers, templates, settings: await getPlatformSettings(db, env) });
    }

    // Public Template Live Preview metadata
    const tplPubParams = method === 'GET' ? matchPattern('/api/public/templates/:slug', pathname) : null;
    if (tplPubParams) {
      const tpl = await db.get<Record<string, unknown>>(
        'SELECT * FROM website_templates WHERE slug = ? OR id = ?',
        tplPubParams.slug,
        tplPubParams.slug
      );
      if (!tpl) return json({ error: 'Template not found.' }, 404);
      return json({ template: mapTemplateRow(tpl) });
    }

    // Public Template Sandboxed HTML Preview (served with strict CSP for uploaded ZIP templates)
    const tplHtmlParams = method === 'GET' ? matchPattern('/api/public/templates/:slug/preview-html', pathname) : null;
    if (tplHtmlParams) {
      const tpl = await db.get<Record<string, unknown>>(
        'SELECT * FROM website_templates WHERE slug = ? OR id = ?',
        tplHtmlParams.slug,
        tplHtmlParams.slug
      );
      if (!tpl) return json({ error: 'Template not found.' }, 404);
      if (String(tpl.zip_media_key || '') && media) {
        const obj = await media.get(String(tpl.zip_media_key));
        if (obj) {
          const html = await extractIndexHtmlFromZip(new Uint8Array(obj.body));
          if (html) {
            return new Response(html, {
              status: 200,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Content-Security-Policy': "default-src 'none'; img-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:; script-src 'unsafe-inline';",
                'X-Content-Type-Options': 'nosniff',
              },
            });
          }
        }
      }
      return new Response(
        '<!doctype html><html><body style="font-family:system-ui;padding:40px;text-align:center;"><h2>No index.html found in this template ZIP</h2><p>Upload a ZIP containing an index.html file at the root to preview it here.</p></body></html>',
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    // Download Template Code as real ZIP (Admin-authenticated)
    const tplDlParams = method === 'GET' ? matchPattern('/api/templates/:id/download', pathname) : null;
    if (tplDlParams) {
      const dlSession = await authenticateHeader(request.headers.get('authorization'), env);
      if (!dlSession || dlSession.role !== 'owner') {
        return json({ error: 'Admin authentication required to download template code.' }, 401);
      }
      const tpl = await db.get<Record<string, unknown>>('SELECT * FROM website_templates WHERE id = ?', tplDlParams.id);
      if (!tpl) return json({ error: 'Template not found.' }, 404);
      const safeName = cleanSubdomain(String(tpl.slug || tpl.name || 'template')) || 'template';
      if (String(tpl.zip_media_key || '') && media) {
        const obj = await media.get(String(tpl.zip_media_key));
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/zip',
              'Content-Disposition': `attachment; filename="${safeName}.zip"`,
            },
          });
        }
      }
      const builtBytes = await buildStarterTemplateZip({
        id: String(tpl.id),
        slug: String(tpl.slug),
        name: String(tpl.name),
        category: String(tpl.category || 'ecommerce'),
        description: String(tpl.description || ''),
        version: String(tpl.version || '1.0.0'),
        engine: String(tpl.engine || 'zip_static'),
        manifest: parseJsonSafe<Record<string, unknown>>(tpl.manifest_json, {}),
      });
      return new Response(builtBytes as unknown as BodyInit, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${safeName}.zip"`,
        },
      });
    }

    // Live subdomain availability checker
    if (method === 'GET' && pathname === '/api/public/check-subdomain') {
      const raw = String(url.searchParams.get('name') || '');
      const slug = cleanSubdomain(raw);
      if (slug.length < 3) {
        return json({
          subdomain: slug,
          fqdn: slug ? `${slug}.shopcom.in` : '',
          available: false,
          reason: 'Subdomain must be at least 3 letters or numbers.',
        });
      }
      if (RESERVED_SUBDOMAINS.has(slug)) {
        return json({
          subdomain: slug,
          fqdn: `${slug}.shopcom.in`,
          available: false,
          reason: 'This subdomain is reserved by ShopCom.',
        });
      }
      const existing = await db.get<{ id: string }>('SELECT id FROM clients WHERE subdomain = ?', slug);
      if (existing) {
        return json({
          subdomain: slug,
          fqdn: `${slug}.shopcom.in`,
          available: false,
          reason: 'Already registered by another business.',
        });
      }
      return json({
        subdomain: slug,
        fqdn: `${slug}.shopcom.in`,
        available: true,
        reason: `${slug}.shopcom.in is available!`,
      });
    }

    // Public enquiry
    if (method === 'POST' && pathname === '/api/public/enquiry') {
      const { name, phone, email, subject, message } = await readJson<Record<string, string>>(request);
      if (!name?.trim() || !phone?.trim() || !message?.trim()) {
        return json({ error: 'Name, phone, and message are required.' }, 400);
      }
      const enqId = randomId('enq');
      await db.run(
        'INSERT INTO enquiries (id, client_id, name, phone, email, subject, message, status, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)',
        enqId,
        name.trim(),
        normalizePhone(phone),
        (email || '').trim(),
        (subject || 'Website Setup Enquiry').trim(),
        message.trim(),
        'new',
        new Date().toISOString()
      );
      return json({ ok: true, id: enqId }, 201);
    }

    // Multi-tenant resolution endpoint (Full E-Commerce Storefront Template)
    const siteParams = method === 'GET' ? matchPattern('/api/sites/:subdomain', pathname) : null;
    if (siteParams) {
      const slug = cleanSubdomain(siteParams.subdomain);
      const client = await db.get<Record<string, unknown>>(
        'SELECT * FROM clients WHERE subdomain = ? OR custom_domain = ?',
        slug,
        siteParams.subdomain
      );
      if (!client) return json({ error: 'Storefront not found.' }, 404);
      if (client.billing_status === 'suspended' || client.billing_status === 'expired') {
        return json({ error: 'Website paused due to billing status.' }, 403);
      }
      const cid = String(client.id);
      const productRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM client_products WHERE client_id = ? AND is_published = 1 ORDER BY created_at DESC',
        cid
      );
      const products = productRows.map((p) => ({
        id: String(p.id),
        clientId: String(p.client_id),
        name: String(p.name),
        sku: String(p.sku),
        category: String(p.category),
        price: Number(p.price),
        compareAtPrice: Number(p.compare_at_price || 0),
        stock: Number(p.stock || 0),
        description: String(p.description || ''),
        imageUrl: String(p.image_url || ''),
        isPublished: Boolean(p.is_published),
        createdAt: String(p.created_at),
      }));
      const catRows = await db.all<Record<string, unknown>>(
        'SELECT name FROM client_categories WHERE client_id = ? ORDER BY sort_order ASC, name ASC',
        cid
      );
      const categories = Array.from(
        new Set([...catRows.map((c) => String(c.name)), ...products.map((p) => p.category)].filter(Boolean))
      );
      const tplRow = client.template_id
        ? await db.get<Record<string, unknown>>('SELECT id, slug, engine FROM website_templates WHERE id = ?', String(client.template_id))
        : undefined;
      const sectionRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM homepage_sections WHERE client_id = ? AND is_visible = 1 ORDER BY sort_order ASC',
        cid
      );
      const sections = sectionRows.map((s) => ({
        id: String(s.id),
        clientId: String(s.client_id),
        sectionType: String(s.section_type),
        title: String(s.title),
        subtitle: String(s.subtitle || ''),
        ctaLabel: String(s.cta_label || ''),
        config: parseJsonSafe(s.config_json, {}),
        isVisible: Boolean(s.is_visible),
        sortOrder: Number(s.sort_order),
      }));
      const couponRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM client_coupons WHERE client_id = ? AND is_active = 1 ORDER BY created_at DESC',
        cid
      );
      const coupons = couponRows.map((c) => ({
        id: String(c.id),
        clientId: String(c.client_id),
        code: String(c.code),
        title: String(c.title),
        discountType: String(c.discount_type) === 'flat' ? 'flat' : 'percent',
        discountValue: Number(c.discount_value),
        minOrderAmount: Number(c.min_order_amount || 0),
        isActive: Boolean(c.is_active),
        createdAt: String(c.created_at),
      }));
      const reviewRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM client_reviews WHERE client_id = ? AND is_approved = 1 ORDER BY created_at DESC LIMIT 50',
        cid
      );
      const reviews = reviewRows.map((r) => ({
        id: String(r.id),
        clientId: String(r.client_id),
        productId: r.product_id ? String(r.product_id) : null,
        customerName: String(r.customer_name),
        rating: Number(r.rating),
        comment: String(r.comment),
        isApproved: Boolean(r.is_approved),
        createdAt: String(r.created_at),
      }));
      return json({
        tenant: {
          id: cid,
          businessName: String(client.business_name),
          subdomain: String(client.subdomain),
          customDomain: client.custom_domain ? String(client.custom_domain) : null,
          billingStatus: String(client.billing_status),
          storeTagline: String(client.store_tagline || ''),
          supportEmail: String(client.support_email || client.email || ''),
          supportPhone: String(client.support_phone || client.phone || ''),
          logoUrl: String(client.logo_url || ''),
          frontendTheme: String(client.frontend_theme || 'light') === 'dark' ? 'dark' : 'light',
          announcementText: String(client.announcement_text || ''),
          aboutUs: String(client.about_us || ''),
          shippingPolicy: String(client.shipping_policy || ''),
          refundPolicy: String(client.refund_policy || ''),
          privacyPolicy: String(client.privacy_policy || ''),
          termsPolicy: String(client.terms_policy || ''),
          instagramUrl: String(client.instagram_url || ''),
          youtubeUrl: String(client.youtube_url || ''),
          facebookUrl: String(client.facebook_url || ''),
          codEnabled: client.cod_enabled === undefined ? true : Boolean(client.cod_enabled),
          advancePaymentEnabled: Boolean(client.advance_payment_enabled),
          shippingFlatFee: Number(client.shipping_flat_fee || 0),
          freeShippingAbove: Number(client.free_shipping_above ?? 999),
          razorpayMode: String(client.razorpay_mode || 'disabled'),
          allowShopcomRazorpay: Boolean(client.allow_shopcom_razorpay),
          templateId: client.template_id ? String(client.template_id) : null,
          templateEngine: tplRow ? (String(tplRow.engine) === 'builtin_ecommerce' ? 'builtin_ecommerce' : 'zip_static') : 'builtin_ecommerce',
          templateSlug: tplRow ? String(tplRow.slug) : null,
        },
        products,
        categories,
        sections,
        coupons,
        reviews,
      });
    }

    // Public Storefront Checkout Order Placement
    const siteOrderParams = method === 'POST' ? matchPattern('/api/sites/:subdomain/orders', pathname) : null;
    if (siteOrderParams) {
      const slug = cleanSubdomain(siteOrderParams.subdomain);
      const client = await db.get<Record<string, unknown>>(
        'SELECT * FROM clients WHERE subdomain = ? OR custom_domain = ?',
        slug,
        siteOrderParams.subdomain
      );
      if (!client) return json({ error: 'Storefront not found.' }, 404);
      if (client.billing_status === 'trial') {
        return json({ error: 'Real checkout orders are disabled during the 10-day Free Trial. Store owner must upgrade to accept live orders.' }, 403);
      }
      if (client.billing_status !== 'active') {
        return json({ error: 'Store is currently paused.' }, 403);
      }
      const b = await readJson<{
        customerName?: string;
        customerPhone?: string;
        customerAddress?: string;
        customerPincode?: string;
        paymentChoice?: string;
        couponCode?: string;
        items?: Array<{ productId: string; quantity: number }>;
      }>(request);
      const customerName = String(b.customerName || '').trim();
      const customerPhone = normalizePhone(String(b.customerPhone || ''));
      const customerAddress = String(b.customerAddress || '').trim();
      const customerPincode = String(b.customerPincode || '').replace(/\D/g, '').slice(0, 6);
      const items = Array.isArray(b.items) ? b.items : [];
      if (!customerName || customerPhone.length !== 10 || !customerAddress || items.length === 0) {
        return json({ error: 'Enter your name, 10-digit phone, delivery address, and at least 1 product.' }, 400);
      }

      const cid = String(client.id);
      let subtotal = 0;
      const summaryParts: string[] = [];
      for (const item of items) {
        const qty = Math.max(1, Math.min(99, Math.floor(Number(item.quantity || 1))));
        const prod = await db.get<{ name: string; price: number }>(
          'SELECT name, price FROM client_products WHERE id = ? AND client_id = ? AND is_published = 1',
          String(item.productId),
          cid
        );
        if (!prod) continue;
        subtotal += Number(prod.price) * qty;
        summaryParts.push(`${qty}x ${prod.name}`);
      }
      if (subtotal <= 0 || summaryParts.length === 0) {
        return json({ error: 'Cart items are no longer available.' }, 400);
      }

      let couponDiscount = 0;
      const couponCode = String(b.couponCode || '').trim().toUpperCase();
      if (couponCode) {
        const cpn = await db.get<Record<string, unknown>>(
          'SELECT * FROM client_coupons WHERE client_id = ? AND upper(code) = ? AND is_active = 1',
          cid,
          couponCode
        );
        if (cpn && subtotal >= Number(cpn.min_order_amount || 0)) {
          couponDiscount =
            String(cpn.discount_type) === 'flat'
              ? Number(cpn.discount_value)
              : Math.round((subtotal * Number(cpn.discount_value)) / 100);
        }
      }
      const afterDiscount = Math.max(0, subtotal - couponDiscount);
      const freeAbove = Number(client.free_shipping_above ?? 999);
      const shippingFee = afterDiscount >= freeAbove ? 0 : Number(client.shipping_flat_fee || 0);
      const totalAmount = Number((afterDiscount + shippingFee).toFixed(2));

      const choice = b.paymentChoice === 'cod' ? 'cod' : b.paymentChoice === 'advance' ? 'advance' : 'online';
      const settings = await getPlatformSettings(db, env);
      const now = new Date().toISOString();
      const orderNum = `ORD-${randomDigits(10000, 99999)}`;

      let payMethod = 'cod';
      let payStatus = 'pending';
      let disb = 'na';
      if (choice === 'online' || choice === 'advance') {
        if (client.razorpay_mode === 'shopcom' && client.allow_shopcom_razorpay) {
          const fee = Number(((totalAmount * settings.razorpayPlatformFeePercent) / 100).toFixed(2));
          const net = Number((totalAmount - fee).toFixed(2));
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', net, cid);
          await db.run(
            "INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES (?, ?, 'razorpay_collection', ?, ?, ?, 'credit', 'completed', ?, ?, ?)",
            randomId('tx'), cid, net, totalAmount, fee,
            `Storefront #${orderNum} via ShopCom Razorpay (${settings.razorpayPlatformFeePercent}% fee)`,
            orderNum, now
          );
          payMethod = 'shopcom_razorpay';
          payStatus = choice === 'advance' ? 'advance_paid' : 'paid';
          disb = 'credited_to_wallet';
        } else if (client.razorpay_mode === 'own') {
          payMethod = 'own_razorpay';
          payStatus = choice === 'advance' ? 'advance_paid' : 'paid';
        } else {
          payMethod = 'online_pending';
          payStatus = 'pending';
        }
      }

      if (client.whatsapp_mode === 'shopcom' && client.allow_shopcom_whatsapp && Number(client.wallet_balance) >= settings.whatsappMessageRateInr) {
        await db.run('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?', settings.whatsappMessageRateInr, cid);
        await db.run(
          "INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES (?, ?, 'whatsapp_charge', ?, ?, 0, 'debit', 'completed', ?, ?, ?)",
          randomId('tx'), cid, settings.whatsappMessageRateInr, settings.whatsappMessageRateInr,
          `WhatsApp order confirmation #${orderNum}`, orderNum, now
        );
      }

      const ordId = randomId('ord');
      const itemsSummary = `${summaryParts.join(', ')} | Ship: ${customerAddress}${customerPincode ? ` - ${customerPincode}` : ''}${couponCode && couponDiscount > 0 ? ` | Coupon: ${couponCode}` : ''}`;
      await db.run(
        'INSERT INTO client_orders (id, client_id, order_number, customer_name, customer_phone, items_summary, total_amount, payment_method, payment_status, shipping_mode, shipping_status, awb_number, shipping_fee_charged, disbursement_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ordId, cid, orderNum, customerName, customerPhone, itemsSummary, totalAmount,
        payMethod, payStatus,
        client.shiprocket_mode === 'shopcom' ? 'shopcom_shiprocket' : 'manual',
        'new', '', shippingFee, disb, now
      );
      return json({
        ok: true,
        id: ordId,
        orderNumber: orderNum,
        subtotal,
        couponDiscount,
        shippingFee,
        totalAmount,
        paymentMethod: payMethod,
        paymentStatus: payStatus,
      }, 201);
    }

    // Public Storefront Customer Review submission
    const siteRevParams = method === 'POST' ? matchPattern('/api/sites/:subdomain/reviews', pathname) : null;
    if (siteRevParams) {
      const slug = cleanSubdomain(siteRevParams.subdomain);
      const client = await db.get<{ id: string }>('SELECT id FROM clients WHERE subdomain = ? OR custom_domain = ?', slug, siteRevParams.subdomain);
      if (!client) return json({ error: 'Storefront not found.' }, 404);
      const b = await readJson<{ productId?: string; customerName?: string; rating?: number; comment?: string }>(request);
      const name = String(b.customerName || '').trim();
      const comment = String(b.comment || '').trim();
      const rating = Math.max(1, Math.min(5, Math.round(Number(b.rating || 5))));
      if (!name || !comment) return json({ error: 'Name and review text are required.' }, 400);
      const revId = randomId('rev');
      const now = new Date().toISOString();
      await db.run(
        'INSERT INTO client_reviews (id, client_id, product_id, customer_name, rating, comment, is_approved, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
        revId, client.id, b.productId || null, name.slice(0, 80), rating, comment.slice(0, 1000), now
      );
      return json({ ok: true, id: revId }, 201);
    }

    // Public Storefront Enquiry / Contact submission
    const siteEnqParams = method === 'POST' ? matchPattern('/api/sites/:subdomain/enquiries', pathname) : null;
    if (siteEnqParams) {
      const slug = cleanSubdomain(siteEnqParams.subdomain);
      const client = await db.get<{ id: string; business_name: string }>('SELECT id, business_name FROM clients WHERE subdomain = ? OR custom_domain = ?', slug, siteEnqParams.subdomain);
      if (!client) return json({ error: 'Storefront not found.' }, 404);
      const b = await readJson<{ name?: string; phone?: string; email?: string; message?: string }>(request);
      if (!b.name?.trim() || !b.phone?.trim() || !b.message?.trim()) {
        return json({ error: 'Name, WhatsApp number, and message are required.' }, 400);
      }
      const enqId = randomId('enq');
      await db.run(
        'INSERT INTO enquiries (id, client_id, name, phone, email, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        enqId, client.id, b.name.trim(), normalizePhone(b.phone), (b.email || '').trim(),
        `Store Enquiry: ${client.business_name}`, b.message.trim(), 'new', new Date().toISOString()
      );
      return json({ ok: true, id: enqId }, 201);
    }

    // Live Email + Password Customer Signup (ShopCom Account owning 1+ websites)
    if (method === 'POST' && pathname === '/api/auth/customer-signup') {
      const body = await readJson<Record<string, string>>(request);
      const fullName = (body.fullName || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const phone = body.phone ? normalizePhone(body.phone) : '';
      const password = body.password || '';
      if (!fullName || !email || !email.includes('@') || password.length < 6) {
        return json({ error: 'Enter your name, a valid email address, and a password (6+ chars).' }, 400);
      }
      const existing = await db.get('SELECT id FROM customer_users WHERE lower(email) = ?', email);
      if (existing) {
        return json({ error: 'An account with this email already exists. Please sign in.' }, 409);
      }
      const userId = randomId('usr');
      await db.run(
        'INSERT INTO customer_users (id, full_name, email, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        userId, fullName, email, phone, await hashPassword(password), new Date().toISOString()
      );
      const token = await createSessionToken(
        { sub: userId, role: 'customer', userId, email, displayName: fullName, phone },
        env
      );
      return json({ token, role: 'customer', userId, email, displayName: fullName, phone }, 201);
    }

    // Live Email + Password Customer Sign In
    if (method === 'POST' && pathname === '/api/auth/customer-signin') {
      const body = await readJson<{ email?: string; password?: string }>(request);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !password) {
        return json({ error: 'Enter your email address and password.' }, 400);
      }
      const user = await db.get<{ id: string; full_name: string; email: string; phone: string; password_hash: string }>(
        'SELECT id, full_name, email, phone, password_hash FROM customer_users WHERE lower(email) = ?',
        email
      );
      if (!user || !(await verifyPassword(password, user.password_hash))) {
        return json({ error: 'Invalid email or password.' }, 401);
      }
      const token = await createSessionToken(
        { sub: user.id, role: 'customer', userId: user.id, email: user.email, displayName: user.full_name, phone: user.phone },
        env
      );
      return json({ token, role: 'customer', userId: user.id, email: user.email, displayName: user.full_name, phone: user.phone });
    }

    // Website Onboarding (creates real <subdomain>.shopcom.in website linked to customer account & product template)
    if (method === 'POST' && pathname === '/api/auth/register') {
      const existingSess = await authenticateHeader(request.headers.get('authorization'), env);
      const body = await readJson<Record<string, string>>(request);
      const businessName = (body.businessName || '').trim();
      const ownerName = (body.ownerName || existingSess?.displayName || '').trim();
      const email = (body.email || existingSess?.email || '').trim().toLowerCase();
      const phone = normalizePhone(body.phone || existingSess?.phone || '');
      const password = body.password || '';
      const planId = (body.planId || '').trim();
      const mode = body.mode === 'paid' ? 'paid' : 'trial';
      const slug = cleanSubdomain(body.subdomain || businessName);
      const offerCode = (body.offerCode || '').trim().toUpperCase();

      if (!businessName || !ownerName || !email || !email.includes('@') || phone.length !== 10 || password.length < 6 || !planId) {
        return json(
          { error: 'Fill in business name, your name, email, 10-digit WhatsApp number, Store Admin Secured Key (6+ chars), and plan.' },
          400
        );
      }
      if (slug.length < 3 || RESERVED_SUBDOMAINS.has(slug)) {
        return json({ error: 'Choose an available shopcom.in subdomain (at least 3 letters/numbers).' }, 400);
      }

      const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ? AND is_active = 1', planId);
      if (!plan) return json({ error: 'Selected plan not found.' }, 404);

      const linkedProductId = String(plan.product_id || plan.product_type || '');
      const product = await db.get<Record<string, unknown>>('SELECT * FROM products WHERE id = ?', linkedProductId);
      const templateId = product?.template_id ? String(product.template_id) : null;

      const subDup = await db.get('SELECT id FROM clients WHERE subdomain = ?', slug);
      if (subDup) {
        return json({ error: `Subdomain "${slug}.shopcom.in" is already taken. Try another name.` }, 409);
      }

      let baseUser = cleanSubdomain(body.username || slug).replace(/-/g, '') || slug;
      let username = baseUser.slice(0, 24);
      const userDup = await db.get('SELECT id FROM clients WHERE username = ?', username);
      if (userDup) username = `${username.slice(0, 18)}${randomDigits(100, 999)}`;

      // Link to logged-in ShopCom customer account, or find/create one by email
      let userId: string | null = existingSess?.role === 'customer' ? existingSess.userId || null : null;
      if (!userId) {
        const matchedUser = await db.get<{ id: string }>('SELECT id FROM customer_users WHERE lower(email) = ?', email);
        if (matchedUser) {
          userId = matchedUser.id;
        } else {
          userId = randomId('usr');
          await db.run(
            'INSERT INTO customer_users (id, full_name, email, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            userId, ownerName, email, phone, await hashPassword(password), new Date().toISOString()
          );
        }
      }

      let billedAmount = Number(plan.first_year_price);
      if (offerCode) {
        const offer = await db.get<Record<string, unknown>>(
          'SELECT * FROM offers WHERE code = ? AND is_active = 1',
          offerCode
        );
        if (offer && (!offer.applicable_plan_id || offer.applicable_plan_id === planId)) {
          billedAmount =
            offer.discount_type === 'percent'
              ? Math.max(0, Math.round(billedAmount * (1 - Number(offer.discount_value) / 100)))
              : Math.max(0, billedAmount - Number(offer.discount_value));
        }
      }

      const isTrial = mode === 'trial';
      const clientId = randomId('cli');
      const now = new Date().toISOString();
      const trialEndsAt = isTrial ? new Date(Date.now() + Number(plan.trial_days || 10) * 86400000).toISOString() : null;
      const planRenewsAt = !isTrial ? new Date(Date.now() + 365 * 86400000).toISOString() : null;
      const uploadedLogo = await saveLogoDataUrl(body.logoDataUrl, clientId, media);
      const finalLogoUrl = uploadedLogo || sanitizeLogoUrl(body.logoUrl);
      const dnsVerifyToken = `shopcom-verify-${randomId('dns')}`;

      await db.run(
        `INSERT INTO clients (
          id, user_id, business_name, owner_name, username, email, phone, password_hash,
          plan_id, product_id, template_id, billing_status, trial_ends_at, plan_renews_at, created_at,
          subdomain, custom_domain, domain_status, dns_verify_token, storage_used_mb, storage_limit_mb,
          traffic_used_gb, traffic_limit_gb, wallet_balance,
          allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp,
          razorpay_mode, shiprocket_mode, whatsapp_mode,
          support_email, support_phone, logo_url, announcement_text
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'subdomain_active', ?, 0, ?, 0, ?, 0, 0, 0, 0, 'disabled', 'disabled', 'disabled', ?, ?, ?, ?)`,
        clientId, userId, businessName, ownerName, username, email, phone,
        await hashPassword(password), planId, product ? String(product.id) : null, templateId,
        isTrial ? 'trial' : 'active', trialEndsAt, planRenewsAt, now,
        slug, dnsVerifyToken,
        Number(plan.storage_limit_mb), Number(plan.traffic_limit_gb),
        email, phone, finalLogoUrl, `Welcome to ${businessName} — Shop online securely`
      );

      await db.run('INSERT INTO client_secrets (client_id) VALUES (?)', clientId);
      await db.run(
        'INSERT INTO client_categories (id, client_id, name, slug, image_url, sort_order, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
        randomId('cat'), clientId, 'Featured', 'featured', '', now
      );
      await db.run(
        'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, config_json, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)',
        randomId('sec'), clientId, 'banner',
        `Welcome to ${businessName}`,
        'Explore our latest products and order directly online.',
        'Shop Now',
        JSON.stringify({ badge: 'New Launch', ctaLink: 'shop' })
      );
      await db.run(
        'INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        randomId('ms'), clientId,
        isTrial ? '10-Day Trial Website Created' : `${plan.name} Activated`,
        'Setup', 'completed', now.slice(0, 10),
        `Live at ${slug}.shopcom.in${isTrial ? ' · Trial active' : ` · First year ₹${billedAmount}`}`
      );

      const token = await createSessionToken(
        { sub: clientId, role: 'client', clientId, userId: userId || undefined, displayName: businessName, phone, email },
        env
      );

      return json(
        {
          token,
          role: 'client',
          clientId,
          userId,
          displayName: businessName,
          subdomain: slug,
          email,
          phone,
          logoUrl: finalLogoUrl,
          adminLoginUrl: `/site/${slug}/admin/login`,
          billedAmount: isTrial ? 0 : billedAmount,
        },
        201
      );
    }

    // WhatsApp OTP (Live phase: strictly requires Meta WhatsApp Cloud API secrets — no demo OTP)
    if (method === 'POST' && pathname === '/api/auth/whatsapp/send-otp') {
      if (!isWhatsappConfigured(env)) {
        return json({ error: 'WhatsApp OTP login is not enabled yet. Please sign in with Email and Password.' }, 503);
      }
      const body = await readJson<{ phone?: string }>(request);
      const phone = normalizePhone(String(body.phone || ''));
      if (phone.length !== 10) return json({ error: 'Enter a valid 10-digit WhatsApp number.' }, 400);

      const client = await db.get<{ id: string }>('SELECT id FROM clients WHERE phone = ?', phone);
      if (!client) {
        return json({ error: 'No account found for this WhatsApp number.' }, 404);
      }

      const otpCode = randomOtpCode();
      const expiresAt = Date.now() + 5 * 60 * 1000;
      await db.run(
        'INSERT OR REPLACE INTO otp_challenges (phone, otp_code, expires_at, attempts) VALUES (?, ?, ?, 0)',
        phone, otpCode, expiresAt
      );
      const waRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID!)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN!}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: `91${phone}`,
            type: 'text',
            text: { body: `Your ShopCom login OTP is ${otpCode}. Valid for 5 minutes.` },
          }),
        }
      );
      if (!waRes.ok) {
        return json({ error: 'Unable to send WhatsApp OTP right now.' }, 502);
      }
      return json({ ok: true, mode: 'whatsapp_live', message: `OTP sent on WhatsApp to +91 ${phone}.` });
    }

    if (method === 'POST' && pathname === '/api/auth/whatsapp/verify-otp') {
      const body = await readJson<{ phone?: string; otp?: string }>(request);
      const phone = normalizePhone(String(body.phone || ''));
      const otp = String(body.otp || '').trim();
      if (phone.length !== 10 || !otp) return json({ error: 'Phone number and OTP are required.' }, 400);

      const challenge = await db.get<{ otp_code: string; expires_at: number; attempts: number }>(
        'SELECT otp_code, expires_at, attempts FROM otp_challenges WHERE phone = ?',
        phone
      );
      if (!challenge || Date.now() > challenge.expires_at) {
        return json({ error: 'OTP expired or not requested. Request a new OTP.' }, 401);
      }
      if (challenge.attempts >= 5) {
        return json({ error: 'Too many invalid attempts. Request a new OTP.' }, 429);
      }
      if (challenge.otp_code !== otp) {
        await db.run('UPDATE otp_challenges SET attempts = attempts + 1 WHERE phone = ?', phone);
        return json({ error: 'Incorrect OTP code.' }, 401);
      }

      await db.run('DELETE FROM otp_challenges WHERE phone = ?', phone);
      const client = await db.get<{ id: string; business_name: string; phone: string }>(
        'SELECT id, business_name, phone FROM clients WHERE phone = ?',
        phone
      );
      if (!client) return json({ error: 'Customer account not found.' }, 404);

      const token = await createSessionToken(
        { sub: client.id, role: 'client', clientId: client.id, displayName: client.business_name, phone: client.phone },
        env
      );
      return json({ token, role: 'client', clientId: client.id, displayName: client.business_name, phone: client.phone });
    }

    // Customer Login: Email / Username / Phone + Password
    if (method === 'POST' && pathname === '/api/auth/customer-login') {
      const body = await readJson<{ identifier?: string; password?: string }>(request);
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!identifier || !password) {
        return json({ error: 'Enter your email, username, or WhatsApp number and password.' }, 400);
      }
      const phone = normalizePhone(identifier);
      const client = await db.get<{ id: string; business_name: string; phone: string; password_hash: string }>(
        'SELECT id, business_name, phone, password_hash FROM clients WHERE lower(email) = ? OR lower(username) = ? OR phone = ?',
        identifier,
        identifier,
        phone
      );
      if (!client || !(await verifyPassword(password, client.password_hash))) {
        return json({ error: 'Invalid customer credentials.' }, 401);
      }
      const token = await createSessionToken(
        { sub: client.id, role: 'client', clientId: client.id, displayName: client.business_name, phone: client.phone },
        env
      );
      return json({ token, role: 'client', clientId: client.id, displayName: client.business_name, phone: client.phone });
    }

    // Store-scoped Admin Login (/admin/ on tenant subdomain or /site/:subdomain/admin/login)
    if (method === 'POST' && pathname === '/api/auth/store-admin-login') {
      const body = await readJson<{ subdomain?: string; identifier?: string; password?: string }>(request);
      const slug = cleanSubdomain(String(body.subdomain || ''));
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!slug || !password) {
        return json({ error: 'Enter your Admin Password to sign in.' }, 400);
      }
      const client = identifier
        ? await db.get<{
            id: string;
            business_name: string;
            phone: string;
            subdomain: string;
            password_hash: string;
          }>(
            'SELECT id, business_name, phone, subdomain, password_hash FROM clients WHERE subdomain = ? AND (lower(email) = ? OR lower(username) = ? OR phone = ?)',
            slug,
            identifier,
            identifier,
            normalizePhone(identifier)
          )
        : await db.get<{
            id: string;
            business_name: string;
            phone: string;
            subdomain: string;
            password_hash: string;
          }>(
            'SELECT id, business_name, phone, subdomain, password_hash FROM clients WHERE subdomain = ?',
            slug
          );
      if (!client || !(await verifyPassword(password, client.password_hash))) {
        return json({ error: 'Invalid admin password or credentials for this store.' }, 401);
      }
      const token = await createSessionToken(
        { sub: client.id, role: 'client', clientId: client.id, displayName: client.business_name, phone: client.phone },
        env
      );
      return json({
        token,
        role: 'client',
        clientId: client.id,
        displayName: client.business_name,
        phone: client.phone,
        subdomain: client.subdomain,
      });
    }

    // Admin Login (Completely separate!)
    if (method === 'GET' && pathname === '/api/auth/owner-status') {
      return json(await getOwnerPasscodeStatus(db, env));
    }

    if (method === 'POST' && pathname === '/api/auth/owner-claim') {
      const body = await readJson<{ passcode?: string }>(request);
      const result = await claimOwnerPasscode(db, env, String(body.passcode || ''));
      if (!result.ok) return json({ error: result.error }, 400);
      const token = await createSessionToken(
        { sub: 'shopcom_owner', role: 'owner', displayName: 'ShopCom Admin' },
        env
      );
      return json({ token, role: 'owner', displayName: 'ShopCom Admin' });
    }

    if (method === 'POST' && pathname === '/api/auth/owner-login') {
      const body = await readJson<{ passcode?: string }>(request);
      const ok = await verifyOwnerPasscode(db, env, String(body.passcode || ''));
      if (!ok) return json({ error: 'Invalid admin passcode.' }, 401);
      const token = await createSessionToken(
        { sub: 'shopcom_owner', role: 'owner', displayName: 'ShopCom Admin' },
        env
      );
      return json({ token, role: 'owner', displayName: 'ShopCom Admin' });
    }

    // Auth check for protected routes
    const session = await authenticateHeader(request.headers.get('authorization'), env);

    // ==========================================
    // SHOPCOM CUSTOMER PORTAL ROUTES (MULTI-SITE)
    // ==========================================
    if (pathname.startsWith('/api/customer/')) {
      if (!session || session.role !== 'customer' || !session.userId) {
        return json({ error: 'Sign in with your ShopCom email account first.' }, 401);
      }

      if (method === 'GET' && pathname === '/api/customer/websites') {
        const rows = await db.all<Record<string, unknown>>(
          'SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.user_id = ? ORDER BY c.created_at DESC',
          session.userId
        );
        return json({ websites: rows.map((r) => mapClientRow(r)) });
      }

      let cm = method === 'POST' ? matchPattern('/api/customer/websites/:id/open-admin', pathname) : null;
      if (cm) {
        const row = await db.get<Record<string, unknown>>(
          'SELECT id, business_name, phone, email, subdomain FROM clients WHERE id = ? AND user_id = ?',
          cm.id,
          session.userId
        );
        if (!row) return json({ error: 'Website not found in your account.' }, 404);
        const storeToken = await createSessionToken(
          {
            sub: String(row.id),
            role: 'client',
            clientId: String(row.id),
            userId: session.userId,
            email: String(row.email),
            displayName: String(row.business_name),
            phone: String(row.phone),
          },
          env
        );
        return json({
          token: storeToken,
          role: 'client',
          clientId: String(row.id),
          userId: session.userId,
          email: String(row.email),
          displayName: String(row.business_name),
          phone: String(row.phone),
          subdomain: String(row.subdomain),
        });
      }

      cm = method === 'POST' ? matchPattern('/api/customer/websites/:id/upgrade', pathname) : null;
      if (cm) {
        const body = await readJson<{ planId?: string }>(request);
        const row = await db.get<Record<string, unknown>>(
          'SELECT * FROM clients WHERE id = ? AND user_id = ?',
          cm.id,
          session.userId
        );
        if (!row) return json({ error: 'Website not found in your account.' }, 404);
        const planId = String(body.planId || row.plan_id);
        const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ? AND is_active = 1', planId);
        if (!plan) return json({ error: 'Plan not found.' }, 404);
        const linkedProductId = String(plan.product_id || plan.product_type || '');
        const product = await db.get<Record<string, unknown>>('SELECT id, template_id FROM products WHERE id = ?', linkedProductId);
        const renewsAt = new Date(Date.now() + 365 * 86400000).toISOString();
        await db.run(
          "UPDATE clients SET plan_id = ?, product_id = COALESCE(?, product_id), template_id = COALESCE(?, template_id), billing_status = 'active', trial_ends_at = NULL, plan_renews_at = ?, storage_limit_mb = ?, traffic_limit_gb = ? WHERE id = ?",
          planId,
          product ? String(product.id) : null,
          product?.template_id ? String(product.template_id) : null,
          renewsAt,
          Number(plan.storage_limit_mb),
          Number(plan.traffic_limit_gb),
          cm.id
        );
        const updated = (await db.get<Record<string, unknown>>(
          'SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?',
          cm.id
        ))!;
        return json({ website: mapClientRow(updated), paidAmount: Number(plan.first_year_price) });
      }

      // 3-step confirmed delete requiring exact subdomain match AND account password verification
      cm = method === 'DELETE' ? matchPattern('/api/customer/websites/:id', pathname) : null;
      if (cm) {
        const body = await readJson<{ confirmStep?: number; confirmSubdomain?: string; password?: string }>(request);
        if (Number(body.confirmStep) !== 3) {
          return json({ error: 'Please complete all 3 confirmation steps to delete this website.' }, 400);
        }
        const website = await db.get<{ id: string; subdomain: string }>(
          'SELECT id, subdomain FROM clients WHERE id = ? AND user_id = ?',
          cm.id,
          session.userId
        );
        if (!website) return json({ error: 'Website not found in your account.' }, 404);
        if (cleanSubdomain(String(body.confirmSubdomain || '')) !== website.subdomain) {
          return json({ error: `Type "${website.subdomain}" exactly to confirm deletion.` }, 400);
        }
        const user = await db.get<{ password_hash: string }>(
          'SELECT password_hash FROM customer_users WHERE id = ?',
          session.userId
        );
        if (!user || !(await verifyPassword(String(body.password || ''), user.password_hash))) {
          return json({ error: 'Incorrect account password. Deletion cancelled.' }, 401);
        }
        await db.run('DELETE FROM clients WHERE id = ? AND user_id = ?', website.id, session.userId);
        return json({ ok: true, deletedSubdomain: website.subdomain });
      }
    }

    // ==========================================
    // CUSTOMER DASHBOARD ROUTES
    // ==========================================
    if (pathname.startsWith('/api/clients/')) {
      if (!session) return json({ error: 'Please sign in first.' }, 401);

      let m = method === 'GET' ? matchPattern('/api/clients/:id/dashboard', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const row = await db.get<Record<string, unknown>>(
          'SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?',
          clientId
        );
        if (!row) return json({ error: 'Customer not found.' }, 404);
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        const categories = (await db.all<Record<string, unknown>>('SELECT * FROM client_categories WHERE client_id = ? ORDER BY sort_order ASC, name ASC', clientId)).map((c) => ({
          id: String(c.id), clientId: String(c.client_id), name: String(c.name), slug: String(c.slug),
          imageUrl: String(c.image_url || ''), sortOrder: Number(c.sort_order || 0), createdAt: String(c.created_at),
        }));
        const products = (await db.all<Record<string, unknown>>('SELECT * FROM client_products WHERE client_id = ? ORDER BY created_at DESC', clientId)).map((p) => ({
          id: p.id, clientId: p.client_id, name: p.name, sku: p.sku, category: p.category,
          price: Number(p.price), compareAtPrice: Number(p.compare_at_price || 0), stock: Number(p.stock || 0),
          description: String(p.description || ''), imageUrl: String(p.image_url || ''),
          isPublished: Boolean(p.is_published), createdAt: p.created_at,
        }));
        const sections = (await db.all<Record<string, unknown>>('SELECT * FROM homepage_sections WHERE client_id = ? ORDER BY sort_order ASC', clientId)).map((s) => ({
          id: s.id, clientId: s.client_id, sectionType: s.section_type, title: s.title,
          subtitle: s.subtitle, ctaLabel: s.cta_label, config: parseJsonSafe(s.config_json, {}),
          isVisible: Boolean(s.is_visible), sortOrder: Number(s.sort_order),
        }));
        const coupons = (await db.all<Record<string, unknown>>('SELECT * FROM client_coupons WHERE client_id = ? ORDER BY created_at DESC', clientId)).map((c) => ({
          id: c.id, clientId: c.client_id, code: c.code, title: c.title,
          discountType: String(c.discount_type) === 'flat' ? 'flat' : 'percent',
          discountValue: Number(c.discount_value), minOrderAmount: Number(c.min_order_amount || 0),
          isActive: Boolean(c.is_active), createdAt: c.created_at,
        }));
        const reviews = (await db.all<Record<string, unknown>>('SELECT * FROM client_reviews WHERE client_id = ? ORDER BY created_at DESC', clientId)).map((r) => ({
          id: r.id, clientId: r.client_id, productId: r.product_id || null,
          customerName: r.customer_name, rating: Number(r.rating), comment: r.comment,
          isApproved: Boolean(r.is_approved), createdAt: r.created_at,
        }));
        const milestones = (await db.all<Record<string, unknown>>('SELECT * FROM milestones WHERE client_id = ?', clientId)).map((ms) => ({
          id: ms.id, clientId: ms.client_id, title: ms.title, phase: ms.phase,
          status: ms.status, dueDate: ms.due_date, notes: ms.notes,
        }));
        const accounting = (await db.all<Record<string, unknown>>('SELECT * FROM accounting_entries WHERE client_id = ? ORDER BY created_at DESC', clientId)).map((a) => ({
          id: a.id, clientId: a.client_id, entryType: a.entry_type, partyName: a.party_name,
          partyPhone: a.party_phone, referenceNo: a.reference_no, amount: Number(a.amount),
          taxAmount: Number(a.tax_amount), dueDate: a.due_date, status: a.status, notes: a.notes, createdAt: a.created_at,
        }));
        const transactions = (await db.all<Record<string, unknown>>('SELECT * FROM wallet_transactions WHERE client_id = ? ORDER BY created_at DESC LIMIT 100', clientId)).map((t) => ({
          id: t.id, clientId: t.client_id, txType: t.tx_type, amount: Number(t.amount),
          grossAmount: Number(t.gross_amount), feeAmount: Number(t.fee_amount), direction: t.direction,
          status: t.status, description: t.description, referenceId: t.reference_id, createdAt: t.created_at,
        }));
        const orders = (await db.all<Record<string, unknown>>('SELECT * FROM client_orders WHERE client_id = ? ORDER BY created_at DESC', clientId)).map((o) => ({
          id: o.id, clientId: o.client_id, orderNumber: o.order_number, customerName: o.customer_name,
          customerPhone: o.customer_phone, itemsSummary: o.items_summary, totalAmount: Number(o.total_amount),
          paymentMethod: o.payment_method, paymentStatus: o.payment_status, shippingMode: o.shipping_mode,
          shippingStatus: o.shipping_status, awbNumber: o.awb_number, shippingFeeCharged: Number(o.shipping_fee_charged),
          disbursementStatus: o.disbursement_status, createdAt: o.created_at,
        }));

        return json({
          client: mapClientRow(row, secrets),
          categories,
          products,
          sections,
          coupons,
          reviews,
          milestones,
          accounting,
          transactions,
          orders,
          platformSettings: await getPlatformSettings(db, env),
        });
      }

      // Store & bank settings
      m = method === 'PATCH' ? matchPattern('/api/clients/:id/store-settings', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const bodyRaw = await readJson<Record<string, unknown>>(request);
        const body = bodyRaw as unknown as Record<string, string>;
        const existing = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!existing) return json({ error: 'Client not found.' }, 404);
        const prevDomain = existing.custom_domain ? String(existing.custom_domain) : null;
        const cleanDomain = body.customDomain !== undefined ? (String(body.customDomain).trim().toLowerCase() || null) : prevDomain;
        const domainStatus = cleanDomain ? (cleanDomain === prevDomain ? String(existing.domain_status) : 'pending_dns') : 'subdomain_active';

        const nextBusinessName =
          body.businessName !== undefined && String(body.businessName).trim() ? String(body.businessName).trim() : null;
        const nextEmail =
          body.email !== undefined && String(body.email).trim() ? String(body.email).trim().toLowerCase() : null;
        if (nextEmail && nextEmail !== String(existing.email).toLowerCase()) {
          const emailTaken = await db.get<{ id: string }>(
            'SELECT id FROM clients WHERE lower(email) = ? AND id != ?',
            nextEmail,
            clientId
          );
          if (emailTaken) return json({ error: 'That business email is already used by another account.' }, 409);
        }

        let nextPasswordHash: string | null = null;
        if (body.newPassword !== undefined && String(body.newPassword).length > 0) {
          if (String(body.newPassword).length < 6) {
            return json({ error: 'New admin password must be at least 6 characters.' }, 400);
          }
          nextPasswordHash = await hashPassword(String(body.newPassword));
        }

        let nextLogoUrl: string | null = null;
        if (body.logoDataUrl) {
          const saved = await saveLogoDataUrl(String(body.logoDataUrl), clientId, media);
          if (!saved) {
            return json({ error: 'Logo must be a valid PNG, JPG, or WebP image under 2 MB.' }, 400);
          }
          nextLogoUrl = saved;
        } else if (body.logoUrl !== undefined) {
          nextLogoUrl = sanitizeLogoUrl(String(body.logoUrl));
        }

        const nextTheme = bodyRaw.frontendTheme === 'dark' ? 'dark' : bodyRaw.frontendTheme === 'light' ? 'light' : null;
        const nextCod = typeof bodyRaw.codEnabled === 'boolean' ? (bodyRaw.codEnabled ? 1 : 0) : null;
        const nextAdv = typeof bodyRaw.advancePaymentEnabled === 'boolean' ? (bodyRaw.advancePaymentEnabled ? 1 : 0) : null;
        const nextShipFee = bodyRaw.shippingFlatFee !== undefined ? Math.max(0, Number(bodyRaw.shippingFlatFee || 0)) : null;
        const nextFreeAbove = bodyRaw.freeShippingAbove !== undefined ? Math.max(0, Number(bodyRaw.freeShippingAbove || 0)) : null;

        await db.run(
          `UPDATE clients SET
            business_name = COALESCE(?, business_name),
            email = COALESCE(?, email),
            password_hash = COALESCE(?, password_hash),
            logo_url = COALESCE(?, logo_url),
            frontend_theme = COALESCE(?, frontend_theme),
            announcement_text = COALESCE(?, announcement_text),
            about_us = COALESCE(?, about_us),
            shipping_policy = COALESCE(?, shipping_policy),
            refund_policy = COALESCE(?, refund_policy),
            privacy_policy = COALESCE(?, privacy_policy),
            terms_policy = COALESCE(?, terms_policy),
            instagram_url = COALESCE(?, instagram_url),
            youtube_url = COALESCE(?, youtube_url),
            facebook_url = COALESCE(?, facebook_url),
            cod_enabled = COALESCE(?, cod_enabled),
            advance_payment_enabled = COALESCE(?, advance_payment_enabled),
            shipping_flat_fee = COALESCE(?, shipping_flat_fee),
            free_shipping_above = COALESCE(?, free_shipping_above),
            store_tagline = COALESCE(?, store_tagline),
            gstin = COALESCE(?, gstin),
            business_address = COALESCE(?, business_address),
            pickup_address = COALESCE(?, pickup_address),
            support_email = COALESCE(?, support_email),
            support_phone = COALESCE(?, support_phone),
            custom_domain = ?,
            domain_status = ?,
            bank_account_name = COALESCE(?, bank_account_name),
            bank_account_number = COALESCE(NULLIF(?, ''), bank_account_number),
            bank_ifsc = COALESCE(?, bank_ifsc),
            upi_id = COALESCE(?, upi_id)
          WHERE id = ?`,
          nextBusinessName, nextEmail, nextPasswordHash, nextLogoUrl,
          nextTheme,
          body.announcementText ?? null,
          body.aboutUs ?? null,
          body.shippingPolicy ?? null,
          body.refundPolicy ?? null,
          body.privacyPolicy ?? null,
          body.termsPolicy ?? null,
          body.instagramUrl !== undefined ? sanitizeLogoUrl(body.instagramUrl) : null,
          body.youtubeUrl !== undefined ? sanitizeLogoUrl(body.youtubeUrl) : null,
          body.facebookUrl !== undefined ? sanitizeLogoUrl(body.facebookUrl) : null,
          nextCod, nextAdv, nextShipFee, nextFreeAbove,
          body.storeTagline ?? null, body.gstin ?? null, body.businessAddress ?? null, body.pickupAddress ?? null,
          body.supportEmail ?? null, body.supportPhone ?? null, cleanDomain, domainStatus,
          body.bankAccountName ?? null, body.bankAccountNumber ?? null, body.bankIfsc ?? null, body.upiId ?? null, clientId
        );
        const updated = (await db.get<Record<string, unknown>>('SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?', clientId))!;
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        return json({ client: mapClientRow(updated, secrets) });
      }

      // Upgrade trial to paid
      m = method === 'POST' ? matchPattern('/api/clients/:id/upgrade-plan', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const body = await readJson<{ planId?: string }>(request);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);
        const planId = body.planId || String(client.plan_id);
        const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ?', planId);
        if (!plan) return json({ error: 'Plan not found.' }, 404);
        const renewsAt = new Date(Date.now() + 365 * 86400000).toISOString();
        await db.run(
          "UPDATE clients SET plan_id = ?, billing_status = 'active', trial_ends_at = NULL, plan_renews_at = ?, storage_limit_mb = ?, traffic_limit_gb = ? WHERE id = ?",
          planId, renewsAt, Number(plan.storage_limit_mb), Number(plan.traffic_limit_gb), clientId
        );
        const updated = (await db.get<Record<string, unknown>>('SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?', clientId))!;
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        return json({ client: mapClientRow(updated, secrets), paidAmount: Number(plan.first_year_price) });
      }

      // API integration switches (strictly gated by Trial + Owner permissions)
      m = method === 'PATCH' ? matchPattern('/api/clients/:id/integrations', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);
        const body = await readJson<Record<string, string>>(request);

        const wantsLive =
          (body.razorpayMode && body.razorpayMode !== 'disabled') ||
          (body.shiprocketMode && body.shiprocketMode !== 'disabled') ||
          (body.whatsappMode && body.whatsappMode !== 'disabled');
        if (client.billing_status === 'trial' && wantsLive) {
          return json({ error: 'Live Razorpay, Shiprocket, and WhatsApp APIs unlock after upgrading from the 10-day Trial.' }, 403);
        }
        if (body.razorpayMode === 'shopcom' && !client.allow_shopcom_razorpay) {
          return json({ error: 'ShopCom Managed Razorpay has not been enabled for your account by Admin yet.' }, 403);
        }
        if (body.shiprocketMode === 'shopcom' && !client.allow_shopcom_shiprocket) {
          return json({ error: 'ShopCom Managed Shiprocket has not been enabled for your account by Admin yet.' }, 403);
        }
        if (body.whatsappMode === 'shopcom' && !client.allow_shopcom_whatsapp) {
          return json({ error: 'ShopCom Managed WhatsApp has not been enabled for your account by Admin yet.' }, 403);
        }

        await db.run(
          `UPDATE client_secrets SET
            razorpay_key_id = COALESCE(NULLIF(?, ''), razorpay_key_id),
            razorpay_key_secret = COALESCE(NULLIF(?, ''), razorpay_key_secret),
            shiprocket_email = COALESCE(NULLIF(?, ''), shiprocket_email),
            shiprocket_password = COALESCE(NULLIF(?, ''), shiprocket_password),
            whatsapp_phone_id = COALESCE(NULLIF(?, ''), whatsapp_phone_id),
            whatsapp_access_token = COALESCE(NULLIF(?, ''), whatsapp_access_token)
          WHERE client_id = ?`,
          body.ownRazorpayKeyId ?? null, body.ownRazorpayKeySecret ?? null,
          body.ownShiprocketEmail ?? null, body.ownShiprocketPassword ?? null,
          body.ownWhatsappPhoneId ?? null, body.ownWhatsappToken ?? null, clientId
        );
        const secrets = (await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId)) || {};

        if (body.razorpayMode === 'own' && (!secrets.razorpay_key_id || !secrets.razorpay_key_secret)) {
          return json({ error: 'Enter your Razorpay Key ID and Key Secret first.' }, 400);
        }
        if (body.shiprocketMode === 'own' && (!secrets.shiprocket_email || !secrets.shiprocket_password)) {
          return json({ error: 'Enter your Shiprocket email and password first.' }, 400);
        }
        if (body.whatsappMode === 'own' && (!secrets.whatsapp_phone_id || !secrets.whatsapp_access_token)) {
          return json({ error: 'Enter your WhatsApp Phone Number ID and Access Token first.' }, 400);
        }

        await db.run(
          `UPDATE clients SET
            razorpay_mode = COALESCE(?, razorpay_mode),
            shiprocket_mode = COALESCE(?, shiprocket_mode),
            whatsapp_mode = COALESCE(?, whatsapp_mode)
          WHERE id = ?`,
          body.razorpayMode ?? null, body.shiprocketMode ?? null, body.whatsappMode ?? null, clientId
        );
        const updated = (await db.get<Record<string, unknown>>('SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?', clientId))!;
        return json({ client: mapClientRow(updated, secrets) });
      }

      // Store Categories CRUD
      m = method === 'POST' ? matchPattern('/api/clients/:id/categories', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        const name = String(b.name || '').trim();
        if (!name) return json({ error: 'Category name is required.' }, 400);
        const slug = cleanSubdomain(String(b.slug || name)) || 'category';
        const uploadedImg = await saveLogoDataUrl(typeof b.imageDataUrl === 'string' ? b.imageDataUrl : undefined, m.id, media);
        const imageUrl = uploadedImg || sanitizeLogoUrl(typeof b.imageUrl === 'string' ? b.imageUrl : '');
        const catId = randomId('cat');
        const max = (await db.get<{ m: number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM client_categories WHERE client_id = ?', m.id))?.m ?? 0;
        await db.run(
          'INSERT INTO client_categories (id, client_id, name, slug, image_url, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          catId, m.id, name, slug, imageUrl, max + 1, new Date().toISOString()
        );
        return json({ ok: true, id: catId }, 201);
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/categories/:catId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM client_categories WHERE id = ? AND client_id = ?', m.catId, m.id);
        return json({ ok: true });
      }

      // Custom Domain DNS setup & verification (GitHub Pages style CNAME + TXT)
      m = method === 'POST' ? matchPattern('/api/clients/:id/domain/verify', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const row = await db.get<{ custom_domain: string | null; dns_verify_token: string }>(
          'SELECT custom_domain, dns_verify_token FROM clients WHERE id = ?',
          m.id
        );
        if (!row || !row.custom_domain) {
          return json({ error: 'Save your custom domain first before verifying DNS.' }, 400);
        }
        const token = row.dns_verify_token || `shopcom-verify-${randomId('dns')}`;
        // Perform real DNS-over-HTTPS check against Cloudflare DNS when running on Worker/Node
        let verified = false;
        let note = 'DNS records checked. If you just added CNAME/TXT records, propagation can take 5–60 minutes.';
        try {
          const dom = row.custom_domain.toLowerCase();
          const cnameRes = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(dom)}&type=CNAME`, {
            headers: { Accept: 'application/dns-json' },
          });
          if (cnameRes.ok) {
            const cnameData = (await cnameRes.json()) as { Answer?: Array<{ data: string }> };
            const pointsToShopcom = (cnameData.Answer || []).some((a) =>
              a.data.toLowerCase().includes('shopcom.in')
            );
            if (pointsToShopcom) {
              verified = true;
              note = `CNAME verified! ${dom} points to shopcom.in.`;
            }
          }
          if (!verified) {
            const txtRes = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_shopcom.${dom}`)}&type=TXT`, {
              headers: { Accept: 'application/dns-json' },
            });
            if (txtRes.ok) {
              const txtData = (await txtRes.json()) as { Answer?: Array<{ data: string }> };
              if ((txtData.Answer || []).some((a) => a.data.includes(token))) {
                verified = true;
                note = `TXT ownership record verified for ${dom}!`;
              }
            }
          }
        } catch {
          note = 'Could not reach DNS resolver right now. Check your CNAME/TXT records and try again.';
        }
        const nextStatus = verified ? 'verified' : 'pending_dns';
        await db.run(
          'UPDATE clients SET domain_status = ?, dns_verify_token = ? WHERE id = ?',
          nextStatus, token, m.id
        );
        return json({ verified, domainStatus: nextStatus, dnsVerifyToken: token, message: note });
      }

      // Products CRUD (with image upload to R2/local or URL)
      m = method === 'POST' ? matchPattern('/api/clients/:id/products', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        if (!String(b.name || '').trim() || Number(b.price) <= 0) {
          return json({ error: 'Product name and positive price are required.' }, 400);
        }
        const uploadedImg = await saveLogoDataUrl(typeof b.imageDataUrl === 'string' ? b.imageDataUrl : undefined, m.id, media);
        const imageUrl = uploadedImg || sanitizeLogoUrl(typeof b.imageUrl === 'string' ? b.imageUrl : '');
        const prodId = randomId('prd');
        await db.run(
          'INSERT INTO client_products (id, client_id, name, sku, category, price, compare_at_price, stock, description, image_url, is_published, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
          prodId, m.id, String(b.name).trim(), String(b.sku || `SKU-${randomDigits(1000, 9999)}`).trim(),
          String(b.category || 'General').trim(), Number(b.price), Number(b.compareAtPrice || 0),
          Number(b.stock || 10), String(b.description || '').trim(), imageUrl, new Date().toISOString()
        );
        return json({ ok: true, id: prodId, imageUrl }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/clients/:id/products/:prodId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        const uploadedImg = await saveLogoDataUrl(typeof b.imageDataUrl === 'string' ? b.imageDataUrl : undefined, m.id, media);
        const nextImg = uploadedImg || (typeof b.imageUrl === 'string' ? sanitizeLogoUrl(b.imageUrl) : null);
        await db.run(
          `UPDATE client_products SET
            name = COALESCE(?, name),
            category = COALESCE(?, category),
            price = COALESCE(?, price),
            compare_at_price = COALESCE(?, compare_at_price),
            stock = COALESCE(?, stock),
            description = COALESCE(?, description),
            image_url = COALESCE(?, image_url),
            is_published = COALESCE(?, is_published)
          WHERE id = ? AND client_id = ?`,
          typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null,
          typeof b.category === 'string' && b.category.trim() ? b.category.trim() : null,
          b.price !== undefined ? Number(b.price) : null,
          b.compareAtPrice !== undefined ? Number(b.compareAtPrice) : null,
          b.stock !== undefined ? Number(b.stock) : null,
          typeof b.description === 'string' ? b.description.trim() : null,
          nextImg,
          typeof b.isPublished === 'boolean' ? (b.isPublished ? 1 : 0) : null,
          m.prodId, m.id
        );
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/products/:prodId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM client_products WHERE id = ? AND client_id = ?', m.prodId, m.id);
        return json({ ok: true });
      }

      // Homepage Builder Sections (All 7 types from imaginarygifts/website)
      m = method === 'POST' ? matchPattern('/api/clients/:id/sections', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        const sectionType = String(b.sectionType || 'banner');
        const title = String(b.title || '').trim() || (sectionType === 'spacer' ? 'Spacer' : '');
        if (!title) return json({ error: 'Section title is required.' }, 400);
        const max = (await db.get<{ m: number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM homepage_sections WHERE client_id = ?', m.id))?.m ?? 0;
        const secId = randomId('sec');
        const configJson = JSON.stringify(b.config && typeof b.config === 'object' ? b.config : {});
        await db.run(
          'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, config_json, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
          secId, m.id, sectionType, title, String(b.subtitle || '').trim(), String(b.ctaLabel || 'Explore').trim(), configJson, max + 1
        );
        return json({ ok: true, id: secId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/clients/:id/sections/:secId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        await db.run(
          `UPDATE homepage_sections SET
            title = COALESCE(?, title),
            subtitle = COALESCE(?, subtitle),
            cta_label = COALESCE(?, cta_label),
            config_json = COALESCE(?, config_json),
            is_visible = COALESCE(?, is_visible),
            sort_order = COALESCE(?, sort_order)
          WHERE id = ? AND client_id = ?`,
          typeof b.title === 'string' && b.title.trim() ? b.title.trim() : null,
          typeof b.subtitle === 'string' ? b.subtitle.trim() : null,
          typeof b.ctaLabel === 'string' ? b.ctaLabel.trim() : null,
          b.config && typeof b.config === 'object' ? JSON.stringify(b.config) : null,
          typeof b.isVisible === 'boolean' ? (b.isVisible ? 1 : 0) : null,
          b.sortOrder !== undefined ? Number(b.sortOrder) : null,
          m.secId, m.id
        );
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/sections/:secId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM homepage_sections WHERE id = ? AND client_id = ?', m.secId, m.id);
        return json({ ok: true });
      }

      // Store Coupons CRUD
      m = method === 'POST' ? matchPattern('/api/clients/:id/coupons', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        const title = String(b.title || code).trim();
        const discountValue = Number(b.discountValue || 0);
        if (!code || discountValue <= 0) return json({ error: 'Coupon code and positive discount value are required.' }, 400);
        const cpnId = randomId('cpn');
        await db.run(
          'INSERT INTO client_coupons (id, client_id, code, title, discount_type, discount_value, min_order_amount, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
          cpnId, m.id, code, title, b.discountType === 'flat' ? 'flat' : 'percent',
          discountValue, Math.max(0, Number(b.minOrderAmount || 0)), new Date().toISOString()
        );
        return json({ ok: true, id: cpnId }, 201);
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/coupons/:couponId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM client_coupons WHERE id = ? AND client_id = ?', m.couponId, m.id);
        return json({ ok: true });
      }

      // Store Reviews moderation
      m = method === 'PATCH' ? matchPattern('/api/clients/:id/reviews/:reviewId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<{ isApproved?: boolean }>(request);
        await db.run('UPDATE client_reviews SET is_approved = ? WHERE id = ? AND client_id = ?', b.isApproved ? 1 : 0, m.reviewId, m.id);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/reviews/:reviewId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM client_reviews WHERE id = ? AND client_id = ?', m.reviewId, m.id);
        return json({ ok: true });
      }

      // Accounting (Debtors / Creditors)
      m = method === 'POST' ? matchPattern('/api/clients/:id/accounting', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        if (!String(b.partyName || '').trim() || Number(b.amount) <= 0) {
          return json({ error: 'Party name and positive amount are required.' }, 400);
        }
        const accId = randomId('acc');
        const now = new Date().toISOString();
        await db.run(
          'INSERT INTO accounting_entries (id, client_id, entry_type, party_name, party_phone, reference_no, amount, tax_amount, due_date, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          accId, m.id, String(b.entryType || 'invoice_debtor'), String(b.partyName).trim(),
          String(b.partyPhone || '').trim(), String(b.referenceNo || `INV-${randomDigits(100, 999)}`).trim(),
          Number(b.amount), Number(b.taxAmount || 0), String(b.dueDate || now.slice(0, 10)),
          String(b.status || 'unpaid'), String(b.notes || '').trim(), now
        );
        return json({ ok: true, id: accId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/clients/:id/accounting/:accId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const { status } = await readJson<{ status: string }>(request);
        await db.run('UPDATE accounting_entries SET status = ? WHERE id = ? AND client_id = ?', status, m.accId, m.id);
        return json({ ok: true });
      }

      // Wallet recharge & withdrawal
      m = method === 'POST' ? matchPattern('/api/clients/:id/wallet/recharge', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const amount = Number((await readJson<{ amount?: number }>(request)).amount || 0);
        if (amount < 100 || amount > 500000) return json({ error: 'Enter amount between ₹100 and ₹5,00,000.' }, 400);
        const txId = randomId('tx');
        await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', amount, m.id);
        await db.run(
          "INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES (?, ?, 'wallet_recharge', ?, ?, 0, 'credit', 'completed', ?, ?, ?)",
          txId, m.id, amount, amount, `Wallet recharge (Razorpay ${isRazorpayConfigured(env) ? 'Live' : 'Sandbox'})`, randomId('rzp'), new Date().toISOString()
        );
        return json({ ok: true, txId });
      }

      m = method === 'POST' ? matchPattern('/api/clients/:id/wallet/withdraw', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const amount = Number((await readJson<{ amount?: number }>(request)).amount || 0);
        if (amount < 100) return json({ error: 'Minimum withdrawal is ₹100.' }, 400);
        const client = await db.get<{ wallet_balance: number; bank_account_number: string; bank_ifsc: string; upi_id: string }>(
          'SELECT wallet_balance, bank_account_number, bank_ifsc, upi_id FROM clients WHERE id = ?', m.id
        );
        if (!client) return json({ error: 'Client not found.' }, 404);
        if (!client.bank_account_number && !client.upi_id) {
          return json({ error: 'Add bank account or UPI details in Store & Bank Settings first.' }, 400);
        }
        if (client.wallet_balance < amount) return json({ error: 'Insufficient wallet balance.' }, 400);
        const txId = randomId('tx');
        await db.run('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?', amount, m.id);
        await db.run(
          "INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES (?, ?, 'withdrawal_request', ?, ?, 0, 'debit', 'pending', ?, ?, ?)",
          txId, m.id, amount, amount, `Bank withdrawal (${client.bank_ifsc || client.upi_id})`, `WD-${randomDigits(1000, 9999)}`, new Date().toISOString()
        );
        return json({ ok: true, txId }, 201);
      }

      // Orders
      m = method === 'POST' ? matchPattern('/api/clients/:id/orders', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', m.id);
        if (!client) return json({ error: 'Client not found.' }, 404);
        if (client.billing_status === 'trial') {
          return json({ error: 'Live orders cannot be placed on a 10-day Free Trial. Upgrade your plan first.' }, 403);
        }
        const b = await readJson<Record<string, unknown>>(request);
        const amt = Number(b.totalAmount || 0);
        if (!String(b.customerName || '').trim() || amt <= 0) {
          return json({ error: 'Customer name and positive order total are required.' }, 400);
        }
        const settings = await getPlatformSettings(db, env);
        const now = new Date().toISOString();
        const orderNum = `ORD-${randomDigits(1000, 9999)}`;
        let payMethod = 'cod';
        let payStatus = 'pending';
        let disb = 'na';
        if (client.razorpay_mode === 'shopcom' && client.allow_shopcom_razorpay) {
          const fee = Number(((amt * settings.razorpayPlatformFeePercent) / 100).toFixed(2));
          const net = Number((amt - fee).toFixed(2));
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', net, m.id);
          await db.run(
            "INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES (?, ?, 'razorpay_collection', ?, ?, ?, 'credit', 'completed', ?, ?, ?)",
            randomId('tx'), m.id, net, amt, fee, `Order #${orderNum} via ShopCom Razorpay (${settings.razorpayPlatformFeePercent}% fee)`, orderNum, now
          );
          payMethod = 'shopcom_razorpay';
          payStatus = 'paid';
          disb = 'credited_to_wallet';
        } else if (client.razorpay_mode === 'own') {
          payMethod = 'own_razorpay';
          payStatus = 'paid';
        }
        const ordId = randomId('ord');
        await db.run(
          'INSERT INTO client_orders (id, client_id, order_number, customer_name, customer_phone, items_summary, total_amount, payment_method, payment_status, shipping_mode, shipping_status, awb_number, shipping_fee_charged, disbursement_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          ordId, m.id, orderNum, String(b.customerName).trim(), normalizePhone(String(b.customerPhone || '')),
          String(b.itemsSummary || 'Store Order').trim(), amt, payMethod, payStatus,
          b.dispatchNow && client.shiprocket_mode === 'shopcom' ? 'shopcom_shiprocket' : 'manual',
          b.dispatchNow ? 'dispatched' : 'new',
          b.dispatchNow ? `SR${randomDigits(10000000, 99999999)}` : '',
          b.dispatchNow && client.shiprocket_mode === 'shopcom' ? 120 : 0,
          disb, now
        );
        return json({ ok: true, id: ordId, orderNumber: orderNum }, 201);
      }

      // Media upload to R2 / local
      m = method === 'POST' ? matchPattern('/api/clients/:id/media', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        if (!media) return json({ error: 'R2 media bucket is not configured.' }, 503);
        const body = await readJson<{ filename?: string; contentType?: string; base64Data?: string }>(request);
        if (!body.filename || !body.base64Data) return json({ error: 'filename and base64Data required.' }, 400);
        const b64 = body.base64Data.includes(',') ? body.base64Data.split(',')[1] : body.base64Data;
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (bytes.byteLength > 5 * 1024 * 1024) return json({ error: 'File exceeds 5 MB limit.' }, 400);
        const safe = body.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
        const key = `clients/${m.id}/${Date.now()}_${safe}`;
        await media.put(key, bytes, body.contentType || 'application/octet-stream');
        const addedMb = Number((bytes.byteLength / (1024 * 1024)).toFixed(3));
        await db.run('UPDATE clients SET storage_used_mb = storage_used_mb + ? WHERE id = ?', addedMb, m.id);
        return json({ ok: true, key, url: `/media/${key}` }, 201);
      }
    }

    // ==========================================
    // ADMIN / OWNER BACKEND ROUTES
    // ==========================================
    if (pathname.startsWith('/api/owner/')) {
      if (!session) return json({ error: 'Admin sign-in required.' }, 401);
      if (session.role !== 'owner') return json({ error: 'ShopCom Admin access required.' }, 403);

      if (method === 'GET' && pathname === '/api/owner/overview') {
        const clientRows = await db.all<Record<string, unknown>>(
          'SELECT c.*, p.name as plan_name, p.product_type FROM clients c LEFT JOIN plans p ON c.plan_id = p.id ORDER BY c.created_at DESC'
        );
        const secretsRows = await db.all<Record<string, unknown>>('SELECT * FROM client_secrets');
        const secretMap = new Map(secretsRows.map((s) => [String(s.client_id), s]));
        const clients = clientRows.map((r) => mapClientRow(r, secretMap.get(String(r.id))));

        const templateRows = await db.all<Record<string, unknown>>('SELECT * FROM website_templates ORDER BY created_at ASC');
        const templateMap = new Map(templateRows.map((t) => [String(t.id), t]));
        const productRows = await db.all<Record<string, unknown>>('SELECT * FROM products ORDER BY sort_order ASC, created_at ASC');
        const products = productRows.map((p) => mapProductRow(p, templateMap));
        const templates = templateRows.map((t) =>
          mapTemplateRow(t, products.filter((p) => p.templateId === String(t.id)).length)
        );
        const plans = (await db.all<Record<string, unknown>>('SELECT * FROM plans ORDER BY sort_order ASC')).map(mapPlanRow);
        const offers = (await db.all<Record<string, unknown>>('SELECT * FROM offers')).map((o) => ({
          id: String(o.id), code: String(o.code), title: String(o.title), discountType: String(o.discount_type),
          discountValue: Number(o.discount_value), applicablePlanId: o.applicable_plan_id ? String(o.applicable_plan_id) : null,
          isActive: Boolean(o.is_active), validUntil: String(o.valid_until),
        }));
        const transactions = (await db.all<Record<string, unknown>>(
          'SELECT w.*, c.business_name as client_name FROM wallet_transactions w LEFT JOIN clients c ON w.client_id = c.id ORDER BY w.created_at DESC LIMIT 150'
        )).map((t) => ({
          id: t.id, clientId: t.client_id, clientName: t.client_name, txType: t.tx_type, amount: Number(t.amount),
          grossAmount: Number(t.gross_amount), feeAmount: Number(t.fee_amount), direction: t.direction,
          status: t.status, description: t.description, referenceId: t.reference_id, createdAt: t.created_at,
        }));
        const orders = (await db.all<Record<string, unknown>>(
          'SELECT o.*, c.business_name as client_name FROM client_orders o LEFT JOIN clients c ON o.client_id = c.id ORDER BY o.created_at DESC LIMIT 150'
        )).map((o) => ({
          id: o.id, clientId: o.client_id, clientName: o.client_name, orderNumber: o.order_number,
          customerName: o.customer_name, customerPhone: o.customer_phone, itemsSummary: o.items_summary,
          totalAmount: Number(o.total_amount), paymentMethod: o.payment_method, paymentStatus: o.payment_status,
          shippingMode: o.shipping_mode, shippingStatus: o.shipping_status, awbNumber: o.awb_number,
          shippingFeeCharged: Number(o.shipping_fee_charged), disbursementStatus: o.disbursement_status, createdAt: o.created_at,
        }));
        const enquiries = (await db.all<Record<string, unknown>>('SELECT * FROM enquiries ORDER BY created_at DESC')).map((e) => ({
          id: e.id, name: e.name, phone: e.phone, email: e.email, subject: e.subject, message: e.message, status: e.status, createdAt: e.created_at,
        }));

        return json({
          clients,
          products,
          templates,
          plans,
          offers,
          transactions,
          orders,
          enquiries,
          runtime,
          mediaMode: media?.mode || 'none',
          settings: {
            ...(await getPlatformSettings(db, env)),
            ownerPasscodeEnvLocked: Boolean((env.OWNER_ADMIN_PASSCODE || '').trim()),
          },
        });
      }

      // Dynamic ShopCom Products CRUD (portfolio, booking, restaurant, catalogue, e-commerce, etc.)
      if (method === 'POST' && pathname === '/api/owner/products') {
        const b = await readJson<Record<string, unknown>>(request);
        const name = String(b.name || '').trim();
        if (!name) return json({ error: 'Product name is required.' }, 400);
        const slug = cleanSubdomain(String(b.slug || name)) || `product-${randomDigits(100, 999)}`;
        const id = cleanSubdomain(String(b.id || slug)).replace(/-/g, '_') || randomId('prod');
        const dup = await db.get('SELECT id FROM products WHERE id = ? OR slug = ?', id, slug);
        if (dup) return json({ error: 'A product with that name/slug already exists.' }, 409);
        const rawImages = Array.isArray(b.images) ? b.images : [];
        const cleanImages = rawImages.map((u) => sanitizeLogoUrl(String(u))).filter(Boolean);
        if (typeof b.imageDataUrl === 'string' && b.imageDataUrl) {
          const uploaded = await saveLogoDataUrl(b.imageDataUrl, `products_${id}`, media);
          if (uploaded) cleanImages.push(uploaded);
        }
        const rawVideos = Array.isArray(b.videos) ? b.videos : [];
        const cleanVideos = rawVideos
          .map((v) => {
            const obj = v as Record<string, unknown>;
            const u = sanitizeVideoUrl(String(obj.url || ''));
            if (!u) return null;
            return {
              id: String(obj.id || randomId('vid')),
              title: String(obj.title || 'Demo Video').trim(),
              url: u,
              thumbnailUrl: sanitizeLogoUrl(String(obj.thumbnailUrl || '')),
            };
          })
          .filter(Boolean);
        const rawFeatures = Array.isArray(b.features) ? b.features : [];
        const cleanFeatures = rawFeatures.map((f) => String(f || '').trim()).filter(Boolean);
        const now = new Date().toISOString();
        const maxSort = (await db.get<{ m: number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM products'))?.m ?? 0;
        await db.run(
          `INSERT INTO products (id, slug, name, category, tagline, description, images_json, videos_json, features_json, template_id, is_active, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, slug, name, String(b.category || 'website').trim(),
          String(b.tagline || '').trim(), String(b.description || '').trim(),
          JSON.stringify(cleanImages), JSON.stringify(cleanVideos), JSON.stringify(cleanFeatures),
          b.templateId ? String(b.templateId) : null,
          b.isActive === false ? 0 : 1,
          b.sortOrder !== undefined ? Number(b.sortOrder) : maxSort + 1,
          now, now
        );
        return json({ ok: true, id, slug }, 201);
      }

      let pm = method === 'PATCH' ? matchPattern('/api/owner/products/:id', pathname) : null;
      if (pm) {
        const existing = await db.get<Record<string, unknown>>('SELECT * FROM products WHERE id = ?', pm.id);
        if (!existing) return json({ error: 'Product not found.' }, 404);
        const b = await readJson<Record<string, unknown>>(request);
        let nextImages: string[] | null = null;
        if (Array.isArray(b.images)) {
          nextImages = b.images.map((u) => sanitizeLogoUrl(String(u))).filter(Boolean);
        }
        if (typeof b.imageDataUrl === 'string' && b.imageDataUrl) {
          const uploaded = await saveLogoDataUrl(b.imageDataUrl, `products_${pm.id}`, media);
          if (uploaded) {
            nextImages = [...(nextImages ?? parseJsonSafe<string[]>(existing.images_json, [])), uploaded];
          }
        }
        let nextVideosJson: string | null = null;
        if (Array.isArray(b.videos)) {
          const cleanVideos = b.videos
            .map((v) => {
              const obj = v as Record<string, unknown>;
              const u = sanitizeVideoUrl(String(obj.url || ''));
              if (!u) return null;
              return {
                id: String(obj.id || randomId('vid')),
                title: String(obj.title || 'Demo Video').trim(),
                url: u,
                thumbnailUrl: sanitizeLogoUrl(String(obj.thumbnailUrl || '')),
              };
            })
            .filter(Boolean);
          nextVideosJson = JSON.stringify(cleanVideos);
        }
        const nextFeaturesJson = Array.isArray(b.features)
          ? JSON.stringify(b.features.map((f) => String(f || '').trim()).filter(Boolean))
          : null;
        await db.run(
          `UPDATE products SET
            name = COALESCE(?, name),
            category = COALESCE(?, category),
            tagline = COALESCE(?, tagline),
            description = COALESCE(?, description),
            images_json = COALESCE(?, images_json),
            videos_json = COALESCE(?, videos_json),
            features_json = COALESCE(?, features_json),
            template_id = ?,
            is_active = COALESCE(?, is_active),
            sort_order = COALESCE(?, sort_order),
            updated_at = ?
           WHERE id = ?`,
          typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null,
          typeof b.category === 'string' ? b.category.trim() : null,
          typeof b.tagline === 'string' ? b.tagline.trim() : null,
          typeof b.description === 'string' ? b.description.trim() : null,
          nextImages ? JSON.stringify(nextImages) : null,
          nextVideosJson,
          nextFeaturesJson,
          b.templateId !== undefined ? (b.templateId ? String(b.templateId) : null) : (existing.template_id ? String(existing.template_id) : null),
          typeof b.isActive === 'boolean' ? (b.isActive ? 1 : 0) : null,
          b.sortOrder !== undefined ? Number(b.sortOrder) : null,
          new Date().toISOString(),
          pm.id
        );
        return json({ ok: true });
      }

      pm = method === 'DELETE' ? matchPattern('/api/owner/products/:id', pathname) : null;
      if (pm) {
        await db.run('DELETE FROM products WHERE id = ?', pm.id);
        return json({ ok: true });
      }

      // Website Templates CRUD + ZIP Upload
      if (method === 'POST' && pathname === '/api/owner/templates') {
        const b = await readJson<Record<string, unknown>>(request);
        const name = String(b.name || '').trim();
        if (!name) return json({ error: 'Template name is required.' }, 400);
        const slug = cleanSubdomain(String(b.slug || name)) || `tpl-${randomDigits(100, 999)}`;
        const dup = await db.get('SELECT id FROM website_templates WHERE slug = ?', slug);
        if (dup) return json({ error: 'A template with that slug already exists.' }, 409);

        const id = randomId('tpl');
        const uploadedPreview = await saveLogoDataUrl(
          typeof b.previewImageDataUrl === 'string' ? b.previewImageDataUrl : undefined,
          `templates_${id}`,
          media
        );
        const previewImageUrl = uploadedPreview || sanitizeLogoUrl(typeof b.previewImageUrl === 'string' ? b.previewImageUrl : '');
        let zipMediaKey = '';
        let zipSizeBytes = 0;
        let fileCount = 0;
        let manifest: Record<string, unknown> = {};

        if (typeof b.zipBase64 === 'string' && b.zipBase64.trim()) {
          if (!media) return json({ error: 'Media storage is not configured to store template ZIPs.' }, 503);
          const rawBytes = decodeBase64ToBytes(b.zipBase64);
          const inspected = await validateAndInspectTemplateZip(rawBytes);
          zipMediaKey = `templates/${id}_${slug}.zip`;
          await media.put(zipMediaKey, inspected.bytes, 'application/zip');
          zipSizeBytes = inspected.bytes.byteLength;
          fileCount = inspected.fileCount;
          manifest = inspected.manifest;
        }

        const now = new Date().toISOString();
        await db.run(
          `INSERT INTO website_templates (id, slug, name, category, description, version, preview_image_url, engine, zip_media_key, zip_size_bytes, file_count, manifest_json, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          id, slug, name, String(b.category || 'ecommerce').trim(),
          String(b.description || '').trim(), String(b.version || '1.0.0').trim(),
          previewImageUrl, 'zip_static', zipMediaKey, zipSizeBytes, fileCount,
          JSON.stringify(manifest), now, now
        );
        return json({ ok: true, id, slug, fileCount, zipSizeBytes }, 201);
      }

      pm = method === 'PATCH' ? matchPattern('/api/owner/templates/:id', pathname) : null;
      if (pm) {
        const existing = await db.get<Record<string, unknown>>('SELECT * FROM website_templates WHERE id = ?', pm.id);
        if (!existing) return json({ error: 'Template not found.' }, 404);
        const b = await readJson<Record<string, unknown>>(request);
        const uploadedPreview = await saveLogoDataUrl(
          typeof b.previewImageDataUrl === 'string' ? b.previewImageDataUrl : undefined,
          `templates_${pm.id}`,
          media
        );
        const previewImageUrl = uploadedPreview || (typeof b.previewImageUrl === 'string' ? sanitizeLogoUrl(b.previewImageUrl) : null);

        let zipMediaKey: string | null = null;
        let zipSizeBytes: number | null = null;
        let fileCount: number | null = null;
        let manifestJson: string | null = null;

        if (typeof b.zipBase64 === 'string' && b.zipBase64.trim()) {
          if (!media) return json({ error: 'Media storage is not configured to store template ZIPs.' }, 503);
          const rawBytes = decodeBase64ToBytes(b.zipBase64);
          const inspected = await validateAndInspectTemplateZip(rawBytes);
          zipMediaKey = `templates/${pm.id}_${String(existing.slug)}_${Date.now()}.zip`;
          await media.put(zipMediaKey, inspected.bytes, 'application/zip');
          zipSizeBytes = inspected.bytes.byteLength;
          fileCount = inspected.fileCount;
          manifestJson = JSON.stringify(inspected.manifest);
        }

        await db.run(
          `UPDATE website_templates SET
            name = COALESCE(?, name),
            category = COALESCE(?, category),
            description = COALESCE(?, description),
            version = COALESCE(?, version),
            preview_image_url = COALESCE(?, preview_image_url),
            zip_media_key = COALESCE(?, zip_media_key),
            zip_size_bytes = COALESCE(?, zip_size_bytes),
            file_count = COALESCE(?, file_count),
            manifest_json = COALESCE(?, manifest_json),
            is_active = COALESCE(?, is_active),
            updated_at = ?
           WHERE id = ?`,
          typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null,
          typeof b.category === 'string' ? b.category.trim() : null,
          typeof b.description === 'string' ? b.description.trim() : null,
          typeof b.version === 'string' && b.version.trim() ? b.version.trim() : null,
          previewImageUrl,
          zipMediaKey,
          zipSizeBytes,
          fileCount,
          manifestJson,
          typeof b.isActive === 'boolean' ? (b.isActive ? 1 : 0) : null,
          new Date().toISOString(),
          pm.id
        );
        return json({ ok: true });
      }

      pm = method === 'DELETE' ? matchPattern('/api/owner/templates/:id', pathname) : null;
      if (pm) {
        const existing = await db.get<{ engine: string; zip_media_key: string }>(
          'SELECT engine, zip_media_key FROM website_templates WHERE id = ?', pm.id
        );
        if (!existing) return json({ error: 'Template not found.' }, 404);
        if (existing.engine === 'builtin_ecommerce') {
          return json({ error: 'The built-in Full E-Commerce template cannot be deleted.' }, 400);
        }
        if (existing.zip_media_key && media) {
          await media.delete(existing.zip_media_key).catch(() => {});
        }
        await db.run('DELETE FROM website_templates WHERE id = ?', pm.id);
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/clients') {
        const b = await readJson<Record<string, string>>(request);
        if (!b.businessName?.trim() || !b.ownerName?.trim() || !b.email?.trim() || !b.phone?.trim() || !b.password || !b.planId) {
          return json({ error: 'All client fields are required.' }, 400);
        }
        const slug = cleanSubdomain(b.subdomain || b.businessName);
        const phone = normalizePhone(b.phone);
        const email = b.email.trim().toLowerCase();
        const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ?', b.planId);
        if (!plan) return json({ error: 'Plan not found.' }, 404);
        const dup = await db.get('SELECT id FROM clients WHERE subdomain = ? OR phone = ? OR lower(email) = ?', slug, phone, email);
        if (dup) return json({ error: 'Subdomain, email, or phone already exists.' }, 409);

        const clientId = randomId('cli');
        const isTrial = b.billingStatus === 'trial';
        await db.run(
          `INSERT INTO clients (
            id, business_name, owner_name, username, email, phone, password_hash,
            plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
            subdomain, domain_status, storage_used_mb, storage_limit_mb,
            traffic_used_gb, traffic_limit_gb, wallet_balance,
            allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp,
            razorpay_mode, shiprocket_mode, whatsapp_mode
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'subdomain_active', 0, ?, 0, ?, 0, 0, 0, 0, 'disabled', 'disabled', 'disabled')`,
          clientId, b.businessName.trim(), b.ownerName.trim(), slug, email, phone,
          await hashPassword(b.password), b.planId, b.billingStatus || 'active',
          isTrial ? new Date(Date.now() + 10 * 86400000).toISOString() : null,
          !isTrial ? new Date(Date.now() + 365 * 86400000).toISOString() : null,
          new Date().toISOString(), slug, Number(plan.storage_limit_mb), Number(plan.traffic_limit_gb)
        );
        await db.run('INSERT INTO client_secrets (client_id) VALUES (?)', clientId);
        return json({ ok: true, id: clientId }, 201);
      }

      let m = method === 'PATCH' ? matchPattern('/api/owner/clients/:id', pathname) : null;
      if (m) {
        const existing = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', m.id);
        if (!existing) return json({ error: 'Client not found.' }, 404);
        const b = await readJson<Record<string, unknown>>(request);
        const allowRzp = b.allowShopcomRazorpay !== undefined ? (b.allowShopcomRazorpay ? 1 : 0) : Number(existing.allow_shopcom_razorpay);
        const allowSr = b.allowShopcomShiprocket !== undefined ? (b.allowShopcomShiprocket ? 1 : 0) : Number(existing.allow_shopcom_shiprocket);
        const allowWa = b.allowShopcomWhatsapp !== undefined ? (b.allowShopcomWhatsapp ? 1 : 0) : Number(existing.allow_shopcom_whatsapp);

        // Revoking permission immediately disables ShopCom API mode on the client
        const rzpMode = !allowRzp && existing.razorpay_mode === 'shopcom' ? 'disabled' : String(existing.razorpay_mode);
        const srMode = !allowSr && existing.shiprocket_mode === 'shopcom' ? 'disabled' : String(existing.shiprocket_mode);
        const waMode = !allowWa && existing.whatsapp_mode === 'shopcom' ? 'disabled' : String(existing.whatsapp_mode);

        await db.run(
          `UPDATE clients SET
            plan_id = COALESCE(?, plan_id),
            billing_status = COALESCE(?, billing_status),
            domain_status = COALESCE(?, domain_status),
            storage_limit_mb = COALESCE(?, storage_limit_mb),
            traffic_limit_gb = COALESCE(?, traffic_limit_gb),
            allow_shopcom_razorpay = ?, allow_shopcom_shiprocket = ?, allow_shopcom_whatsapp = ?,
            razorpay_mode = ?, shiprocket_mode = ?, whatsapp_mode = ?
          WHERE id = ?`,
          b.planId ? String(b.planId) : null, b.billingStatus ? String(b.billingStatus) : null,
          b.domainStatus ? String(b.domainStatus) : null,
          b.storageLimitMb !== undefined ? Number(b.storageLimitMb) : null,
          b.trafficLimitGb !== undefined ? Number(b.trafficLimitGb) : null,
          allowRzp, allowSr, allowWa, rzpMode, srMode, waMode, m.id
        );
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/clients/:id/password', pathname) : null;
      if (m) {
        const pw = String((await readJson<{ password?: string }>(request)).password || '');
        if (pw.length < 6) return json({ error: 'Password must be at least 6 characters.' }, 400);
        await db.run('UPDATE clients SET password_hash = ? WHERE id = ?', await hashPassword(pw), m.id);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/clients/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM clients WHERE id = ?', m.id);
        return json({ ok: true });
      }

      m = method === 'POST' ? matchPattern('/api/owner/clients/:id/wallet-adjust', pathname) : null;
      if (m) {
        const b = await readJson<{ amount: number; direction: 'credit' | 'debit'; description?: string }>(request);
        const amt = Number(b.amount || 0);
        if (amt <= 0) return json({ error: 'Positive amount required.' }, 400);
        if (b.direction === 'credit') {
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', amt, m.id);
        } else {
          await db.run('UPDATE clients SET wallet_balance = MAX(0, wallet_balance - ?) WHERE id = ?', amt, m.id);
        }
        await db.run(
          "INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES (?, ?, 'owner_adjustment', ?, ?, 0, ?, 'completed', ?, 'ADMIN', ?)",
          randomId('tx'), m.id, amt, amt, b.direction, b.description || 'Admin adjustment', new Date().toISOString()
        );
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/withdrawals/:txId', pathname) : null;
      if (m) {
        const { action } = await readJson<{ action: 'approve' | 'reject' }>(request);
        const tx = await db.get<Record<string, unknown>>('SELECT * FROM wallet_transactions WHERE id = ?', m.txId);
        if (!tx || tx.tx_type !== 'withdrawal_request' || tx.status !== 'pending') {
          return json({ error: 'Pending withdrawal not found.' }, 404);
        }
        if (action === 'approve') {
          await db.run("UPDATE wallet_transactions SET status = 'completed', tx_type = 'withdrawal_paid' WHERE id = ?", m.txId);
        } else {
          await db.run("UPDATE wallet_transactions SET status = 'rejected' WHERE id = ?", m.txId);
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', Number(tx.amount), String(tx.client_id));
        }
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/plans') {
        const b = await readJson<Record<string, unknown>>(request);
        if (!String(b.name || '').trim()) return json({ error: 'Plan name required.' }, 400);
        const pId = b.id ? String(b.id) : randomId('plan');
        const productId = String(b.productId || b.productType || 'simple_catalogue');
        const features = Array.isArray(b.features)
          ? b.features.map((f) => String(f || '').trim()).filter(Boolean)
          : ['Free *.shopcom.in subdomain', 'Custom domain DNS support', 'Full Admin dashboard'];
        const maxSort = (await db.get<{ m: number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM plans'))?.m ?? 0;
        await db.run(
          'INSERT OR REPLACE INTO plans (id, product_id, name, product_type, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          pId, productId, String(b.name).trim(), productId,
          String(b.audience || 'For businesses').trim(),
          String(b.tagline || 'Launch live on shopcom.in').trim(),
          Number(b.firstYearPrice || 5000), Number(b.renewalPrice || 500),
          Number(b.storageLimitMb || 1024), Number(b.trafficLimitGb || 25),
          Number(b.trialDays ?? 10),
          JSON.stringify(features),
          b.isActive === false ? 0 : 1,
          b.sortOrder !== undefined ? Number(b.sortOrder) : maxSort + 1
        );
        return json({ ok: true, id: pId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/plans/:id', pathname) : null;
      if (m) {
        const b = await readJson<Record<string, unknown>>(request);
        await db.run(
          `UPDATE plans SET
            product_id = COALESCE(?, product_id),
            product_type = COALESCE(?, product_type),
            name = COALESCE(?, name),
            audience = COALESCE(?, audience),
            tagline = COALESCE(?, tagline),
            first_year_price = COALESCE(?, first_year_price),
            renewal_price = COALESCE(?, renewal_price),
            storage_limit_mb = COALESCE(?, storage_limit_mb),
            traffic_limit_gb = COALESCE(?, traffic_limit_gb),
            trial_days = COALESCE(?, trial_days),
            features_json = COALESCE(?, features_json),
            is_active = COALESCE(?, is_active)
           WHERE id = ?`,
          b.productId ? String(b.productId) : null,
          b.productId ? String(b.productId) : null,
          typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null,
          typeof b.audience === 'string' ? b.audience.trim() : null,
          typeof b.tagline === 'string' ? b.tagline.trim() : null,
          b.firstYearPrice !== undefined ? Number(b.firstYearPrice) : null,
          b.renewalPrice !== undefined ? Number(b.renewalPrice) : null,
          b.storageLimitMb !== undefined ? Number(b.storageLimitMb) : null,
          b.trafficLimitGb !== undefined ? Number(b.trafficLimitGb) : null,
          b.trialDays !== undefined ? Number(b.trialDays) : null,
          Array.isArray(b.features) ? JSON.stringify(b.features.map((f) => String(f || '').trim()).filter(Boolean)) : null,
          b.isActive !== undefined ? (b.isActive ? 1 : 0) : null,
          m.id
        );
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/plans/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM plans WHERE id = ?', m.id);
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/offers') {
        const b = await readJson<Record<string, unknown>>(request);
        if (!String(b.code || '').trim() || !String(b.title || '').trim()) {
          return json({ error: 'Offer code and title are required.' }, 400);
        }
        const oId = randomId('offer');
        await db.run(
          'INSERT INTO offers (id, code, title, discount_type, discount_value, applicable_plan_id, is_active, valid_until) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
          oId, String(b.code).trim().toUpperCase(), String(b.title).trim(),
          b.discountType === 'flat' ? 'flat' : 'percent', Number(b.discountValue || 10),
          b.applicablePlanId ? String(b.applicablePlanId) : null, String(b.validUntil || '2027-03-31')
        );
        return json({ ok: true, id: oId }, 201);
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/offers/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM offers WHERE id = ?', m.id);
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/enquiries/:id', pathname) : null;
      if (m) {
        const { status } = await readJson<{ status: string }>(request);
        await db.run('UPDATE enquiries SET status = ? WHERE id = ?', status, m.id);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/enquiries/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM enquiries WHERE id = ?', m.id);
        return json({ ok: true });
      }

      if (method === 'PATCH' && pathname === '/api/owner/settings') {
        const b = await readJson<Record<string, number>>(request);
        if (b.razorpayPlatformFeePercent !== undefined) {
          await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'razorpay_platform_fee_percent', String(b.razorpayPlatformFeePercent));
        }
        if (b.shiprocketMarkupPercent !== undefined) {
          await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'shiprocket_markup_percent', String(b.shiprocketMarkupPercent));
        }
        if (b.whatsappMessageRateInr !== undefined) {
          await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'whatsapp_message_rate_inr', String(b.whatsappMessageRateInr));
        }
        return json({ settings: await getPlatformSettings(db, env) });
      }

      if (method === 'POST' && pathname === '/api/owner/change-passcode') {
        if ((env.OWNER_ADMIN_PASSCODE || '').trim()) {
          return json({ error: 'OWNER_ADMIN_PASSCODE is set in Cloudflare Secrets. Update it there.' }, 400);
        }
        const pw = String((await readJson<{ newPasscode?: string }>(request)).newPasscode || '').trim();
        if (pw.length < 6) return json({ error: 'Passcode must be at least 6 characters.' }, 400);
        await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'owner_passcode_hash', await hashPassword(pw));
        return json({ ok: true });
      }
    }

    return json({ error: `Route not found: ${method} ${pathname}` }, 404);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Internal server error.' }, 500);
  }
}
