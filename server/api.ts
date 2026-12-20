import crypto from 'node:crypto';
import type { MediaStore, RuntimeEnv, SqlDb } from './sql.ts';
import {
  authenticateHeader,
  claimOwnerPasscode,
  createSessionToken,
  getOwnerPasscodeStatus,
  hashPassword,
  normalizePhone,
  verifyOwnerPasscode,
  verifyPassword,
  type TokenPayload,
} from './auth.ts';
import {
  createRazorpayOrder,
  createShiprocketShipment,
  dispatchWhatsappOtpMessage,
  generateOwnerInsightsWithGemini,
  generateStoreCopyWithGemini,
  isGeminiConfigured,
  isRazorpayConfigured,
  isShiprocketConfigured,
  isWhatsappConfigured,
  sendWhatsappCustomMessage,
} from './integrations.ts';

export interface ApiContext {
  db: SqlDb;
  media?: MediaStore;
  env: RuntimeEnv;
  runtime: 'node-sqlite' | 'cloudflare-worker';
}

function id(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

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
    geminiConfigured: isGeminiConfigured(env),
  };
}

function mapClientRow(row: Record<string, unknown>, secrets?: Record<string, unknown>) {
  const acctNum = String(row.bank_account_number || '');
  const maskedAcct = acctNum.length > 4 ? `${'*'.repeat(Math.max(4, acctNum.length - 4))}${acctNum.slice(-4)}` : acctNum;
  return {
    id: String(row.id),
    businessName: String(row.business_name),
    ownerName: String(row.owner_name),
    username: String(row.username),
    email: String(row.email),
    phone: String(row.phone),
    planId: String(row.plan_id),
    planName: row.plan_name ? String(row.plan_name) : undefined,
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
    templateSlotId: String(row.template_slot_id),
    walletBalance: Number(row.wallet_balance),
    allowShopcomRazorpay: Boolean(row.allow_shopcom_razorpay),
    allowShopcomShiprocket: Boolean(row.allow_shopcom_shiprocket),
    allowShopcomWhatsapp: Boolean(row.allow_shopcom_whatsapp),
    allowShopcomGemini: Boolean(row.allow_shopcom_gemini),
    razorpayMode: String(row.razorpay_mode),
    shiprocketMode: String(row.shiprocket_mode),
    whatsappMode: String(row.whatsapp_mode),
    geminiMode: String(row.gemini_mode),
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
    bankAccountNumberMasked: maskedAcct,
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
    // ==========================================
    // MEDIA SERVING (R2 OR LOCAL STORAGE)
    // ==========================================
    if (method === 'GET' && pathname.startsWith('/media/')) {
      if (!media) {
        return json({ error: 'Media storage bucket is not configured.' }, 503);
      }
      const key = decodeURIComponent(pathname.slice('/media/'.length));
      if (!key || key.includes('..')) {
        return json({ error: 'Invalid media key.' }, 400);
      }
      const obj = await media.get(key);
      if (!obj) {
        return json({ error: 'Media object not found.' }, 404);
      }
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': obj.contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    // ==========================================
    // HEALTH CHECK
    // ==========================================
    if (method === 'GET' && pathname === '/api/health') {
      return json({
        ok: true,
        service: 'shopcom',
        runtime,
        mediaMode: media?.mode || 'none',
        timestamp: new Date().toISOString(),
      });
    }

    // ==========================================
    // PUBLIC CATALOG, PLANS, OFFERS & ENQUIRIES
    // ==========================================
    if (method === 'GET' && pathname === '/api/public/catalog') {
      const planRows = await db.all<Record<string, unknown>>('SELECT * FROM plans WHERE is_active = 1 ORDER BY sort_order ASC');
      const plans = planRows.map((p) => ({
        id: String(p.id),
        name: String(p.name),
        category: String(p.category),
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

      const settings = await getPlatformSettings(db, env);
      return json({ plans, offers, settings });
    }

    if (method === 'POST' && pathname === '/api/public/enquiry') {
      const { name, phone, email, subject, message, clientId } = await readJson<Record<string, string>>(request);
      if (!name?.trim() || !phone?.trim() || !message?.trim()) {
        return json({ error: 'Name, phone, and message are required.' }, 400);
      }
      const enqId = id('enq');
      const now = new Date().toISOString();
      await db.run(
        'INSERT INTO enquiries (id, client_id, name, phone, email, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        enqId,
        clientId || null,
        name.trim(),
        normalizePhone(phone),
        (email || '').trim(),
        (subject || 'Website Inquiry').trim(),
        message.trim(),
        'new',
        now
      );
      return json({ ok: true, id: enqId }, 201);
    }

    // Host / wildcard subdomain resolution for *.shopcom.in & custom domains
    if (method === 'GET' && pathname === '/api/sites/resolve') {
      const rawHost = (url.searchParams.get('host') || request.headers.get('host') || '')
        .toLowerCase()
        .split(':')[0]
        .trim();
      if (!rawHost) {
        return json({ error: 'Host header or ?host= parameter required.' }, 400);
      }
      const subCandidate = rawHost.endsWith('.shopcom.in') ? rawHost.slice(0, -'.shopcom.in'.length) : rawHost;
      const client = await db.get<Record<string, unknown>>(
        'SELECT * FROM clients WHERE subdomain = ? OR custom_domain = ?',
        subCandidate,
        rawHost
      );
      if (!client) {
        return json({ error: 'No tenant storefront matches this hostname.' }, 404);
      }
      if (client.billing_status === 'suspended' || client.billing_status === 'expired') {
        return json({ error: 'This website is currently paused due to billing status.' }, 403);
      }
      const products = await db.all(
        'SELECT id, name, sku, category, price, compare_at_price, stock, description, seo_title, seo_description FROM client_products WHERE client_id = ? AND is_published = 1',
        String(client.id)
      );
      const sections = await db.all(
        'SELECT id, section_type, title, subtitle, cta_label, sort_order FROM homepage_sections WHERE client_id = ? AND is_visible = 1 ORDER BY sort_order ASC',
        String(client.id)
      );
      const slot = await db.get('SELECT * FROM template_slots WHERE id = ?', String(client.template_slot_id));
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
          templateSlot: slot,
        },
        products,
        sections,
      });
    }

    const siteParams = method === 'GET' ? matchPattern('/api/sites/:subdomain', pathname) : null;
    if (siteParams) {
      const slug = siteParams.subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '');
      const client = await db.get<Record<string, unknown>>(
        'SELECT * FROM clients WHERE subdomain = ? OR custom_domain = ?',
        slug,
        siteParams.subdomain
      );
      if (!client) {
        return json({ error: 'Storefront not found on ShopCom server.' }, 404);
      }
      if (client.billing_status === 'suspended' || client.billing_status === 'expired') {
        return json({ error: 'This website is currently paused due to billing status.' }, 403);
      }
      const products = await db.all(
        'SELECT id, name, sku, category, price, compare_at_price, stock, description, seo_title, seo_description FROM client_products WHERE client_id = ? AND is_published = 1',
        String(client.id)
      );
      const sections = await db.all(
        'SELECT id, section_type, title, subtitle, cta_label, sort_order FROM homepage_sections WHERE client_id = ? AND is_visible = 1 ORDER BY sort_order ASC',
        String(client.id)
      );
      const slot = await db.get('SELECT * FROM template_slots WHERE id = ?', String(client.template_slot_id));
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
          templateSlot: slot,
        },
        products,
        sections,
      });
    }

    // ==========================================
    // ONBOARDING: CREATE WEBSITE & CLIENT ACCOUNT
    // ==========================================
    if (method === 'POST' && pathname === '/api/onboarding/register') {
      const {
        businessName,
        ownerName,
        username,
        email,
        phone,
        password,
        planId,
        mode,
        subdomain,
        customDomain,
        offerCode,
      } = await readJson<Record<string, string>>(request);

      if (!businessName?.trim() || !ownerName?.trim() || !username?.trim() || !email?.trim() || !phone?.trim() || !password || !planId) {
        return json({ error: 'All business, admin credential, and plan fields are required.' }, 400);
      }
      if (password.length < 6) {
        return json({ error: 'Admin password must be at least 6 characters.' }, 400);
      }

      const cleanSub = (subdomain || businessName)
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);

      if (!cleanSub || cleanSub.length < 3) {
        return json({ error: 'Subdomain must be at least 3 alphanumeric characters.' }, 400);
      }

      const cleanPhone = normalizePhone(phone);
      if (cleanPhone.length !== 10) {
        return json({ error: 'Enter a valid 10-digit Indian mobile/WhatsApp number.' }, 400);
      }

      const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
      const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ? AND is_active = 1', planId);
      if (!plan) {
        return json({ error: 'Selected plan not found.' }, 404);
      }

      const existing = await db.get('SELECT id FROM clients WHERE subdomain = ? OR username = ? OR phone = ?', cleanSub, cleanUser, cleanPhone);
      if (existing) {
        return json({ error: 'Subdomain, username, or WhatsApp phone number is already registered.' }, 409);
      }

      let finalFirstYearPrice = Number(plan.first_year_price);
      if (offerCode?.trim()) {
        const offer = await db.get<Record<string, unknown>>(
          'SELECT * FROM offers WHERE code = ? AND is_active = 1',
          offerCode.trim().toUpperCase()
        );
        if (offer && (!offer.applicable_plan_id || offer.applicable_plan_id === planId)) {
          if (offer.discount_type === 'percent') {
            finalFirstYearPrice = Math.max(0, Math.round(finalFirstYearPrice * (1 - Number(offer.discount_value) / 100)));
          } else {
            finalFirstYearPrice = Math.max(0, finalFirstYearPrice - Number(offer.discount_value));
          }
        }
      }

      const isTrial = mode !== 'paid';
      const clientId = id('cli');
      const now = new Date().toISOString();
      const trialEndsAt = isTrial ? new Date(Date.now() + Number(plan.trial_days || 10) * 86400000).toISOString() : null;
      const planRenewsAt = !isTrial ? new Date(Date.now() + 365 * 86400000).toISOString() : null;

      const slotByCat =
        plan.category === 'ecommerce_full'
          ? 'slot_ecom_01'
          : plan.category === 'ecommerce_catalogue'
          ? 'slot_cat_01'
          : plan.category === 'booking'
          ? 'slot_book_01'
          : plan.category === 'restaurant'
          ? 'slot_rest_01'
          : 'slot_port_01';

      await db.run(
        `
        INSERT INTO clients (
          id, business_name, owner_name, username, email, phone, password_hash,
          plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
          subdomain, custom_domain, domain_status, storage_used_mb, storage_limit_mb,
          traffic_used_gb, traffic_limit_gb, template_slot_id, wallet_balance,
          allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp, allow_shopcom_gemini,
          razorpay_mode, shiprocket_mode, whatsapp_mode, gemini_mode,
          support_email, support_phone
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 15, ?, 0.1, ?, ?, 0, 0, 0, 0, 1, 'disabled', 'disabled', 'disabled', 'disabled', ?, ?)
      `,
        clientId,
        businessName.trim(),
        ownerName.trim(),
        cleanUser,
        email.trim(),
        cleanPhone,
        hashPassword(password),
        planId,
        isTrial ? 'trial' : 'active',
        trialEndsAt,
        planRenewsAt,
        now,
        cleanSub,
        customDomain?.trim() || null,
        customDomain?.trim() ? 'pending_dns' : 'subdomain_active',
        Number(plan.storage_limit_mb),
        Number(plan.traffic_limit_gb),
        slotByCat,
        email.trim(),
        cleanPhone
      );

      await db.run('INSERT INTO client_secrets (client_id) VALUES (?)', clientId);

      await db.run(
        'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, 1)',
        id('sec'),
        clientId,
        'hero',
        `Welcome to ${businessName.trim()}`,
        'Powered by ShopCom single-server hosting.',
        'Browse Products'
      );

      await db.run(
        'INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id('ms'),
        clientId,
        isTrial ? '10-Day Trial Site & Admin Panel Provisioned' : `Plan Activated (${plan.name})`,
        'Onboarding',
        'completed',
        now.slice(0, 10),
        `Hosted at ${cleanSub}.shopcom.in${!isTrial ? ` · Paid Rs ${finalFirstYearPrice}` : ' · Trial mode active'}`
      );

      const token = createSessionToken(
        {
          sub: clientId,
          role: 'client',
          clientId,
          displayName: businessName.trim(),
          phone: cleanPhone,
        },
        env
      );

      return json(
        {
          token,
          role: 'client',
          clientId,
          displayName: businessName.trim(),
          phone: cleanPhone,
          billedAmount: isTrial ? 0 : finalFirstYearPrice,
        },
        201
      );
    }

    // ==========================================
    // AUTHENTICATION: WHATSAPP OTP, CLIENT PASSWORD, OWNER ADMIN
    // ==========================================
    if (method === 'POST' && pathname === '/api/auth/whatsapp/send-otp') {
      const body = await readJson<{ phone?: string }>(request);
      const cleanPhone = normalizePhone(String(body.phone || ''));
      if (cleanPhone.length !== 10) {
        return json({ error: 'Enter a valid 10-digit WhatsApp mobile number.' }, 400);
      }

      const client = await db.get<{ id: string; business_name: string }>(
        'SELECT id, business_name FROM clients WHERE phone = ?',
        cleanPhone
      );
      if (!client) {
        return json(
          {
            error: 'No ShopCom client account found for this WhatsApp number. Start a 10-day free trial or use demo number 9876543210.',
          },
          404
        );
      }

      const liveWa = isWhatsappConfigured(env);
      const otpCode = liveWa ? String(crypto.randomInt(100000, 999999)) : '123456';
      const expiresAt = Date.now() + (liveWa ? 5 : 15) * 60 * 1000;

      await db.run(
        'INSERT OR REPLACE INTO otp_challenges (phone, otp_code, expires_at, attempts) VALUES (?, ?, ?, 0)',
        cleanPhone,
        otpCode,
        expiresAt
      );

      if (liveWa) {
        await dispatchWhatsappOtpMessage(cleanPhone, otpCode, env);
        return json({
          ok: true,
          mode: 'whatsapp_live',
          message: `OTP sent on WhatsApp to +91 ${cleanPhone}.`,
        });
      }
      return json({
        ok: true,
        mode: 'test_mode',
        testOtpHint: otpCode,
        message: `Temporary test OTP mode active (WhatsApp API not yet configured). Use test OTP ${otpCode} for +91 ${cleanPhone}.`,
      });
    }

    if (method === 'POST' && pathname === '/api/auth/whatsapp/verify-otp') {
      const body = await readJson<{ phone?: string; otp?: string }>(request);
      const cleanPhone = normalizePhone(String(body.phone || ''));
      const otp = String(body.otp || '').trim();
      if (cleanPhone.length !== 10 || !otp) {
        return json({ error: 'Phone number and OTP are required.' }, 400);
      }

      const challenge = await db.get<{ phone: string; otp_code: string; expires_at: number; attempts: number }>(
        'SELECT * FROM otp_challenges WHERE phone = ?',
        cleanPhone
      );

      if (!challenge || Date.now() > challenge.expires_at) {
        return json({ error: 'OTP expired or not requested. Request a new OTP.' }, 401);
      }
      if (challenge.attempts >= 5) {
        return json({ error: 'Too many incorrect attempts. Request a new OTP.' }, 429);
      }

      const a = Buffer.from(otp);
      const b = Buffer.from(challenge.otp_code);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        await db.run('UPDATE otp_challenges SET attempts = attempts + 1 WHERE phone = ?', cleanPhone);
        return json({ error: 'Invalid OTP code.' }, 401);
      }

      await db.run('DELETE FROM otp_challenges WHERE phone = ?', cleanPhone);
      const client = await db.get<{ id: string; business_name: string; phone: string }>(
        'SELECT id, business_name, phone FROM clients WHERE phone = ?',
        cleanPhone
      );
      if (!client) {
        return json({ error: 'Client account not found.' }, 404);
      }

      const token = createSessionToken(
        {
          sub: client.id,
          role: 'client',
          clientId: client.id,
          displayName: client.business_name,
          phone: client.phone,
        },
        env
      );

      return json({
        token,
        role: 'client',
        clientId: client.id,
        displayName: client.business_name,
        phone: client.phone,
      });
    }

    if (method === 'POST' && pathname === '/api/auth/client-password') {
      const body = await readJson<{ identifier?: string; password?: string }>(request);
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!identifier || !password) {
        return json({ error: 'Username/email/phone and password are required.' }, 400);
      }

      const phoneCandidate = normalizePhone(identifier);
      const client = await db.get<{ id: string; business_name: string; phone: string; password_hash: string }>(
        'SELECT id, business_name, phone, password_hash FROM clients WHERE lower(username) = ? OR lower(email) = ? OR phone = ?',
        identifier,
        identifier,
        phoneCandidate
      );

      if (!client || !verifyPassword(password, client.password_hash)) {
        return json({ error: 'Invalid credentials.' }, 401);
      }

      const token = createSessionToken(
        {
          sub: client.id,
          role: 'client',
          clientId: client.id,
          displayName: client.business_name,
          phone: client.phone,
        },
        env
      );

      return json({
        token,
        role: 'client',
        clientId: client.id,
        displayName: client.business_name,
        phone: client.phone,
      });
    }

    if (method === 'GET' && pathname === '/api/auth/owner-status') {
      return json(await getOwnerPasscodeStatus(db, env));
    }

    if (method === 'POST' && pathname === '/api/auth/owner-claim') {
      const body = await readJson<{ passcode?: string }>(request);
      const result = await claimOwnerPasscode(db, env, String(body.passcode || ''));
      if (!result.ok) {
        return json({ error: result.error }, 400);
      }
      const token = createSessionToken({ sub: 'shopcom_owner', role: 'owner', displayName: 'ShopCom Owner' }, env);
      return json({ token, role: 'owner', displayName: 'ShopCom Owner' });
    }

    if (method === 'POST' && pathname === '/api/auth/owner-login') {
      const body = await readJson<{ passcode?: string }>(request);
      const valid = await verifyOwnerPasscode(db, env, String(body.passcode || ''));
      if (!valid) {
        return json({ error: 'Invalid Owner passcode.' }, 401);
      }
      const token = createSessionToken({ sub: 'shopcom_owner', role: 'owner', displayName: 'ShopCom Owner' }, env);
      return json({ token, role: 'owner', displayName: 'ShopCom Owner' });
    }

    // ==========================================
    // AUTHENTICATED SESSION CHECK FOR /api/clients/* & /api/owner/*
    // ==========================================
    const session = authenticateHeader(request.headers.get('authorization'), env);

    // CLIENT ROUTES
    if (pathname.startsWith('/api/clients/')) {
      if (!session) {
        return json({ error: 'Authentication required.' }, 401);
      }

      // Dashboard
      let m = method === 'GET' ? matchPattern('/api/clients/:id/dashboard', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied to this client workspace.' }, 403);

        const row = await db.get<Record<string, unknown>>(
          'SELECT c.*, p.name as plan_name FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?',
          clientId
        );
        if (!row) return json({ error: 'Client not found.' }, 404);
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);

        const prodRows = await db.all<Record<string, unknown>>('SELECT * FROM client_products WHERE client_id = ? ORDER BY created_at DESC', clientId);
        const products = prodRows.map((p) => ({
          id: p.id,
          clientId: p.client_id,
          name: p.name,
          sku: p.sku,
          category: p.category,
          price: Number(p.price),
          compareAtPrice: Number(p.compare_at_price),
          stock: Number(p.stock),
          description: p.description,
          seoTitle: p.seo_title,
          seoDescription: p.seo_description,
          isPublished: Boolean(p.is_published),
          createdAt: p.created_at,
        }));

        const secRows = await db.all<Record<string, unknown>>('SELECT * FROM homepage_sections WHERE client_id = ? ORDER BY sort_order ASC', clientId);
        const sections = secRows.map((s) => ({
          id: s.id,
          clientId: s.client_id,
          sectionType: s.section_type,
          title: s.title,
          subtitle: s.subtitle,
          ctaLabel: s.cta_label,
          isVisible: Boolean(s.is_visible),
          sortOrder: Number(s.sort_order),
        }));

        const msRows = await db.all<Record<string, unknown>>('SELECT * FROM milestones WHERE client_id = ?', clientId);
        const milestones = msRows.map((ms) => ({
          id: ms.id,
          clientId: ms.client_id,
          title: ms.title,
          phase: ms.phase,
          status: ms.status,
          dueDate: ms.due_date,
          notes: ms.notes,
        }));

        const accRows = await db.all<Record<string, unknown>>('SELECT * FROM accounting_entries WHERE client_id = ? ORDER BY created_at DESC', clientId);
        const accounting = accRows.map((a) => ({
          id: a.id,
          clientId: a.client_id,
          entryType: a.entry_type,
          partyName: a.party_name,
          partyPhone: a.party_phone,
          referenceNo: a.reference_no,
          amount: Number(a.amount),
          taxAmount: Number(a.tax_amount),
          dueDate: a.due_date,
          status: a.status,
          notes: a.notes,
          createdAt: a.created_at,
        }));

        const txRows = await db.all<Record<string, unknown>>('SELECT * FROM wallet_transactions WHERE client_id = ? ORDER BY created_at DESC LIMIT 100', clientId);
        const transactions = txRows.map((t) => ({
          id: t.id,
          clientId: t.client_id,
          txType: t.tx_type,
          amount: Number(t.amount),
          grossAmount: Number(t.gross_amount),
          feeAmount: Number(t.fee_amount),
          direction: t.direction,
          status: t.status,
          description: t.description,
          referenceId: t.reference_id,
          createdAt: t.created_at,
        }));

        const ordRows = await db.all<Record<string, unknown>>('SELECT * FROM client_orders WHERE client_id = ? ORDER BY created_at DESC', clientId);
        const orders = ordRows.map((o) => ({
          id: o.id,
          clientId: o.client_id,
          orderNumber: o.order_number,
          customerName: o.customer_name,
          customerPhone: o.customer_phone,
          itemsSummary: o.items_summary,
          totalAmount: Number(o.total_amount),
          paymentMethod: o.payment_method,
          paymentStatus: o.payment_status,
          shippingMode: o.shipping_mode,
          shippingStatus: o.shipping_status,
          awbNumber: o.awb_number,
          shippingFeeCharged: Number(o.shipping_fee_charged),
          disbursementStatus: o.disbursement_status,
          createdAt: o.created_at,
        }));

        const enqRows = await db.all<Record<string, unknown>>('SELECT * FROM enquiries WHERE client_id = ? ORDER BY created_at DESC', clientId);
        const enquiries = enqRows.map((e) => ({
          id: e.id,
          clientId: e.client_id,
          name: e.name,
          phone: e.phone,
          email: e.email,
          subject: e.subject,
          message: e.message,
          status: e.status,
          createdAt: e.created_at,
        }));

        const templateSlots = await db.all('SELECT * FROM template_slots');

        return json({
          client: mapClientRow(row, secrets),
          products,
          sections,
          milestones,
          accounting,
          transactions,
          orders,
          enquiries,
          templateSlots,
          platformSettings: await getPlatformSettings(db, env),
        });
      }

      // Media Upload (R2 or Local)
      m = method === 'POST' ? matchPattern('/api/clients/:id/media', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        if (!media) return json({ error: 'R2 / media storage is not configured.' }, 503);
        const { filename, contentType, base64Data } = await readJson<{
          filename?: string;
          contentType?: string;
          base64Data?: string;
        }>(request);
        if (!filename || !base64Data) {
          return json({ error: 'filename and base64Data are required.' }, 400);
        }
        const rawB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
        const buf = Buffer.from(rawB64, 'base64');
        if (buf.byteLength > 5 * 1024 * 1024) {
          return json({ error: 'File exceeds 5 MB upload limit.' }, 400);
        }
        const client = await db.get<{ storage_used_mb: number; storage_limit_mb: number }>(
          'SELECT storage_used_mb, storage_limit_mb FROM clients WHERE id = ?',
          clientId
        );
        if (!client) return json({ error: 'Client not found.' }, 404);
        const addedMb = Number((buf.byteLength / (1024 * 1024)).toFixed(3));
        if (client.storage_used_mb + addedMb > client.storage_limit_mb) {
          return json({ error: 'Storage quota exceeded. Upgrade your ShopCom plan for more storage.' }, 403);
        }
        const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
        const key = `clients/${clientId}/${Date.now()}_${safeName}`;
        await media.put(key, buf, contentType || 'application/octet-stream');
        await db.run('UPDATE clients SET storage_used_mb = storage_used_mb + ? WHERE id = ?', addedMb, clientId);
        return json({ ok: true, key, url: `/media/${key}`, sizeMb: addedMb }, 201);
      }

      // Store Settings
      m = method === 'PATCH' ? matchPattern('/api/clients/:id/store-settings', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const {
          storeTagline,
          gstin,
          businessAddress,
          pickupAddress,
          supportEmail,
          supportPhone,
          customDomain,
          bankAccountName,
          bankAccountNumber,
          bankIfsc,
          upiId,
          templateSlotId,
        } = await readJson<Record<string, string>>(request);

        const existing = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!existing) return json({ error: 'Client not found.' }, 404);

        const existingDomain = existing.custom_domain ? String(existing.custom_domain) : null;
        const existingDomainStatus = String(existing.domain_status || 'subdomain_active');
        const cleanDomain: string | null = customDomain !== undefined ? (customDomain.trim() || null) : existingDomain;
        const domainStatus: string = cleanDomain
          ? cleanDomain === existingDomain
            ? existingDomainStatus
            : 'pending_dns'
          : 'subdomain_active';

        await db.run(
          `
          UPDATE clients SET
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
            upi_id = COALESCE(?, upi_id),
            template_slot_id = COALESCE(?, template_slot_id)
          WHERE id = ?
        `,
          storeTagline ?? null,
          gstin ?? null,
          businessAddress ?? null,
          pickupAddress ?? null,
          supportEmail ?? null,
          supportPhone ?? null,
          cleanDomain,
          domainStatus,
          bankAccountName ?? null,
          bankAccountNumber ?? null,
          bankIfsc ?? null,
          upiId ?? null,
          templateSlotId ?? null,
          clientId
        );

        const updated = (await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId))!;
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        return json({ client: mapClientRow(updated, secrets) });
      }

      // Upgrade Plan
      m = method === 'POST' ? matchPattern('/api/clients/:id/upgrade-plan', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const { planId } = await readJson<{ planId?: string }>(request);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);
        const targetPlanId = planId || String(client.plan_id);
        const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ?', targetPlanId);
        if (!plan) return json({ error: 'Plan not found.' }, 404);

        const renewsAt = new Date(Date.now() + 365 * 86400000).toISOString();
        await db.run(
          `
          UPDATE clients SET
            plan_id = ?,
            billing_status = 'active',
            trial_ends_at = NULL,
            plan_renews_at = ?,
            storage_limit_mb = ?,
            traffic_limit_gb = ?
          WHERE id = ?
        `,
          targetPlanId,
          renewsAt,
          Number(plan.storage_limit_mb),
          Number(plan.traffic_limit_gb),
          clientId
        );

        const updated = (await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId))!;
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        return json({ client: mapClientRow(updated, secrets), paidAmount: Number(plan.first_year_price) });
      }

      // Integrations Toggle (Trial + Owner gated)
      m = method === 'PATCH' ? matchPattern('/api/clients/:id/integrations', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);

        const {
          razorpayMode,
          shiprocketMode,
          whatsappMode,
          geminiMode,
          ownRazorpayKeyId,
          ownRazorpayKeySecret,
          ownShiprocketEmail,
          ownShiprocketPassword,
          ownWhatsappPhoneId,
          ownWhatsappToken,
        } = await readJson<Record<string, string>>(request);

        const isTrial = client.billing_status === 'trial';
        if (
          isTrial &&
          ((razorpayMode && razorpayMode !== 'disabled') ||
            (shiprocketMode && shiprocketMode !== 'disabled') ||
            (whatsappMode && whatsappMode !== 'disabled'))
        ) {
          return json(
            {
              error: 'Live Razorpay, Shiprocket, and WhatsApp integrations cannot be enabled on a 10-day Free Trial. Upgrade to a paid plan first.',
            },
            403
          );
        }

        if (razorpayMode === 'shopcom' && !client.allow_shopcom_razorpay) {
          return json(
            { error: 'ShopCom Managed Razorpay is not enabled for your account by ShopCom Admin. Request access or connect your own Razorpay keys.' },
            403
          );
        }
        if (shiprocketMode === 'shopcom' && !client.allow_shopcom_shiprocket) {
          return json(
            { error: 'ShopCom Managed Shiprocket is not enabled for your account by ShopCom Admin. Request access or connect your own Shiprocket account.' },
            403
          );
        }
        if (whatsappMode === 'shopcom' && !client.allow_shopcom_whatsapp) {
          return json(
            { error: 'ShopCom Managed WhatsApp API is not enabled for your account by ShopCom Admin. Request access or connect your own WhatsApp credentials.' },
            403
          );
        }
        if (geminiMode === 'shopcom' && !client.allow_shopcom_gemini) {
          return json({ error: 'ShopCom Gemini AI is currently disabled for your account by ShopCom Admin.' }, 403);
        }

        await db.run(
          `
          UPDATE client_secrets SET
            razorpay_key_id = COALESCE(NULLIF(?, ''), razorpay_key_id),
            razorpay_key_secret = COALESCE(NULLIF(?, ''), razorpay_key_secret),
            shiprocket_email = COALESCE(NULLIF(?, ''), shiprocket_email),
            shiprocket_password = COALESCE(NULLIF(?, ''), shiprocket_password),
            whatsapp_phone_id = COALESCE(NULLIF(?, ''), whatsapp_phone_id),
            whatsapp_access_token = COALESCE(NULLIF(?, ''), whatsapp_access_token)
          WHERE client_id = ?
        `,
          ownRazorpayKeyId ?? null,
          ownRazorpayKeySecret ?? null,
          ownShiprocketEmail ?? null,
          ownShiprocketPassword ?? null,
          ownWhatsappPhoneId ?? null,
          ownWhatsappToken ?? null,
          clientId
        );

        const secrets = (await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId)) || {};

        if (razorpayMode === 'own' && (!secrets.razorpay_key_id || !secrets.razorpay_key_secret)) {
          return json({ error: 'Enter your Razorpay Key ID and Key Secret before switching to Own API mode.' }, 400);
        }
        if (shiprocketMode === 'own' && (!secrets.shiprocket_email || !secrets.shiprocket_password)) {
          return json({ error: 'Enter your Shiprocket email and password before switching to Own API mode.' }, 400);
        }
        if (whatsappMode === 'own' && (!secrets.whatsapp_phone_id || !secrets.whatsapp_access_token)) {
          return json({ error: 'Enter your WhatsApp Phone Number ID and Access Token before switching to Own API mode.' }, 400);
        }

        await db.run(
          `
          UPDATE clients SET
            razorpay_mode = COALESCE(?, razorpay_mode),
            shiprocket_mode = COALESCE(?, shiprocket_mode),
            whatsapp_mode = COALESCE(?, whatsapp_mode),
            gemini_mode = COALESCE(?, gemini_mode)
          WHERE id = ?
        `,
          razorpayMode ?? null,
          shiprocketMode ?? null,
          whatsappMode ?? null,
          geminiMode ?? null,
          clientId
        );

        const updated = (await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId))!;
        return json({ client: mapClientRow(updated, secrets) });
      }

      // Products
      m = method === 'POST' ? matchPattern('/api/clients/:id/products', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const { name, sku, category, price, compareAtPrice, stock, description, seoTitle, seoDescription } = await readJson<
          Record<string, unknown>
        >(request);
        if (!String(name || '').trim() || Number(price) <= 0) {
          return json({ error: 'Product name and positive price are required.' }, 400);
        }
        const prodId = id('prd');
        const now = new Date().toISOString();
        await db.run(
          `
          INSERT INTO client_products (id, client_id, name, sku, category, price, compare_at_price, stock, description, seo_title, seo_description, is_published, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `,
          prodId,
          clientId,
          String(name).trim(),
          String(sku || `SKU-${Math.floor(1000 + Math.random() * 8999)}`).trim(),
          String(category || 'General').trim(),
          Number(price),
          Number(compareAtPrice || 0),
          Number(stock || 10),
          String(description || '').trim(),
          String(seoTitle || name).trim(),
          String(seoDescription || '').trim(),
          now
        );
        return json({ ok: true, id: prodId }, 201);
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/products/:prodId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM client_products WHERE id = ? AND client_id = ?', m.prodId, m.id);
        return json({ ok: true });
      }

      // Gemini Product Copy
      m = method === 'POST' ? matchPattern('/api/clients/:id/gemini/product-copy', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const client = await db.get<{ business_name: string; allow_shopcom_gemini: number }>(
          'SELECT business_name, allow_shopcom_gemini FROM clients WHERE id = ?',
          clientId
        );
        if (!client || !client.allow_shopcom_gemini) {
          return json({ error: 'Gemini AI access is not enabled for this client.' }, 403);
        }
        const { productName, category, tone } = await readJson<Record<string, string>>(request);
        if (!productName?.trim()) return json({ error: 'Product name is required.' }, 400);
        const generated = await generateStoreCopyWithGemini({
          businessName: client.business_name,
          productName: productName.trim(),
          category: (category || 'General').trim(),
          tone,
          env,
        });
        return json(generated);
      }

      // Homepage Builder Sections
      m = method === 'POST' ? matchPattern('/api/clients/:id/sections', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const { sectionType, title, subtitle, ctaLabel } = await readJson<Record<string, string>>(request);
        if (!title?.trim()) return json({ error: 'Section title is required.' }, 400);
        const maxRow = await db.get<{ m: number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM homepage_sections WHERE client_id = ?', clientId);
        const secId = id('sec');
        await db.run(
          'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
          secId,
          clientId,
          sectionType || 'banner',
          title.trim(),
          (subtitle || '').trim(),
          (ctaLabel || 'Explore').trim(),
          (maxRow?.m ?? 0) + 1
        );
        return json({ ok: true, id: secId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/clients/:id/sections/:secId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        const { title, subtitle, ctaLabel, isVisible } = await readJson<Record<string, unknown>>(request);
        await db.run(
          `
          UPDATE homepage_sections SET
            title = COALESCE(?, title),
            subtitle = COALESCE(?, subtitle),
            cta_label = COALESCE(?, cta_label),
            is_visible = COALESCE(?, is_visible)
          WHERE id = ? AND client_id = ?
        `,
          title !== undefined ? String(title) : null,
          subtitle !== undefined ? String(subtitle) : null,
          ctaLabel !== undefined ? String(ctaLabel) : null,
          isVisible !== undefined ? (isVisible ? 1 : 0) : null,
          m.secId,
          m.id
        );
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/clients/:id/sections/:secId', pathname) : null;
      if (m) {
        if (!canAccessClient(session, m.id)) return json({ error: 'Access denied.' }, 403);
        await db.run('DELETE FROM homepage_sections WHERE id = ? AND client_id = ?', m.secId, m.id);
        return json({ ok: true });
      }

      // Accounting
      m = method === 'POST' ? matchPattern('/api/clients/:id/accounting', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const { entryType, partyName, partyPhone, referenceNo, amount, taxAmount, dueDate, status, notes } = await readJson<
          Record<string, unknown>
        >(request);
        if (!String(partyName || '').trim() || Number(amount) <= 0) {
          return json({ error: 'Party name and positive amount are required.' }, 400);
        }
        const accId = id('acc');
        const now = new Date().toISOString();
        await db.run(
          `
          INSERT INTO accounting_entries (id, client_id, entry_type, party_name, party_phone, reference_no, amount, tax_amount, due_date, status, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
          accId,
          clientId,
          String(entryType || 'invoice_debtor'),
          String(partyName).trim(),
          String(partyPhone || '').trim(),
          String(referenceNo || `REF-${Math.floor(1000 + Math.random() * 8999)}`).trim(),
          Number(amount),
          Number(taxAmount || 0),
          String(dueDate || now.slice(0, 10)),
          String(status || 'unpaid'),
          String(notes || '').trim(),
          now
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

      // Wallet Recharge
      m = method === 'POST' ? matchPattern('/api/clients/:id/wallet/recharge', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const body = await readJson<{ amount?: number }>(request);
        const amount = Number(body.amount || 0);
        if (amount < 100 || amount > 500000) {
          return json({ error: 'Recharge amount must be between Rs 100 and Rs 5,00,000.' }, 400);
        }
        const rzpOrder = await createRazorpayOrder({
          amountInr: amount,
          receipt: `wallet_${clientId}_${Date.now()}`,
          env,
        });
        const txId = id('tx');
        const now = new Date().toISOString();
        await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', amount, clientId);
        await db.run(
          `
          INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
          VALUES (?, ?, 'wallet_recharge', ?, ?, 0, 'credit', 'completed', ?, ?, ?)
        `,
          txId,
          clientId,
          amount,
          amount,
          `Wallet recharge (${rzpOrder.live ? 'Razorpay Live' : 'Razorpay Sandbox'})`,
          rzpOrder.orderId,
          now
        );
        return json({ ok: true, txId, rzpOrder });
      }

      // Wallet Withdraw
      m = method === 'POST' ? matchPattern('/api/clients/:id/wallet/withdraw', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const body = await readJson<{ amount?: number }>(request);
        const amount = Number(body.amount || 0);
        if (amount < 100) return json({ error: 'Minimum bank withdrawal amount is Rs 100.' }, 400);

        const client = await db.get<{
          wallet_balance: number;
          bank_account_number: string;
          bank_ifsc: string;
          upi_id: string;
        }>('SELECT wallet_balance, bank_account_number, bank_ifsc, upi_id FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);
        if (!client.bank_account_number && !client.upi_id) {
          return json({ error: 'Add your bank account or UPI ID in Store & Bank Settings before withdrawing.' }, 400);
        }
        if (client.wallet_balance < amount) {
          return json({ error: 'Insufficient wallet balance for withdrawal.' }, 400);
        }

        const txId = id('tx');
        const now = new Date().toISOString();
        await db.run('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?', amount, clientId);
        await db.run(
          `
          INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
          VALUES (?, ?, 'withdrawal_request', ?, ?, 0, 'debit', 'pending', ?, ?, ?)
        `,
          txId,
          clientId,
          amount,
          amount,
          `Bank withdrawal request (${client.bank_ifsc || client.upi_id})`,
          `WD-${Math.floor(1000 + Math.random() * 8999)}`,
          now
        );
        return json({ ok: true, txId }, 201);
      }

      // Orders
      m = method === 'POST' ? matchPattern('/api/clients/:id/orders', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);
        if (client.billing_status === 'trial') {
          return json(
            { error: 'Real orders and payment/shipping execution are blocked on the 10-day Free Trial. Upgrade your plan to go live.' },
            403
          );
        }

        const { customerName, customerPhone, itemsSummary, totalAmount, dispatchNow } = await readJson<Record<string, unknown>>(request);
        const amt = Number(totalAmount || 0);
        if (!String(customerName || '').trim() || !String(customerPhone || '').trim() || amt <= 0) {
          return json({ error: 'Customer name, phone, and positive order total are required.' }, 400);
        }

        const settings = await getPlatformSettings(db, env);
        const razorpayMode = String(client.razorpay_mode);
        const shiprocketMode = String(client.shiprocket_mode);
        const now = new Date().toISOString();
        const ordId = id('ord');
        const orderNum = `ORD-${Math.floor(1000 + Math.random() * 8999)}`;

        let paymentMethod: 'shopcom_razorpay' | 'own_razorpay' | 'cod' = 'cod';
        let paymentStatus: 'paid' | 'pending' = 'pending';
        let disbursementStatus: 'na' | 'pending_settlement' | 'credited_to_wallet' = 'na';

        if (razorpayMode === 'shopcom' && client.allow_shopcom_razorpay) {
          paymentMethod = 'shopcom_razorpay';
          paymentStatus = 'paid';
          const fee = Number(((amt * settings.razorpayPlatformFeePercent) / 100).toFixed(2));
          const net = Number((amt - fee).toFixed(2));
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', net, clientId);
          await db.run(
            `
            INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
            VALUES (?, ?, 'razorpay_collection', ?, ?, ?, 'credit', 'completed', ?, ?, ?)
          `,
            id('tx'),
            clientId,
            net,
            amt,
            fee,
            `Order #${orderNum} via ShopCom Razorpay (${settings.razorpayPlatformFeePercent}% fee Rs ${fee})`,
            orderNum,
            now
          );
          disbursementStatus = 'credited_to_wallet';
        } else if (razorpayMode === 'own') {
          paymentMethod = 'own_razorpay';
          paymentStatus = 'paid';
        }

        let shippingMode: 'shopcom_shiprocket' | 'own_shiprocket' | 'manual' = 'manual';
        let shippingStatus: 'new' | 'dispatched' = 'new';
        let awbNumber = '';
        let shippingFeeCharged = 0;

        if (dispatchNow && shiprocketMode === 'shopcom' && client.allow_shopcom_shiprocket) {
          if (!String(client.pickup_address || '').trim()) {
            return json({ error: 'Enter your pickup address in Store Settings before dispatching with ShopCom Shiprocket.' }, 400);
          }
          const shipment = await createShiprocketShipment({
            pickupAddress: String(client.pickup_address),
            orderNumber: orderNum,
            customerName: String(customerName),
            customerPhone: String(customerPhone),
            env,
          });
          const totalShipCharge = Math.round(shipment.baseShippingCost * (1 + settings.shiprocketMarkupPercent / 100));
          const freshClient = (await db.get<{ wallet_balance: number }>('SELECT wallet_balance FROM clients WHERE id = ?', clientId))!;
          if (freshClient.wallet_balance < totalShipCharge) {
            return json(
              { error: `Insufficient ShopCom Wallet balance (need Rs ${totalShipCharge} for Shiprocket dispatch). Recharge wallet first.` },
              400
            );
          }
          await db.run('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?', totalShipCharge, clientId);
          await db.run(
            `
            INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
            VALUES (?, ?, 'shiprocket_charge', ?, ?, 0, 'debit', 'completed', ?, ?, ?)
          `,
            id('tx'),
            clientId,
            totalShipCharge,
            totalShipCharge,
            `Shiprocket AWB ${shipment.awbNumber} (${shipment.courierName})`,
            orderNum,
            now
          );
          shippingMode = 'shopcom_shiprocket';
          shippingStatus = 'dispatched';
          awbNumber = shipment.awbNumber;
          shippingFeeCharged = totalShipCharge;
        } else if (dispatchNow && shiprocketMode === 'own') {
          const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
          const shipment = await createShiprocketShipment({
            pickupAddress: String(client.pickup_address || client.business_address || 'Store Pickup'),
            orderNumber: orderNum,
            customerName: String(customerName),
            customerPhone: String(customerPhone),
            customEmail: String(secrets?.shiprocket_email || ''),
            customPassword: String(secrets?.shiprocket_password || ''),
            env,
          });
          shippingMode = 'own_shiprocket';
          shippingStatus = 'dispatched';
          awbNumber = shipment.awbNumber;
        }

        await db.run(
          `
          INSERT INTO client_orders (id, client_id, order_number, customer_name, customer_phone, items_summary, total_amount, payment_method, payment_status, shipping_mode, shipping_status, awb_number, shipping_fee_charged, disbursement_status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
          ordId,
          clientId,
          orderNum,
          String(customerName).trim(),
          normalizePhone(String(customerPhone)),
          String(itemsSummary || 'Store Order').trim(),
          amt,
          paymentMethod,
          paymentStatus,
          shippingMode,
          shippingStatus,
          awbNumber,
          shippingFeeCharged,
          disbursementStatus,
          now
        );

        return json({ ok: true, id: ordId, orderNumber: orderNum, awbNumber, shippingFeeCharged }, 201);
      }

      // WhatsApp Send
      m = method === 'POST' ? matchPattern('/api/clients/:id/whatsapp/send', pathname) : null;
      if (m) {
        const clientId = m.id;
        if (!canAccessClient(session, clientId)) return json({ error: 'Access denied.' }, 403);
        const client = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!client) return json({ error: 'Client not found.' }, 404);
        if (client.billing_status === 'trial') {
          return json({ error: 'Live WhatsApp messaging is disabled during the 10-day Free Trial.' }, 403);
        }

        const mode = String(client.whatsapp_mode);
        if (mode === 'disabled') {
          return json({ error: 'Enable WhatsApp API (ShopCom or Own) in API Integrations first.' }, 400);
        }
        if (mode === 'shopcom' && !client.allow_shopcom_whatsapp) {
          return json({ error: 'ShopCom Managed WhatsApp is disabled by ShopCom Admin for your account.' }, 403);
        }

        const body = await readJson<{ phone?: string; message?: string }>(request);
        const phone10 = normalizePhone(String(body.phone || ''));
        const message = String(body.message || '').trim();
        if (phone10.length !== 10 || !message) {
          return json({ error: 'Valid 10-digit recipient phone and message text are required.' }, 400);
        }

        const settings = await getPlatformSettings(db, env);
        if (mode === 'shopcom' && Number(client.wallet_balance) < settings.whatsappMessageRateInr) {
          return json(
            { error: `Insufficient Wallet balance (requires Rs ${settings.whatsappMessageRateInr} per WhatsApp message).` },
            400
          );
        }

        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        const sent = await sendWhatsappCustomMessage({
          phone10,
          message,
          customPhoneId: mode === 'own' ? String(secrets?.whatsapp_phone_id || '') : undefined,
          customToken: mode === 'own' ? String(secrets?.whatsapp_access_token || '') : undefined,
          env,
        });

        if (mode === 'shopcom') {
          const rate = settings.whatsappMessageRateInr;
          await db.run('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?', rate, clientId);
          await db.run(
            `
            INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
            VALUES (?, ?, 'whatsapp_charge', ?, ?, 0, 'debit', 'completed', ?, ?, ?)
          `,
            id('tx'),
            clientId,
            rate,
            rate,
            `WhatsApp API message to +91 ${phone10}`,
            sent.messageId,
            new Date().toISOString()
          );
        }

        return json({ ok: true, ...sent });
      }
    }

    // ==========================================
    // OWNER / SUPER-ADMIN BACKEND SYSTEM
    // ==========================================
    if (pathname.startsWith('/api/owner/')) {
      if (!session) return json({ error: 'Authentication required.' }, 401);
      if (session.role !== 'owner') {
        return json({ error: 'ShopCom Owner administrator privileges required.' }, 403);
      }

      if (method === 'GET' && pathname === '/api/owner/overview') {
        const clientRows = await db.all<Record<string, unknown>>(
          'SELECT c.*, p.name as plan_name FROM clients c LEFT JOIN plans p ON c.plan_id = p.id ORDER BY c.created_at DESC'
        );
        const secretRows = await db.all<Record<string, unknown>>('SELECT * FROM client_secrets');
        const secretByClient = new Map(secretRows.map((s) => [String(s.client_id), s]));
        const clients = clientRows.map((r) => mapClientRow(r, secretByClient.get(String(r.id))));

        const planRows = await db.all<Record<string, unknown>>('SELECT * FROM plans ORDER BY sort_order ASC');
        const plans = planRows.map((p) => ({
          id: String(p.id),
          name: String(p.name),
          category: String(p.category),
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

        const offerRows = await db.all<Record<string, unknown>>('SELECT * FROM offers');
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

        const txRows = await db.all<Record<string, unknown>>(`
          SELECT w.*, c.business_name as client_name
          FROM wallet_transactions w
          LEFT JOIN clients c ON w.client_id = c.id
          ORDER BY w.created_at DESC LIMIT 150
        `);
        const transactions = txRows.map((t) => ({
          id: t.id,
          clientId: t.client_id,
          clientName: t.client_name,
          txType: t.tx_type,
          amount: Number(t.amount),
          grossAmount: Number(t.gross_amount),
          feeAmount: Number(t.fee_amount),
          direction: t.direction,
          status: t.status,
          description: t.description,
          referenceId: t.reference_id,
          createdAt: t.created_at,
        }));

        const ordRows = await db.all<Record<string, unknown>>(`
          SELECT o.*, c.business_name as client_name
          FROM client_orders o
          LEFT JOIN clients c ON o.client_id = c.id
          ORDER BY o.created_at DESC LIMIT 150
        `);
        const orders = ordRows.map((o) => ({
          id: o.id,
          clientId: o.client_id,
          clientName: o.client_name,
          orderNumber: o.order_number,
          customerName: o.customer_name,
          customerPhone: o.customer_phone,
          itemsSummary: o.items_summary,
          totalAmount: Number(o.total_amount),
          paymentMethod: o.payment_method,
          paymentStatus: o.payment_status,
          shippingMode: o.shipping_mode,
          shippingStatus: o.shipping_status,
          awbNumber: o.awb_number,
          shippingFeeCharged: Number(o.shipping_fee_charged),
          disbursementStatus: o.disbursement_status,
          createdAt: o.created_at,
        }));

        const enqRows = await db.all<Record<string, unknown>>(`
          SELECT e.*, c.business_name as client_name
          FROM enquiries e
          LEFT JOIN clients c ON e.client_id = c.id
          ORDER BY e.created_at DESC
        `);
        const enquiries = enqRows.map((e) => ({
          id: e.id,
          clientId: e.client_id,
          clientName: e.client_name || 'ShopCom Platform',
          name: e.name,
          phone: e.phone,
          email: e.email,
          subject: e.subject,
          message: e.message,
          status: e.status,
          createdAt: e.created_at,
        }));

        const slotRows = await db.all<Record<string, unknown>>('SELECT * FROM template_slots');
        const templateSlots = slotRows.map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          version: s.version,
          routePrefix: s.route_prefix,
          status: s.status,
          description: s.description,
        }));

        const msRows = await db.all<Record<string, unknown>>(`
          SELECT m.*, c.business_name as client_name
          FROM milestones m
          LEFT JOIN clients c ON m.client_id = c.id
          ORDER BY m.due_date ASC
        `);
        const milestones = msRows.map((ms) => ({
          id: ms.id,
          clientId: ms.client_id,
          clientName: ms.client_name || ms.client_id,
          title: ms.title,
          phase: ms.phase,
          status: ms.status,
          dueDate: ms.due_date,
          notes: ms.notes,
        }));

        return json({
          clients,
          plans,
          offers,
          transactions,
          orders,
          enquiries,
          milestones,
          templateSlots,
          settings: {
            ...(await getPlatformSettings(db, env)),
            ownerPasscodeEnvLocked: Boolean((env.OWNER_ADMIN_PASSCODE || '').trim()),
          },
        });
      }

      let m = method === 'PATCH' ? matchPattern('/api/owner/clients/:id', pathname) : null;
      if (m) {
        const clientId = m.id;
        const existing = await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId);
        if (!existing) return json({ error: 'Client not found.' }, 404);

        const body = await readJson<Record<string, unknown>>(request);
        const allowRazorpay = body.allowShopcomRazorpay !== undefined ? (body.allowShopcomRazorpay ? 1 : 0) : Number(existing.allow_shopcom_razorpay);
        const allowShiprocket = body.allowShopcomShiprocket !== undefined ? (body.allowShopcomShiprocket ? 1 : 0) : Number(existing.allow_shopcom_shiprocket);
        const allowWhatsapp = body.allowShopcomWhatsapp !== undefined ? (body.allowShopcomWhatsapp ? 1 : 0) : Number(existing.allow_shopcom_whatsapp);
        const allowGemini = body.allowShopcomGemini !== undefined ? (body.allowShopcomGemini ? 1 : 0) : Number(existing.allow_shopcom_gemini);

        let rzpMode = String(existing.razorpay_mode);
        if (!allowRazorpay && rzpMode === 'shopcom') rzpMode = 'disabled';

        let srMode = String(existing.shiprocket_mode);
        if (!allowShiprocket && srMode === 'shopcom') srMode = 'disabled';

        let waMode = String(existing.whatsapp_mode);
        if (!allowWhatsapp && waMode === 'shopcom') waMode = 'disabled';

        let gmMode = String(existing.gemini_mode);
        if (!allowGemini && gmMode === 'shopcom') gmMode = 'disabled';

        await db.run(
          `
          UPDATE clients SET
            plan_id = COALESCE(?, plan_id),
            billing_status = COALESCE(?, billing_status),
            storage_limit_mb = COALESCE(?, storage_limit_mb),
            traffic_limit_gb = COALESCE(?, traffic_limit_gb),
            domain_status = COALESCE(?, domain_status),
            template_slot_id = COALESCE(?, template_slot_id),
            allow_shopcom_razorpay = ?,
            allow_shopcom_shiprocket = ?,
            allow_shopcom_whatsapp = ?,
            allow_shopcom_gemini = ?,
            razorpay_mode = ?,
            shiprocket_mode = ?,
            whatsapp_mode = ?,
            gemini_mode = ?
          WHERE id = ?
        `,
          body.planId ? String(body.planId) : null,
          body.billingStatus ? String(body.billingStatus) : null,
          body.storageLimitMb !== undefined ? Number(body.storageLimitMb) : null,
          body.trafficLimitGb !== undefined ? Number(body.trafficLimitGb) : null,
          body.domainStatus ? String(body.domainStatus) : null,
          body.templateSlotId ? String(body.templateSlotId) : null,
          allowRazorpay,
          allowShiprocket,
          allowWhatsapp,
          allowGemini,
          rzpMode,
          srMode,
          waMode,
          gmMode,
          clientId
        );

        const updated = (await db.get<Record<string, unknown>>('SELECT * FROM clients WHERE id = ?', clientId))!;
        const secrets = await db.get<Record<string, unknown>>('SELECT * FROM client_secrets WHERE client_id = ?', clientId);
        return json({ client: mapClientRow(updated, secrets) });
      }

      if (method === 'POST' && pathname === '/api/owner/clients') {
        const { businessName, ownerName, username, email, phone, password, planId, billingStatus, subdomain } =
          await readJson<Record<string, string>>(request);
        if (!businessName?.trim() || !ownerName?.trim() || !username?.trim() || !phone?.trim() || !password || !planId) {
          return json({ error: 'Required user fields missing.' }, 400);
        }
        const cleanPhone = normalizePhone(phone);
        const cleanSub = (subdomain || businessName).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32);
        const plan = await db.get<Record<string, unknown>>('SELECT * FROM plans WHERE id = ?', planId);
        if (!plan) return json({ error: 'Plan not found.' }, 404);
        const existing = await db.get(
          'SELECT id FROM clients WHERE subdomain = ? OR username = ? OR phone = ?',
          cleanSub,
          username.trim().toLowerCase(),
          cleanPhone
        );
        if (existing) return json({ error: 'Duplicate subdomain, username, or phone number.' }, 409);

        const clientId = id('cli');
        const now = new Date().toISOString();
        const isTrial = billingStatus === 'trial';
        await db.run(
          `
          INSERT INTO clients (
            id, business_name, owner_name, username, email, phone, password_hash,
            plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
            subdomain, domain_status, storage_used_mb, storage_limit_mb,
            traffic_used_gb, traffic_limit_gb, template_slot_id, wallet_balance,
            allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp, allow_shopcom_gemini,
            razorpay_mode, shiprocket_mode, whatsapp_mode, gemini_mode
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'subdomain_active', 0, ?, 0, ?, 'slot_unassigned', 0, 0, 0, 0, 1, 'disabled', 'disabled', 'disabled', 'disabled')
        `,
          clientId,
          businessName.trim(),
          ownerName.trim(),
          username.trim().toLowerCase(),
          (email || '').trim(),
          cleanPhone,
          hashPassword(password),
          planId,
          billingStatus || 'active',
          isTrial ? new Date(Date.now() + 10 * 86400000).toISOString() : null,
          !isTrial ? new Date(Date.now() + 365 * 86400000).toISOString() : null,
          now,
          cleanSub,
          Number(plan.storage_limit_mb),
          Number(plan.traffic_limit_gb)
        );
        await db.run('INSERT INTO client_secrets (client_id) VALUES (?)', clientId);
        return json({ ok: true, id: clientId }, 201);
      }

      if (method === 'POST' && pathname === '/api/owner/plans') {
        const { id: planId, name, category, audience, tagline, firstYearPrice, renewalPrice, storageLimitMb, trafficLimitGb, features } =
          await readJson<Record<string, unknown>>(request);
        if (!String(name || '').trim()) return json({ error: 'Plan name is required.' }, 400);
        const targetId = planId ? String(planId) : id('plan');
        await db.run(
          `
          INSERT OR REPLACE INTO plans (id, name, category, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 10, ?, 1, 9)
        `,
          targetId,
          String(name).trim(),
          String(category || 'ecommerce_full'),
          String(audience || 'For growing businesses'),
          String(tagline || ''),
          Number(firstYearPrice || 5000),
          Number(renewalPrice || 500),
          Number(storageLimitMb || 1024),
          Number(trafficLimitGb || 25),
          JSON.stringify(Array.isArray(features) ? features : ['Single-server hosted site', 'Client dashboard & billing'])
        );
        return json({ ok: true, id: targetId }, 201);
      }

      if (method === 'POST' && pathname === '/api/owner/offers') {
        const { code, title, discountType, discountValue, applicablePlanId, validUntil } = await readJson<Record<string, unknown>>(request);
        if (!String(code || '').trim() || !String(title || '').trim()) {
          return json({ error: 'Offer code and title are required.' }, 400);
        }
        const offerId = id('offer');
        await db.run(
          `
          INSERT INTO offers (id, code, title, discount_type, discount_value, applicable_plan_id, is_active, valid_until)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        `,
          offerId,
          String(code).trim().toUpperCase(),
          String(title).trim(),
          String(discountType || 'percent'),
          Number(discountValue || 10),
          applicablePlanId ? String(applicablePlanId) : null,
          String(validUntil || '2027-03-31')
        );
        return json({ ok: true, id: offerId }, 201);
      }

      if (method === 'PATCH' && pathname === '/api/owner/settings') {
        const { razorpayPlatformFeePercent, shiprocketMarkupPercent, whatsappMessageRateInr } = await readJson<Record<string, number>>(request);
        if (razorpayPlatformFeePercent !== undefined) {
          await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'razorpay_platform_fee_percent', String(razorpayPlatformFeePercent));
        }
        if (shiprocketMarkupPercent !== undefined) {
          await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'shiprocket_markup_percent', String(shiprocketMarkupPercent));
        }
        if (whatsappMessageRateInr !== undefined) {
          await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'whatsapp_message_rate_inr', String(whatsappMessageRateInr));
        }
        return json({ settings: await getPlatformSettings(db, env) });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/withdrawals/:txId', pathname) : null;
      if (m) {
        const { action } = await readJson<{ action: 'approve' | 'reject' }>(request);
        const tx = await db.get<Record<string, unknown>>('SELECT * FROM wallet_transactions WHERE id = ?', m.txId);
        if (!tx || tx.tx_type !== 'withdrawal_request' || tx.status !== 'pending') {
          return json({ error: 'Pending withdrawal request not found.' }, 404);
        }
        if (action === 'approve') {
          await db.run("UPDATE wallet_transactions SET status = 'completed', tx_type = 'withdrawal_paid' WHERE id = ?", m.txId);
        } else {
          await db.run("UPDATE wallet_transactions SET status = 'rejected' WHERE id = ?", m.txId);
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', Number(tx.amount), String(tx.client_id));
        }
        return json({ ok: true });
      }

      m = method === 'POST' ? matchPattern('/api/owner/clients/:id/wallet-adjust', pathname) : null;
      if (m) {
        const { amount, direction, description } = await readJson<{
          amount: number;
          direction: 'credit' | 'debit';
          description: string;
        }>(request);
        const val = Number(amount || 0);
        if (val <= 0) return json({ error: 'Positive amount is required.' }, 400);
        if (direction === 'credit') {
          await db.run('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?', val, m.id);
        } else {
          await db.run('UPDATE clients SET wallet_balance = MAX(0, wallet_balance - ?) WHERE id = ?', val, m.id);
        }
        await db.run(
          `
          INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
          VALUES (?, ?, 'owner_adjustment', ?, ?, 0, ?, 'completed', ?, 'ADMIN_ADJ', ?)
        `,
          id('tx'),
          m.id,
          val,
          val,
          direction,
          description || 'Owner wallet adjustment',
          new Date().toISOString()
        );
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/milestones') {
        const { clientId, title, phase, status, dueDate, notes } = await readJson<Record<string, string>>(request);
        if (!clientId || !title?.trim()) return json({ error: 'Client ID and milestone title are required.' }, 400);
        const msId = id('ms');
        await db.run(
          'INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
          msId,
          clientId,
          title.trim(),
          phase || 'Delivery',
          status || 'in_progress',
          dueDate || new Date().toISOString().slice(0, 10),
          notes || ''
        );
        return json({ ok: true, id: msId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/enquiries/:enqId', pathname) : null;
      if (m) {
        const { status } = await readJson<{ status: string }>(request);
        await db.run('UPDATE enquiries SET status = ? WHERE id = ?', status, m.enqId);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/enquiries/:enqId', pathname) : null;
      if (m) {
        await db.run('DELETE FROM enquiries WHERE id = ?', m.enqId);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/clients/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM clients WHERE id = ?', m.id);
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/clients/:id/password', pathname) : null;
      if (m) {
        const body = await readJson<{ password?: string }>(request);
        const password = String(body.password || '');
        if (password.length < 6) return json({ error: 'Password must be at least 6 characters.' }, 400);
        await db.run('UPDATE clients SET password_hash = ? WHERE id = ?', hashPassword(password), m.id);
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/plans/:id', pathname) : null;
      if (m) {
        const body = await readJson<Record<string, unknown>>(request);
        await db.run(
          `
          UPDATE plans SET
            name = COALESCE(?, name),
            first_year_price = COALESCE(?, first_year_price),
            renewal_price = COALESCE(?, renewal_price),
            storage_limit_mb = COALESCE(?, storage_limit_mb),
            traffic_limit_gb = COALESCE(?, traffic_limit_gb),
            is_active = COALESCE(?, is_active)
          WHERE id = ?
        `,
          body.name !== undefined ? String(body.name) : null,
          body.firstYearPrice !== undefined ? Number(body.firstYearPrice) : null,
          body.renewalPrice !== undefined ? Number(body.renewalPrice) : null,
          body.storageLimitMb !== undefined ? Number(body.storageLimitMb) : null,
          body.trafficLimitGb !== undefined ? Number(body.trafficLimitGb) : null,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : null,
          m.id
        );
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/plans/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM plans WHERE id = ?', m.id);
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/offers/:id', pathname) : null;
      if (m) {
        const { isActive } = await readJson<{ isActive: boolean }>(request);
        await db.run('UPDATE offers SET is_active = ? WHERE id = ?', isActive ? 1 : 0, m.id);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/offers/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM offers WHERE id = ?', m.id);
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/orders/:id', pathname) : null;
      if (m) {
        const { shippingStatus, paymentStatus, disbursementStatus } = await readJson<Record<string, string>>(request);
        await db.run(
          `
          UPDATE client_orders SET
            shipping_status = COALESCE(?, shipping_status),
            payment_status = COALESCE(?, payment_status),
            disbursement_status = COALESCE(?, disbursement_status)
          WHERE id = ?
        `,
          shippingStatus ?? null,
          paymentStatus ?? null,
          disbursementStatus ?? null,
          m.id
        );
        return json({ ok: true });
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/milestones/:id', pathname) : null;
      if (m) {
        const { status, notes } = await readJson<Record<string, string>>(request);
        await db.run('UPDATE milestones SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?', status ?? null, notes ?? null, m.id);
        return json({ ok: true });
      }

      m = method === 'DELETE' ? matchPattern('/api/owner/milestones/:id', pathname) : null;
      if (m) {
        await db.run('DELETE FROM milestones WHERE id = ?', m.id);
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/template-slots') {
        const { name, category, version, routePrefix, status, description } = await readJson<Record<string, string>>(request);
        if (!name?.trim()) return json({ error: 'Template slot name is required.' }, 400);
        const slotId = id('slot');
        await db.run(
          'INSERT INTO template_slots (id, name, category, version, route_prefix, status, description) VALUES (?, ?, ?, ?, ?, ?, ?)',
          slotId,
          name.trim(),
          category || 'ecommerce_full',
          version || 'v1.0',
          routePrefix || `/site/${slotId}`,
          status || 'awaiting_code',
          description || ''
        );
        return json({ ok: true, id: slotId }, 201);
      }

      m = method === 'PATCH' ? matchPattern('/api/owner/template-slots/:id', pathname) : null;
      if (m) {
        const { status, version, routePrefix, description } = await readJson<Record<string, string>>(request);
        await db.run(
          `
          UPDATE template_slots SET
            status = COALESCE(?, status),
            version = COALESCE(?, version),
            route_prefix = COALESCE(?, route_prefix),
            description = COALESCE(?, description)
          WHERE id = ?
        `,
          status ?? null,
          version ?? null,
          routePrefix ?? null,
          description ?? null,
          m.id
        );
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/change-passcode') {
        if ((env.OWNER_ADMIN_PASSCODE || '').trim()) {
          return json(
            { error: 'OWNER_ADMIN_PASSCODE is managed via environment Secrets. Update it in your Secrets / Cloudflare environment panel.' },
            400
          );
        }
        const body = await readJson<{ newPasscode?: string }>(request);
        const newPasscode = String(body.newPasscode || '').trim();
        if (newPasscode.length < 6) {
          return json({ error: 'New Owner passcode must be at least 6 characters.' }, 400);
        }
        await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'owner_passcode_hash', hashPassword(newPasscode));
        return json({ ok: true });
      }

      if (method === 'POST' && pathname === '/api/owner/gemini/insights') {
        const clientsCount = (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM clients'))?.c ?? 0;
        const trialCount = (await db.get<{ c: number }>("SELECT COUNT(*) as c FROM clients WHERE billing_status = 'trial'"))?.c ?? 0;
        const rzpVol = (await db.get<{ s: number }>("SELECT COALESCE(SUM(gross_amount), 0) as s FROM wallet_transactions WHERE tx_type = 'razorpay_collection'"))?.s ?? 0;
        const feeVol = (await db.get<{ s: number }>("SELECT COALESCE(SUM(fee_amount), 0) as s FROM wallet_transactions WHERE tx_type = 'razorpay_collection'"))?.s ?? 0;
        const shipVol = (await db.get<{ s: number }>("SELECT COALESCE(SUM(amount), 0) as s FROM wallet_transactions WHERE tx_type = 'shiprocket_charge'"))?.s ?? 0;
        const summary = `Total Clients: ${clientsCount}, Active Trials: ${trialCount}, Razorpay Gross Volume: Rs ${rzpVol}, Platform Fees Earned: Rs ${feeVol}, Shiprocket Wallet Spend: Rs ${shipVol}`;
        const insights = await generateOwnerInsightsWithGemini(summary, env);
        return json({ insights });
      }
    }

    return json({ error: `API route not found: ${method} ${pathname}` }, 404);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Internal server error.' }, 500);
  }
}
