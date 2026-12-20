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
    planId: String(row.plan_id),
    planName: row.plan_name ? String(row.plan_name) : undefined,
    productType: row.product_type ? String(row.product_type) : undefined,
    billingStatus: String(row.billing_status),
    trialEndsAt: row.trial_ends_at ? String(row.trial_ends_at) : null,
    planRenewsAt: row.plan_renews_at ? String(row.plan_renews_at) : null,
    createdAt: String(row.created_at),
    subdomain: String(row.subdomain),
    customDomain: row.custom_domain ? String(row.custom_domain) : null,
    domainStatus: String(row.domain_status),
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
  };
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

    // Public catalog (ONLY the 2 products)
    if (method === 'GET' && pathname === '/api/public/catalog') {
      const planRows = await db.all<Record<string, unknown>>(
        'SELECT * FROM plans WHERE is_active = 1 ORDER BY sort_order ASC'
      );
      const plans = planRows.map((p) => ({
        id: String(p.id),
        name: String(p.name),
        productType: String(p.product_type),
        audience: String(p.audience),
        tagline: String(p.tagline),
        firstYearPrice: Number(p.first_year_price),
        renewalPrice: Number(p.renewal_price),
        storageLimitMb: Number(p.storage_limit_mb),
        trafficLimitGb: Number(p.traffic_limit_gb),
        trialDays: Number(p.trial_days),
        features: JSON.parse(String(p.features_json || '[]')) as string[],
        isActive: Boolean(p.is_active),
        sortOrder: Number(p.sort_order),
      }));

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

      return json({ plans, offers, settings: await getPlatformSettings(db, env) });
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

    // Multi-tenant resolution endpoint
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
      const products = await db.all(
        'SELECT id, name, sku, category, price, compare_at_price, stock, description FROM client_products WHERE client_id = ? AND is_published = 1',
        String(client.id)
      );
      const sections = await db.all(
        'SELECT id, section_type, title, subtitle, cta_label, sort_order FROM homepage_sections WHERE client_id = ? AND is_visible = 1 ORDER BY sort_order ASC',
        String(client.id)
      );
      return json({
        tenant: {
          id: client.id,
          businessName: client.business_name,
          subdomain: client.subdomain,
          customDomain: client.custom_domain,
          billingStatus: client.billing_status,
          storeTagline: client.store_tagline,
          supportEmail: client.support_email,
          supportPhone: client.support_phone,
        },
        products,
        sections,
      });
    }

    // 2-Minute Launch Registration (Customer Signup + Plan + Subdomain)
    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJson<Record<string, string>>(request);
      const businessName = (body.businessName || '').trim();
      const ownerName = (body.ownerName || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const phone = normalizePhone(body.phone || '');
      const password = body.password || '';
      const planId = (body.planId || '').trim();
      const mode = body.mode === 'paid' ? 'paid' : 'trial';
      const slug = cleanSubdomain(body.subdomain || businessName);
      const customDomain = (body.customDomain || '').trim().toLowerCase() || null;
      const offerCode = (body.offerCode || '').trim().toUpperCase();

      if (!businessName || !ownerName || !email || phone.length !== 10 || password.length < 6 || !planId) {
        return json(
          { error: 'Fill in business name, your name, email, 10-digit WhatsApp number, password (6+ chars), and plan.' },
          400
        );
      }
      if (slug.length < 3 || RESERVED_SUBDOMAINS.has(slug)) {
        return json({ error: 'Choose an available shopcom.in subdomain (at least 3 letters/numbers).' }, 400);
      }

      const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ? AND is_active = 1', planId);
      if (!plan) return json({ error: 'Selected plan not found.' }, 404);

      const baseUser = cleanSubdomain(body.username || email.split('@')[0] || slug).replace(/-/g, '') || slug;
      const username = baseUser.slice(0, 24);
      const dup = await db.get(
        'SELECT id FROM clients WHERE subdomain = ? OR phone = ? OR lower(email) = ? OR username = ?',
        slug,
        phone,
        email,
        username
      );
      if (dup) {
        return json({ error: 'That subdomain, WhatsApp number, or email is already registered.' }, 409);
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

      await db.run(
        `INSERT INTO clients (
          id, business_name, owner_name, username, email, phone, password_hash,
          plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
          subdomain, custom_domain, domain_status, storage_used_mb, storage_limit_mb,
          traffic_used_gb, traffic_limit_gb, wallet_balance,
          allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp,
          razorpay_mode, shiprocket_mode, whatsapp_mode,
          support_email, support_phone
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 12, ?, 0.1, ?, 0, 0, 0, 0, 'disabled', 'disabled', 'disabled', ?, ?)`,
        clientId,
        businessName,
        ownerName,
        username,
        email,
        phone,
        await hashPassword(password),
        planId,
        isTrial ? 'trial' : 'active',
        trialEndsAt,
        planRenewsAt,
        now,
        slug,
        customDomain,
        customDomain ? 'pending_dns' : 'subdomain_active',
        Number(plan.storage_limit_mb),
        Number(plan.traffic_limit_gb),
        email,
        phone
      );

      await db.run('INSERT INTO client_secrets (client_id) VALUES (?)', clientId);
      await db.run(
        'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, 1)',
        randomId('sec'),
        clientId,
        'hero',
        `Welcome to ${businessName}`,
        'Built in 2 minutes on ShopCom (shopcom.in).',
        'View Products'
      );
      await db.run(
        'INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        randomId('ms'),
        clientId,
        isTrial ? '10-Day Trial Website Created' : `${plan.name} Activated`,
        'Setup',
        'completed',
        now.slice(0, 10),
        `Live at ${slug}.shopcom.in${isTrial ? ' · Trial active' : ` · First year ₹${billedAmount}`}`
      );

      const token = await createSessionToken(
        { sub: clientId, role: 'client', clientId, displayName: businessName, phone },
        env
      );

      return json(
        {
          token,
          role: 'client',
          clientId,
          displayName: businessName,
          subdomain: slug,
          phone,
          billedAmount: isTrial ? 0 : billedAmount,
        },
        201
      );
    }

    // Customer Login: WhatsApp OTP
    if (method === 'POST' && pathname === '/api/auth/whatsapp/send-otp') {
      const body = await readJson<{ phone?: string }>(request);
      const phone = normalizePhone(String(body.phone || ''));
      if (phone.length !== 10) return json({ error: 'Enter a valid 10-digit WhatsApp number.' }, 400);

      const client = await db.get<{ id: string }>('SELECT id FROM clients WHERE phone = ?', phone);
      if (!client) {
        return json(
          { error: 'No customer account found for this number. Try demo 9876543210 or start a 10-day free trial.' },
          404
        );
      }

      const liveWa = isWhatsappConfigured(env);
      const otpCode = liveWa ? randomOtpCode() : '123456';
      const expiresAt = Date.now() + (liveWa ? 5 : 15) * 60 * 1000;

      await db.run(
        'INSERT OR REPLACE INTO otp_challenges (phone, otp_code, expires_at, attempts) VALUES (?, ?, ?, 0)',
        phone,
        otpCode,
        expiresAt
      );

      if (liveWa) {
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
          return json({ error: 'Unable to send WhatsApp OTP right now. Check WhatsApp Cloud API secrets.' }, 502);
        }
        return json({ ok: true, mode: 'whatsapp_live', message: `OTP sent on WhatsApp to +91 ${phone}.` });
      }

      return json({
        ok: true,
        mode: 'test_mode',
        testOtpHint: otpCode,
        message: `Test OTP mode active (WhatsApp API not connected yet). Use OTP ${otpCode}.`,
      });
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
        const products = (await db.all<Record<string, unknown>>('SELECT * FROM client_products WHERE client_id = ? ORDER BY created_at DESC', clientId)).map((p) => ({
          id: p.id, clientId: p.client_id, name: p.name, sku: p.sku, category: p.category,
          price: Number(p.price), compareAtPrice: Number(p.compare_at_price), stock: Number(p.stock),
          description: p.description, isPublished: Boolean(p.is_published), createdAt: p.created_at,
        }));
        const sections = (await db.all<Record<string, unknown>>('SELECT * FROM homepage_sections WHERE client_id = ? ORDER BY sort_order ASC', clientId)).map((s) => ({
          id: s.id, clientId: s.client_id, sectionType: s.section_type, title: s.title,
          subtitle: s.subtitle, ctaLabel: s.cta_label, isVisible: Boolean(s.is_visible), sortOrder: Number(s.sort_order),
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
          products,
          sections,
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
        const body = await readJson<Record<string, string>>(request);
        const existing = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!existing) return json({ error: 'Client not found.' }, 404);
        const prevDomain = existing.custom_domain ? String(existing.custom_domain) : null;
        const cleanDomain = body.customDomain !== undefined ? (body.customDomain.trim().toLowerCase() || null) : prevDomain;
        const domainStatus = cleanDomain ? (cleanDomain === prevDomain ? String(existing.domain_status) : 'pending_dns') : 'subdomain_active';

        await db.run(
          `UPDATE clients SET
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

      // Products CRUD
      m = method === 'POST' ? matchPattern('/api/clients/:id/products', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, unknown>>(request);
        if (!String(b.name || '').trim() || Number(b.price) <= 0) {
          return json({ error: 'Product name and positive price are required.' }, 400);
        }
        const prodId = randomId('prd');
        await db.run(
          'INSERT INTO client_products (id, client_id, name, sku, category, price, compare_at_price, stock, description, is_published, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
          prodId, m.id, String(b.name).trim(), String(b.sku || `SKU-${randomDigits(1000, 9999)}`).trim(),
          String(b.category || 'General').trim(), Number(b.price), Number(b.compareAtPrice || 0),
          Number(b.stock || 10), String(b.description || '').trim(), new Date().toISOString()
        );
        return json({ ok: true, id: prodId }, 201);
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/products/:prodId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM client_products WHERE id = ? AND client_id = ?', m.prodId, m.id);
        return json({ ok: true });
      }

      // Homepage sections
      m = method === 'POST' ? matchPattern('/api/clients/:id/sections', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const b = await readJson<Record<string, string>>(request);
        if (!b.title?.trim()) return json({ error: 'Section title is required.' }, 400);
        const max = (await db.get<{ m: number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM homepage_sections WHERE client_id = ?', m.id))?.m ?? 0;
        const secId = randomId('sec');
        await db.run(
          'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
          secId, m.id, b.sectionType || 'banner', b.title.trim(), (b.subtitle || '').trim(), (b.ctaLabel || 'Explore').trim(), max + 1
        );
        return json({ ok: true, id: secId }, 201);
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/sections/:secId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM homepage_sections WHERE id = ? AND client_id = ?', m.secId, m.id);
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

        const plans = (await db.all<Record<string, unknown>>('SELECT * FROM plans ORDER BY sort_order ASC')).map((p) => ({
          id: String(p.id), name: String(p.name), productType: String(p.product_type), audience: String(p.audience),
          tagline: String(p.tagline), firstYearPrice: Number(p.first_year_price), renewalPrice: Number(p.renewal_price),
          storageLimitMb: Number(p.storage_limit_mb), trafficLimitGb: Number(p.traffic_limit_gb), trialDays: Number(p.trial_days),
          features: JSON.parse(String(p.features_json || '[]')) as string[], isActive: Boolean(p.is_active), sortOrder: Number(p.sort_order),
        }));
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
        await db.run(
          'INSERT OR REPLACE INTO plans (id, name, product_type, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 10, ?, 1, 9)',
          pId, String(b.name).trim(),
          b.productType === 'full_ecommerce' ? 'full_ecommerce' : 'simple_catalogue',
          String(b.audience || 'For businesses'),
          String(b.tagline || 'Ready in 2 minutes on shopcom.in'),
          Number(b.firstYearPrice || 5000), Number(b.renewalPrice || 500),
          Number(b.storageLimitMb || 1024), Number(b.trafficLimitGb || 25),
          JSON.stringify(['Launch in 2 minutes', 'Free *.shopcom.in subdomain', 'Customer dashboard & billing'])
        );
        return json({ ok: true, id: pId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/plans/:id', pathname) : null;
      if (m) {
        const b = await readJson<Record<string, unknown>>(request);
        await db.run(
          'UPDATE plans SET first_year_price = COALESCE(?, first_year_price), renewal_price = COALESCE(?, renewal_price), is_active = COALESCE(?, is_active) WHERE id = ?',
          b.firstYearPrice !== undefined ? Number(b.firstYearPrice) : null,
          b.renewalPrice !== undefined ? Number(b.renewalPrice) : null,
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
