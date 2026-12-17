import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import { db, hashPassword, verifyPassword } from './server/db.ts';
import {
  claimOwnerPasscode,
  createSessionToken,
  getOwnerPasscodeStatus,
  normalizePhone,
  requireAuth,
  requireOwner,
  verifyOwnerPasscode,
  type AuthenticatedRequest,
} from './server/auth.ts';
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
} from './server/integrations.ts';

function id(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function getPlatformSettings() {
  const rows = db.prepare('SELECT key, value FROM system_config').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    razorpayPlatformFeePercent: Number(map.get('razorpay_platform_fee_percent') ?? '2.5'),
    shiprocketMarkupPercent: Number(map.get('shiprocket_markup_percent') ?? '5'),
    whatsappMessageRateInr: Number(map.get('whatsapp_message_rate_inr') ?? '0.85'),
    whatsappApiConfigured: isWhatsappConfigured(),
    razorpayConfigured: isRazorpayConfigured(),
    shiprocketConfigured: isShiprocketConfigured(),
    geminiConfigured: isGeminiConfigured(),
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

function canAccessClient(req: AuthenticatedRequest, clientId: string): boolean {
  if (!req.session) return false;
  if (req.session.role === 'owner') return true;
  return req.session.role === 'client' && req.session.clientId === clientId;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'shopcom',
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================
  // PUBLIC CATALOG, PLANS, OFFERS & ENQUIRIES
  // ==========================================
  app.get('/api/public/catalog', (_req, res) => {
    const plans = (db.prepare('SELECT * FROM plans WHERE is_active = 1 ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>).map((p) => ({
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

    const offers = (db.prepare('SELECT * FROM offers WHERE is_active = 1').all() as Array<Record<string, unknown>>).map((o) => ({
      id: String(o.id),
      code: String(o.code),
      title: String(o.title),
      discountType: String(o.discount_type),
      discountValue: Number(o.discount_value),
      applicablePlanId: o.applicable_plan_id ? String(o.applicable_plan_id) : null,
      isActive: Boolean(o.is_active),
      validUntil: String(o.valid_until),
    }));

    const settings = getPlatformSettings();
    res.json({ plans, offers, settings });
  });

  app.post('/api/public/enquiry', (req, res) => {
    const { name, phone, email, subject, message, clientId } = req.body as Record<string, string>;
    if (!name?.trim() || !phone?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Name, phone, and message are required.' });
      return;
    }
    const enqId = id('enq');
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO enquiries (id, client_id, name, phone, email, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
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
    res.status(201).json({ ok: true, id: enqId });
  });

  // Single-server multi-tenant site endpoint (no per-client repos/Cloudflare workers needed)
  app.get('/api/sites/:subdomain', (req, res) => {
    const slug = String(req.params.subdomain || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    const client = db.prepare('SELECT * FROM clients WHERE subdomain = ? OR custom_domain = ?').get(slug, req.params.subdomain) as
      | Record<string, unknown>
      | undefined;
    if (!client) {
      res.status(404).json({ error: 'Storefront not found on ShopCom server.' });
      return;
    }
    if (client.billing_status === 'suspended' || client.billing_status === 'expired') {
      res.status(403).json({ error: 'This website is currently paused due to billing status.' });
      return;
    }
    const products = db
      .prepare('SELECT id, name, sku, category, price, compare_at_price, stock, description, seo_title, seo_description FROM client_products WHERE client_id = ? AND is_published = 1')
      .all(String(client.id));
    const sections = db
      .prepare('SELECT id, section_type, title, subtitle, cta_label, sort_order FROM homepage_sections WHERE client_id = ? AND is_visible = 1 ORDER BY sort_order ASC')
      .all(String(client.id));
    const slot = db.prepare('SELECT * FROM template_slots WHERE id = ?').get(String(client.template_slot_id));

    res.json({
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
  });

  // ==========================================
  // ONBOARDING: CREATE WEBSITE & CLIENT ACCOUNT
  // ==========================================
  app.post('/api/onboarding/register', (req, res) => {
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
    } = req.body as Record<string, string>;

    if (!businessName?.trim() || !ownerName?.trim() || !username?.trim() || !email?.trim() || !phone?.trim() || !password || !planId) {
      res.status(400).json({ error: 'All business, admin credential, and plan fields are required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
      return;
    }

    const cleanSub = (subdomain || businessName)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    if (!cleanSub || cleanSub.length < 3) {
      res.status(400).json({ error: 'Subdomain must be at least 3 alphanumeric characters.' });
      return;
    }

    const cleanPhone = normalizePhone(phone);
    if (cleanPhone.length !== 10) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile/WhatsApp number.' });
      return;
    }

    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const plan = db.prepare('SELECT * FROM plans WHERE id = ? AND is_active = 1').get(planId) as Record<string, unknown> | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Selected plan not found.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM clients WHERE subdomain = ? OR username = ? OR phone = ?')
      .get(cleanSub, cleanUser, cleanPhone);
    if (existing) {
      res.status(409).json({ error: 'Subdomain, username, or WhatsApp phone number is already registered.' });
      return;
    }

    let finalFirstYearPrice = Number(plan.first_year_price);
    if (offerCode?.trim()) {
      const offer = db.prepare('SELECT * FROM offers WHERE code = ? AND is_active = 1').get(offerCode.trim().toUpperCase()) as
        | Record<string, unknown>
        | undefined;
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

    db.prepare(`
      INSERT INTO clients (
        id, business_name, owner_name, username, email, phone, password_hash,
        plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
        subdomain, custom_domain, domain_status, storage_used_mb, storage_limit_mb,
        traffic_used_gb, traffic_limit_gb, template_slot_id, wallet_balance,
        allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp, allow_shopcom_gemini,
        razorpay_mode, shiprocket_mode, whatsapp_mode, gemini_mode,
        support_email, support_phone
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 15, ?, 0.1, ?, ?, 0, 0, 0, 0, 1, 'disabled', 'disabled', 'disabled', 'disabled', ?, ?)
    `).run(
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

    db.prepare('INSERT INTO client_secrets (client_id) VALUES (?)').run(clientId);

    db.prepare(
      'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, 1)'
    ).run(id('sec'), clientId, 'hero', `Welcome to ${businessName.trim()}`, 'Powered by ShopCom single-server hosting.', 'Browse Products');

    db.prepare(
      'INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id('ms'),
      clientId,
      isTrial ? '10-Day Trial Site & Admin Panel Provisioned' : `Plan Activated (${plan.name})`,
      'Onboarding',
      'completed',
      now.slice(0, 10),
      `Hosted at ${cleanSub}.shopcom.in${!isTrial ? ` · Paid Rs ${finalFirstYearPrice}` : ' · Trial mode active'}`
    );

    const token = createSessionToken({
      sub: clientId,
      role: 'client',
      clientId,
      displayName: businessName.trim(),
      phone: cleanPhone,
    });

    res.status(201).json({
      token,
      role: 'client',
      clientId,
      displayName: businessName.trim(),
      phone: cleanPhone,
      billedAmount: isTrial ? 0 : finalFirstYearPrice,
    });
  });

  // ==========================================
  // AUTHENTICATION: WHATSAPP OTP, CLIENT PASSWORD, OWNER ADMIN
  // ==========================================
  app.post('/api/auth/whatsapp/send-otp', async (req, res) => {
    try {
      const cleanPhone = normalizePhone(String(req.body?.phone || ''));
      if (cleanPhone.length !== 10) {
        res.status(400).json({ error: 'Enter a valid 10-digit WhatsApp mobile number.' });
        return;
      }

      const client = db.prepare('SELECT id, business_name FROM clients WHERE phone = ?').get(cleanPhone) as
        | { id: string; business_name: string }
        | undefined;

      if (!client) {
        res.status(404).json({
          error: 'No ShopCom client account found for this WhatsApp number. Start a 10-day free trial or use demo number 9876543210.',
        });
        return;
      }

      const liveWa = isWhatsappConfigured();
      const otpCode = liveWa ? String(crypto.randomInt(100000, 999999)) : '123456';
      const expiresAt = Date.now() + (liveWa ? 5 : 15) * 60 * 1000;

      db.prepare('INSERT OR REPLACE INTO otp_challenges (phone, otp_code, expires_at, attempts) VALUES (?, ?, ?, 0)').run(
        cleanPhone,
        otpCode,
        expiresAt
      );

      if (liveWa) {
        await dispatchWhatsappOtpMessage(cleanPhone, otpCode);
        res.json({
          ok: true,
          mode: 'whatsapp_live',
          message: `OTP sent on WhatsApp to +91 ${cleanPhone}.`,
        });
      } else {
        res.json({
          ok: true,
          mode: 'test_mode',
          testOtpHint: otpCode,
          message: `Temporary test OTP mode active (WhatsApp API not yet configured). Use test OTP ${otpCode} for +91 ${cleanPhone}.`,
        });
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send OTP.' });
    }
  });

  app.post('/api/auth/whatsapp/verify-otp', (req, res) => {
    const cleanPhone = normalizePhone(String(req.body?.phone || ''));
    const otp = String(req.body?.otp || '').trim();
    if (cleanPhone.length !== 10 || !otp) {
      res.status(400).json({ error: 'Phone number and OTP are required.' });
      return;
    }

    const challenge = db.prepare('SELECT * FROM otp_challenges WHERE phone = ?').get(cleanPhone) as
      | { phone: string; otp_code: string; expires_at: number; attempts: number }
      | undefined;

    if (!challenge || Date.now() > challenge.expires_at) {
      res.status(401).json({ error: 'OTP expired or not requested. Request a new OTP.' });
      return;
    }
    if (challenge.attempts >= 5) {
      res.status(429).json({ error: 'Too many incorrect attempts. Request a new OTP.' });
      return;
    }

    const a = Buffer.from(otp);
    const b = Buffer.from(challenge.otp_code);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE phone = ?').run(cleanPhone);
      res.status(401).json({ error: 'Invalid OTP code.' });
      return;
    }

    db.prepare('DELETE FROM otp_challenges WHERE phone = ?').run(cleanPhone);
    const client = db.prepare('SELECT id, business_name, phone FROM clients WHERE phone = ?').get(cleanPhone) as
      | { id: string; business_name: string; phone: string }
      | undefined;

    if (!client) {
      res.status(404).json({ error: 'Client account not found.' });
      return;
    }

    const token = createSessionToken({
      sub: client.id,
      role: 'client',
      clientId: client.id,
      displayName: client.business_name,
      phone: client.phone,
    });

    res.json({
      token,
      role: 'client',
      clientId: client.id,
      displayName: client.business_name,
      phone: client.phone,
    });
  });

  app.post('/api/auth/client-password', (req, res) => {
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
      res.status(400).json({ error: 'Username/email/phone and password are required.' });
      return;
    }

    const phoneCandidate = normalizePhone(identifier);
    const client = db
      .prepare('SELECT id, business_name, phone, password_hash FROM clients WHERE lower(username) = ? OR lower(email) = ? OR phone = ?')
      .get(identifier, identifier, phoneCandidate) as
      | { id: string; business_name: string; phone: string; password_hash: string }
      | undefined;

    if (!client || !verifyPassword(password, client.password_hash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const token = createSessionToken({
      sub: client.id,
      role: 'client',
      clientId: client.id,
      displayName: client.business_name,
      phone: client.phone,
    });

    res.json({
      token,
      role: 'client',
      clientId: client.id,
      displayName: client.business_name,
      phone: client.phone,
    });
  });

  app.get('/api/auth/owner-status', (_req, res) => {
    res.json(getOwnerPasscodeStatus());
  });

  app.post('/api/auth/owner-claim', (req, res) => {
    const passcode = String(req.body?.passcode || '');
    const result = claimOwnerPasscode(passcode);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const token = createSessionToken({
      sub: 'shopcom_owner',
      role: 'owner',
      displayName: 'ShopCom Owner',
    });
    res.json({ token, role: 'owner', displayName: 'ShopCom Owner' });
  });

  app.post('/api/auth/owner-login', (req, res) => {
    const passcode = String(req.body?.passcode || '');
    if (!verifyOwnerPasscode(passcode)) {
      res.status(401).json({ error: 'Invalid Owner passcode.' });
      return;
    }
    const token = createSessionToken({
      sub: 'shopcom_owner',
      role: 'owner',
      displayName: 'ShopCom Owner',
    });
    res.json({ token, role: 'owner', displayName: 'ShopCom Owner' });
  });

  // ==========================================
  // CLIENT WORKSPACE ROUTES (CLIENT OR OWNER)
  // ==========================================
  app.get('/api/clients/:id/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied to this client workspace.' });
      return;
    }

    const row = db
      .prepare('SELECT c.*, p.name as plan_name FROM clients c LEFT JOIN plans p ON c.plan_id = p.id WHERE c.id = ?')
      .get(clientId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown> | undefined;

    const products = db.prepare('SELECT * FROM client_products WHERE client_id = ? ORDER BY created_at DESC').all(clientId).map((p: any) => ({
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

    const sections = db.prepare('SELECT * FROM homepage_sections WHERE client_id = ? ORDER BY sort_order ASC').all(clientId).map((s: any) => ({
      id: s.id,
      clientId: s.client_id,
      sectionType: s.section_type,
      title: s.title,
      subtitle: s.subtitle,
      ctaLabel: s.cta_label,
      isVisible: Boolean(s.is_visible),
      sortOrder: Number(s.sort_order),
    }));

    const milestones = db.prepare('SELECT * FROM milestones WHERE client_id = ?').all(clientId).map((m: any) => ({
      id: m.id,
      clientId: m.client_id,
      title: m.title,
      phase: m.phase,
      status: m.status,
      dueDate: m.due_date,
      notes: m.notes,
    }));

    const accounting = db.prepare('SELECT * FROM accounting_entries WHERE client_id = ? ORDER BY created_at DESC').all(clientId).map((a: any) => ({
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

    const transactions = db.prepare('SELECT * FROM wallet_transactions WHERE client_id = ? ORDER BY created_at DESC LIMIT 100').all(clientId).map((t: any) => ({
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

    const orders = db.prepare('SELECT * FROM client_orders WHERE client_id = ? ORDER BY created_at DESC').all(clientId).map((o: any) => ({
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

    const enquiries = db.prepare('SELECT * FROM enquiries WHERE client_id = ? ORDER BY created_at DESC').all(clientId).map((e: any) => ({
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

    const templateSlots = db.prepare('SELECT * FROM template_slots').all();

    res.json({
      client: mapClientRow(row, secrets),
      products,
      sections,
      milestones,
      accounting,
      transactions,
      orders,
      enquiries,
      templateSlots,
      platformSettings: getPlatformSettings(),
    });
  });

  app.patch('/api/clients/:id/store-settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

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
    } = req.body as Record<string, string>;

    const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    const existingDomain = existing.custom_domain ? String(existing.custom_domain) : null;
    const existingDomainStatus = String(existing.domain_status || 'subdomain_active');
    const cleanDomain: string | null = customDomain !== undefined ? (customDomain.trim() || null) : existingDomain;
    const domainStatus: string = cleanDomain ? (cleanDomain === existingDomain ? existingDomainStatus : 'pending_dns') : 'subdomain_active';

    db.prepare(`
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
    `).run(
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

    const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown>;
    const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;
    res.json({ client: mapClientRow(updated, secrets) });
  });

  // Upgrade from 10-day Trial to Active Paid Plan
  app.post('/api/clients/:id/upgrade-plan', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const { planId } = req.body as { planId?: string };
    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown> | undefined;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    const targetPlanId = planId || String(client.plan_id);
    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(targetPlanId) as Record<string, unknown> | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }

    const renewsAt = new Date(Date.now() + 365 * 86400000).toISOString();
    db.prepare(`
      UPDATE clients SET
        plan_id = ?,
        billing_status = 'active',
        trial_ends_at = NULL,
        plan_renews_at = ?,
        storage_limit_mb = ?,
        traffic_limit_gb = ?
      WHERE id = ?
    `).run(targetPlanId, renewsAt, Number(plan.storage_limit_mb), Number(plan.traffic_limit_gb), clientId);

    const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown>;
    const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;
    res.json({ client: mapClientRow(updated, secrets), paidAmount: Number(plan.first_year_price) });
  });

  // Client API Integration Configuration (Strictly gated by Trial + Owner Permissions!)
  app.patch('/api/clients/:id/integrations', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown> | undefined;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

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
    } = req.body as Record<string, string>;

    const isTrial = client.billing_status === 'trial';

    // Enforce trial lock on live integrations
    if (isTrial && (razorpayMode && razorpayMode !== 'disabled' || shiprocketMode && shiprocketMode !== 'disabled' || whatsappMode && whatsappMode !== 'disabled')) {
      res.status(403).json({
        error: 'Live Razorpay, Shiprocket, and WhatsApp integrations cannot be enabled on a 10-day Free Trial. Upgrade to a paid plan first.',
      });
      return;
    }

    // Enforce ShopCom Owner backend permission gates
    if (razorpayMode === 'shopcom' && !client.allow_shopcom_razorpay) {
      res.status(403).json({
        error: 'ShopCom Managed Razorpay is not enabled for your account by ShopCom Admin. Request access or connect your own Razorpay keys.',
      });
      return;
    }
    if (shiprocketMode === 'shopcom' && !client.allow_shopcom_shiprocket) {
      res.status(403).json({
        error: 'ShopCom Managed Shiprocket is not enabled for your account by ShopCom Admin. Request access or connect your own Shiprocket account.',
      });
      return;
    }
    if (whatsappMode === 'shopcom' && !client.allow_shopcom_whatsapp) {
      res.status(403).json({
        error: 'ShopCom Managed WhatsApp API is not enabled for your account by ShopCom Admin. Request access or connect your own WhatsApp credentials.',
      });
      return;
    }
    if (geminiMode === 'shopcom' && !client.allow_shopcom_gemini) {
      res.status(403).json({ error: 'ShopCom Gemini AI is currently disabled for your account by ShopCom Admin.' });
      return;
    }

    // Save own credentials securely server-side if supplied
    db.prepare(`
      UPDATE client_secrets SET
        razorpay_key_id = COALESCE(NULLIF(?, ''), razorpay_key_id),
        razorpay_key_secret = COALESCE(NULLIF(?, ''), razorpay_key_secret),
        shiprocket_email = COALESCE(NULLIF(?, ''), shiprocket_email),
        shiprocket_password = COALESCE(NULLIF(?, ''), shiprocket_password),
        whatsapp_phone_id = COALESCE(NULLIF(?, ''), whatsapp_phone_id),
        whatsapp_access_token = COALESCE(NULLIF(?, ''), whatsapp_access_token)
      WHERE client_id = ?
    `).run(
      ownRazorpayKeyId ?? null,
      ownRazorpayKeySecret ?? null,
      ownShiprocketEmail ?? null,
      ownShiprocketPassword ?? null,
      ownWhatsappPhoneId ?? null,
      ownWhatsappToken ?? null,
      clientId
    );

    const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;

    if (razorpayMode === 'own' && (!secrets.razorpay_key_id || !secrets.razorpay_key_secret)) {
      res.status(400).json({ error: 'Enter your Razorpay Key ID and Key Secret before switching to Own API mode.' });
      return;
    }
    if (shiprocketMode === 'own' && (!secrets.shiprocket_email || !secrets.shiprocket_password)) {
      res.status(400).json({ error: 'Enter your Shiprocket email and password before switching to Own API mode.' });
      return;
    }
    if (whatsappMode === 'own' && (!secrets.whatsapp_phone_id || !secrets.whatsapp_access_token)) {
      res.status(400).json({ error: 'Enter your WhatsApp Phone Number ID and Access Token before switching to Own API mode.' });
      return;
    }

    db.prepare(`
      UPDATE clients SET
        razorpay_mode = COALESCE(?, razorpay_mode),
        shiprocket_mode = COALESCE(?, shiprocket_mode),
        whatsapp_mode = COALESCE(?, whatsapp_mode),
        gemini_mode = COALESCE(?, gemini_mode)
      WHERE id = ?
    `).run(razorpayMode ?? null, shiprocketMode ?? null, whatsappMode ?? null, geminiMode ?? null, clientId);

    const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown>;
    res.json({ client: mapClientRow(updated, secrets) });
  });

  // Client Products & Gemini SEO Generator
  app.post('/api/clients/:id/products', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const { name, sku, category, price, compareAtPrice, stock, description, seoTitle, seoDescription } = req.body as Record<string, unknown>;
    if (!String(name || '').trim() || Number(price) <= 0) {
      res.status(400).json({ error: 'Product name and positive price are required.' });
      return;
    }
    const prodId = id('prd');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO client_products (id, client_id, name, sku, category, price, compare_at_price, stock, description, seo_title, seo_description, is_published, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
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
    res.status(201).json({ ok: true, id: prodId });
  });

  app.delete('/api/clients/:id/products/:prodId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { id: clientId, prodId } = req.params;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    db.prepare('DELETE FROM client_products WHERE id = ? AND client_id = ?').run(prodId, clientId);
    res.json({ ok: true });
  });

  app.post('/api/clients/:id/gemini/product-copy', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const clientId = req.params.id;
      if (!canAccessClient(req, clientId)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const client = db.prepare('SELECT business_name, allow_shopcom_gemini FROM clients WHERE id = ?').get(clientId) as
        | { business_name: string; allow_shopcom_gemini: number }
        | undefined;
      if (!client || !client.allow_shopcom_gemini) {
        res.status(403).json({ error: 'Gemini AI access is not enabled for this client.' });
        return;
      }
      const { productName, category, tone } = req.body as Record<string, string>;
      if (!productName?.trim()) {
        res.status(400).json({ error: 'Product name is required.' });
        return;
      }
      const generated = await generateStoreCopyWithGemini({
        businessName: client.business_name,
        productName: productName.trim(),
        category: (category || 'General').trim(),
        tone,
      });
      res.json(generated);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gemini generation failed.' });
    }
  });

  // Homepage Builder Sections
  app.post('/api/clients/:id/sections', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const { sectionType, title, subtitle, ctaLabel } = req.body as Record<string, string>;
    if (!title?.trim()) {
      res.status(400).json({ error: 'Section title is required.' });
      return;
    }
    const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM homepage_sections WHERE client_id = ?').get(clientId) as { m: number }).m;
    const secId = id('sec');
    db.prepare(
      'INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
    ).run(secId, clientId, sectionType || 'banner', title.trim(), (subtitle || '').trim(), (ctaLabel || 'Explore').trim(), maxOrder + 1);
    res.status(201).json({ ok: true, id: secId });
  });

  app.patch('/api/clients/:id/sections/:secId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { id: clientId, secId } = req.params;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const { title, subtitle, ctaLabel, isVisible } = req.body as Record<string, unknown>;
    db.prepare(`
      UPDATE homepage_sections SET
        title = COALESCE(?, title),
        subtitle = COALESCE(?, subtitle),
        cta_label = COALESCE(?, cta_label),
        is_visible = COALESCE(?, is_visible)
      WHERE id = ? AND client_id = ?
    `).run(
      title !== undefined ? String(title) : null,
      subtitle !== undefined ? String(subtitle) : null,
      ctaLabel !== undefined ? String(ctaLabel) : null,
      isVisible !== undefined ? (isVisible ? 1 : 0) : null,
      secId,
      clientId
    );
    res.json({ ok: true });
  });

  app.delete('/api/clients/:id/sections/:secId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { id: clientId, secId } = req.params;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    db.prepare('DELETE FROM homepage_sections WHERE id = ? AND client_id = ?').run(secId, clientId);
    res.json({ ok: true });
  });

  // Billing & Full Accounting (Debtors, Creditors, Payments)
  app.post('/api/clients/:id/accounting', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const { entryType, partyName, partyPhone, referenceNo, amount, taxAmount, dueDate, status, notes } = req.body as Record<string, unknown>;
    if (!String(partyName || '').trim() || Number(amount) <= 0) {
      res.status(400).json({ error: 'Party name and positive amount are required.' });
      return;
    }
    const accId = id('acc');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO accounting_entries (id, client_id, entry_type, party_name, party_phone, reference_no, amount, tax_amount, due_date, status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
    res.status(201).json({ ok: true, id: accId });
  });

  app.patch('/api/clients/:id/accounting/:accId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { id: clientId, accId } = req.params;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const { status } = req.body as { status: string };
    db.prepare('UPDATE accounting_entries SET status = ? WHERE id = ? AND client_id = ?').run(status, accId, clientId);
    res.json({ ok: true });
  });

  // Wallet Recharge, Withdrawal, Orders, Shiprocket Dispatch & WhatsApp Send
  app.post('/api/clients/:id/wallet/recharge', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const clientId = req.params.id;
      if (!canAccessClient(req, clientId)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const amount = Number(req.body?.amount || 0);
      if (amount < 100 || amount > 500000) {
        res.status(400).json({ error: 'Recharge amount must be between Rs 100 and Rs 5,00,000.' });
        return;
      }

      const rzpOrder = await createRazorpayOrder({
        amountInr: amount,
        receipt: `wallet_${clientId}_${Date.now()}`,
      });

      const txId = id('tx');
      const now = new Date().toISOString();
      db.prepare('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?').run(amount, clientId);
      db.prepare(`
        INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
        VALUES (?, ?, 'wallet_recharge', ?, ?, 0, 'credit', 'completed', ?, ?, ?)
      `).run(
        txId,
        clientId,
        amount,
        amount,
        `Wallet recharge (${rzpOrder.live ? 'Razorpay Live' : 'Razorpay Sandbox'})`,
        rzpOrder.orderId,
        now
      );

      res.json({ ok: true, txId, rzpOrder });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Recharge failed.' });
    }
  });

  app.post('/api/clients/:id/wallet/withdraw', requireAuth, (req: AuthenticatedRequest, res) => {
    const clientId = req.params.id;
    if (!canAccessClient(req, clientId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const amount = Number(req.body?.amount || 0);
    if (amount < 100) {
      res.status(400).json({ error: 'Minimum bank withdrawal amount is Rs 100.' });
      return;
    }
    const client = db.prepare('SELECT wallet_balance, bank_account_number, bank_ifsc, upi_id FROM clients WHERE id = ?').get(clientId) as
      | { wallet_balance: number; bank_account_number: string; bank_ifsc: string; upi_id: string }
      | undefined;

    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    if (!client.bank_account_number && !client.upi_id) {
      res.status(400).json({ error: 'Add your bank account or UPI ID in Store & Bank Settings before withdrawing.' });
      return;
    }
    if (client.wallet_balance < amount) {
      res.status(400).json({ error: 'Insufficient wallet balance for withdrawal.' });
      return;
    }

    const txId = id('tx');
    const now = new Date().toISOString();
    db.prepare('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?').run(amount, clientId);
    db.prepare(`
      INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
      VALUES (?, ?, 'withdrawal_request', ?, ?, 0, 'debit', 'pending', ?, ?, ?)
    `).run(
      txId,
      clientId,
      amount,
      amount,
      `Bank withdrawal request (${client.bank_ifsc || client.upi_id})`,
      `WD-${Math.floor(1000 + Math.random() * 8999)}`,
      now
    );

    res.status(201).json({ ok: true, txId });
  });

  // Create order & optionally process via ShopCom Razorpay / Shiprocket
  app.post('/api/clients/:id/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const clientId = req.params.id;
      if (!canAccessClient(req, clientId)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown> | undefined;
      if (!client) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      if (client.billing_status === 'trial') {
        res.status(403).json({
          error: 'Real orders and payment/shipping execution are blocked on the 10-day Free Trial. Upgrade your plan to go live.',
        });
        return;
      }

      const { customerName, customerPhone, itemsSummary, totalAmount, dispatchNow } = req.body as Record<string, unknown>;
      const amt = Number(totalAmount || 0);
      if (!String(customerName || '').trim() || !String(customerPhone || '').trim() || amt <= 0) {
        res.status(400).json({ error: 'Customer name, phone, and positive order total are required.' });
        return;
      }

      const settings = getPlatformSettings();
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
        db.prepare('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?').run(net, clientId);
        db.prepare(`
          INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
          VALUES (?, ?, 'razorpay_collection', ?, ?, ?, 'credit', 'completed', ?, ?, ?)
        `).run(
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
          res.status(400).json({ error: 'Enter your pickup address in Store Settings before dispatching with ShopCom Shiprocket.' });
          return;
        }
        const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;
        const shipment = await createShiprocketShipment({
          pickupAddress: String(client.pickup_address),
          orderNumber: orderNum,
          customerName: String(customerName),
          customerPhone: String(customerPhone),
        });
        const totalShipCharge = Math.round(shipment.baseShippingCost * (1 + settings.shiprocketMarkupPercent / 100));
        const freshClient = db.prepare('SELECT wallet_balance FROM clients WHERE id = ?').get(clientId) as { wallet_balance: number };
        if (freshClient.wallet_balance < totalShipCharge) {
          res.status(400).json({
            error: `Insufficient ShopCom Wallet balance (need Rs ${totalShipCharge} for Shiprocket dispatch). Recharge wallet first.`,
          });
          return;
        }
        db.prepare('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?').run(totalShipCharge, clientId);
        db.prepare(`
          INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
          VALUES (?, ?, 'shiprocket_charge', ?, ?, 0, 'debit', 'completed', ?, ?, ?)
        `).run(id('tx'), clientId, totalShipCharge, totalShipCharge, `Shiprocket AWB ${shipment.awbNumber} (${shipment.courierName})`, orderNum, now);
        shippingMode = 'shopcom_shiprocket';
        shippingStatus = 'dispatched';
        awbNumber = shipment.awbNumber;
        shippingFeeCharged = totalShipCharge;
        void secrets;
      } else if (dispatchNow && shiprocketMode === 'own') {
        const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;
        const shipment = await createShiprocketShipment({
          pickupAddress: String(client.pickup_address || client.business_address || 'Store Pickup'),
          orderNumber: orderNum,
          customerName: String(customerName),
          customerPhone: String(customerPhone),
          customEmail: String(secrets?.shiprocket_email || ''),
          customPassword: String(secrets?.shiprocket_password || ''),
        });
        shippingMode = 'own_shiprocket';
        shippingStatus = 'dispatched';
        awbNumber = shipment.awbNumber;
      }

      db.prepare(`
        INSERT INTO client_orders (id, client_id, order_number, customer_name, customer_phone, items_summary, total_amount, payment_method, payment_status, shipping_mode, shipping_status, awb_number, shipping_fee_charged, disbursement_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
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

      res.status(201).json({ ok: true, id: ordId, orderNumber: orderNum, awbNumber, shippingFeeCharged });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Order creation failed.' });
    }
  });

  app.post('/api/clients/:id/whatsapp/send', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const clientId = req.params.id;
      if (!canAccessClient(req, clientId)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown> | undefined;
      if (!client) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      if (client.billing_status === 'trial') {
        res.status(403).json({ error: 'Live WhatsApp messaging is disabled during the 10-day Free Trial.' });
        return;
      }

      const mode = String(client.whatsapp_mode);
      if (mode === 'disabled') {
        res.status(400).json({ error: 'Enable WhatsApp API (ShopCom or Own) in API Integrations first.' });
        return;
      }
      if (mode === 'shopcom' && !client.allow_shopcom_whatsapp) {
        res.status(403).json({ error: 'ShopCom Managed WhatsApp is disabled by ShopCom Admin for your account.' });
        return;
      }

      const phone10 = normalizePhone(String(req.body?.phone || ''));
      const message = String(req.body?.message || '').trim();
      if (phone10.length !== 10 || !message) {
        res.status(400).json({ error: 'Valid 10-digit recipient phone and message text are required.' });
        return;
      }

      const settings = getPlatformSettings();
      if (mode === 'shopcom' && Number(client.wallet_balance) < settings.whatsappMessageRateInr) {
        res.status(400).json({ error: `Insufficient Wallet balance (requires Rs ${settings.whatsappMessageRateInr} per WhatsApp message).` });
        return;
      }

      const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;
      const sent = await sendWhatsappCustomMessage({
        phone10,
        message,
        customPhoneId: mode === 'own' ? String(secrets?.whatsapp_phone_id || '') : undefined,
        customToken: mode === 'own' ? String(secrets?.whatsapp_access_token || '') : undefined,
      });

      if (mode === 'shopcom') {
        const rate = settings.whatsappMessageRateInr;
        db.prepare('UPDATE clients SET wallet_balance = wallet_balance - ? WHERE id = ?').run(rate, clientId);
        db.prepare(`
          INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
          VALUES (?, ?, 'whatsapp_charge', ?, ?, 0, 'debit', 'completed', ?, ?, ?)
        `).run(id('tx'), clientId, rate, rate, `WhatsApp API message to +91 ${phone10}`, sent.messageId, new Date().toISOString());
      }

      res.json({ ok: true, ...sent });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'WhatsApp dispatch failed.' });
    }
  });

  // ==========================================
  // OWNER / SUPER-ADMIN BACKEND SYSTEM
  // ==========================================
  app.get('/api/owner/overview', requireAuth, requireOwner, (_req, res) => {
    const clients = db
      .prepare('SELECT c.*, p.name as plan_name FROM clients c LEFT JOIN plans p ON c.plan_id = p.id ORDER BY c.created_at DESC')
      .all()
      .map((r: any) => {
        const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(String(r.id)) as Record<string, unknown>;
        return mapClientRow(r, secrets);
      });

    const plans = (db.prepare('SELECT * FROM plans ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>).map((p) => ({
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

    const offers = (db.prepare('SELECT * FROM offers').all() as Array<Record<string, unknown>>).map((o) => ({
      id: String(o.id),
      code: String(o.code),
      title: String(o.title),
      discountType: String(o.discount_type),
      discountValue: Number(o.discount_value),
      applicablePlanId: o.applicable_plan_id ? String(o.applicable_plan_id) : null,
      isActive: Boolean(o.is_active),
      validUntil: String(o.valid_until),
    }));

    const transactions = db
      .prepare(`
        SELECT w.*, c.business_name as client_name
        FROM wallet_transactions w
        LEFT JOIN clients c ON w.client_id = c.id
        ORDER BY w.created_at DESC LIMIT 150
      `)
      .all()
      .map((t: any) => ({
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

    const orders = db
      .prepare(`
        SELECT o.*, c.business_name as client_name
        FROM client_orders o
        LEFT JOIN clients c ON o.client_id = c.id
        ORDER BY o.created_at DESC LIMIT 150
      `)
      .all()
      .map((o: any) => ({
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

    const enquiries = db
      .prepare(`
        SELECT e.*, c.business_name as client_name
        FROM enquiries e
        LEFT JOIN clients c ON e.client_id = c.id
        ORDER BY e.created_at DESC
      `)
      .all()
      .map((e: any) => ({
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

    const templateSlots = db.prepare('SELECT * FROM template_slots').all().map((s: any) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      version: s.version,
      routePrefix: s.route_prefix,
      status: s.status,
      description: s.description,
    }));

    const milestones = db
      .prepare(`
        SELECT m.*, c.business_name as client_name
        FROM milestones m
        LEFT JOIN clients c ON m.client_id = c.id
        ORDER BY m.due_date ASC
      `)
      .all()
      .map((m: any) => ({
        id: m.id,
        clientId: m.client_id,
        clientName: m.client_name || m.client_id,
        title: m.title,
        phase: m.phase,
        status: m.status,
        dueDate: m.due_date,
        notes: m.notes,
      }));

    res.json({
      clients,
      plans,
      offers,
      transactions,
      orders,
      enquiries,
      milestones,
      templateSlots,
      settings: {
        ...getPlatformSettings(),
        ownerPasscodeEnvLocked: Boolean((process.env.OWNER_ADMIN_PASSCODE || '').trim()),
      },
    });
  });

  // Owner: Update client plan, storage/traffic limits, status, and API permissions!
  // IMPORTANT: When owner disables allow_shopcom_<api>, automatically force <api>_mode = 'disabled' if it was 'shopcom'.
  app.patch('/api/owner/clients/:id', requireAuth, requireOwner, (req, res) => {
    const clientId = req.params.id;
    const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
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

    db.prepare(`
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
    `).run(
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

    const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<string, unknown>;
    const secrets = db.prepare('SELECT * FROM client_secrets WHERE client_id = ?').get(clientId) as Record<string, unknown>;
    res.json({ client: mapClientRow(updated, secrets) });
  });

  // Owner: Create user/client directly from backend
  app.post('/api/owner/clients', requireAuth, requireOwner, (req, res) => {
    const { businessName, ownerName, username, email, phone, password, planId, billingStatus, subdomain } = req.body as Record<string, string>;
    if (!businessName?.trim() || !ownerName?.trim() || !username?.trim() || !phone?.trim() || !password || !planId) {
      res.status(400).json({ error: 'Required user fields missing.' });
      return;
    }
    const cleanPhone = normalizePhone(phone);
    const cleanSub = (subdomain || businessName).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32);
    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(planId) as Record<string, unknown> | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM clients WHERE subdomain = ? OR username = ? OR phone = ?').get(cleanSub, username.trim().toLowerCase(), cleanPhone);
    if (existing) {
      res.status(409).json({ error: 'Duplicate subdomain, username, or phone number.' });
      return;
    }

    const clientId = id('cli');
    const now = new Date().toISOString();
    const isTrial = billingStatus === 'trial';
    db.prepare(`
      INSERT INTO clients (
        id, business_name, owner_name, username, email, phone, password_hash,
        plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
        subdomain, domain_status, storage_used_mb, storage_limit_mb,
        traffic_used_gb, traffic_limit_gb, template_slot_id, wallet_balance,
        allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp, allow_shopcom_gemini,
        razorpay_mode, shiprocket_mode, whatsapp_mode, gemini_mode
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'subdomain_active', 0, ?, 0, ?, 'slot_unassigned', 0, 0, 0, 0, 1, 'disabled', 'disabled', 'disabled', 'disabled')
    `).run(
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
    db.prepare('INSERT INTO client_secrets (client_id) VALUES (?)').run(clientId);
    res.status(201).json({ ok: true, id: clientId });
  });

  // Owner: Manage Plans, Offers, Fees, Withdrawals, Milestones, Enquiries
  app.post('/api/owner/plans', requireAuth, requireOwner, (req, res) => {
    const { id: planId, name, category, audience, tagline, firstYearPrice, renewalPrice, storageLimitMb, trafficLimitGb, features } = req.body as Record<string, unknown>;
    if (!String(name || '').trim()) {
      res.status(400).json({ error: 'Plan name is required.' });
      return;
    }
    const targetId = planId ? String(planId) : id('plan');
    db.prepare(`
      INSERT OR REPLACE INTO plans (id, name, category, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 10, ?, 1, 9)
    `).run(
      targetId,
      String(name).trim(),
      String(category || 'ecommerce_full'),
      String(audience || 'For growing businesses'),
      String(tagline || ''),
      Number(firstYearPrice || 5000),
      Number(renewalPrice || 500),
      Number(storageLimitMb || 1024),
      Number(trafficLimitGb || 25),
      JSON.stringify(Array.isArray(features) ? features : ['Single-server hosted site', 'Client dashboard & billing']),
    );
    res.status(201).json({ ok: true, id: targetId });
  });

  app.post('/api/owner/offers', requireAuth, requireOwner, (req, res) => {
    const { code, title, discountType, discountValue, applicablePlanId, validUntil } = req.body as Record<string, unknown>;
    if (!String(code || '').trim() || !String(title || '').trim()) {
      res.status(400).json({ error: 'Offer code and title are required.' });
      return;
    }
    const offerId = id('offer');
    db.prepare(`
      INSERT INTO offers (id, code, title, discount_type, discount_value, applicable_plan_id, is_active, valid_until)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      offerId,
      String(code).trim().toUpperCase(),
      String(title).trim(),
      String(discountType || 'percent'),
      Number(discountValue || 10),
      applicablePlanId ? String(applicablePlanId) : null,
      String(validUntil || '2027-03-31')
    );
    res.status(201).json({ ok: true, id: offerId });
  });

  app.patch('/api/owner/settings', requireAuth, requireOwner, (req, res) => {
    const { razorpayPlatformFeePercent, shiprocketMarkupPercent, whatsappMessageRateInr } = req.body as Record<string, number>;
    if (razorpayPlatformFeePercent !== undefined) {
      db.prepare('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)').run('razorpay_platform_fee_percent', String(razorpayPlatformFeePercent));
    }
    if (shiprocketMarkupPercent !== undefined) {
      db.prepare('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)').run('shiprocket_markup_percent', String(shiprocketMarkupPercent));
    }
    if (whatsappMessageRateInr !== undefined) {
      db.prepare('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)').run('whatsapp_message_rate_inr', String(whatsappMessageRateInr));
    }
    res.json({ settings: getPlatformSettings() });
  });

  app.patch('/api/owner/withdrawals/:txId', requireAuth, requireOwner, (req, res) => {
    const { txId } = req.params;
    const { action } = req.body as { action: 'approve' | 'reject' };
    const tx = db.prepare('SELECT * FROM wallet_transactions WHERE id = ?').get(txId) as Record<string, unknown> | undefined;
    if (!tx || tx.tx_type !== 'withdrawal_request' || tx.status !== 'pending') {
      res.status(404).json({ error: 'Pending withdrawal request not found.' });
      return;
    }
    if (action === 'approve') {
      db.prepare("UPDATE wallet_transactions SET status = 'completed', tx_type = 'withdrawal_paid' WHERE id = ?").run(txId);
    } else {
      db.prepare("UPDATE wallet_transactions SET status = 'rejected' WHERE id = ?").run(txId);
      db.prepare('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?').run(Number(tx.amount), String(tx.client_id));
    }
    res.json({ ok: true });
  });

  app.post('/api/owner/clients/:id/wallet-adjust', requireAuth, requireOwner, (req, res) => {
    const clientId = req.params.id;
    const { amount, direction, description } = req.body as { amount: number; direction: 'credit' | 'debit'; description: string };
    const val = Number(amount || 0);
    if (val <= 0) {
      res.status(400).json({ error: 'Positive amount is required.' });
      return;
    }
    if (direction === 'credit') {
      db.prepare('UPDATE clients SET wallet_balance = wallet_balance + ? WHERE id = ?').run(val, clientId);
    } else {
      db.prepare('UPDATE clients SET wallet_balance = MAX(0, wallet_balance - ?) WHERE id = ?').run(val, clientId);
    }
    db.prepare(`
      INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
      VALUES (?, ?, 'owner_adjustment', ?, ?, 0, ?, 'completed', ?, 'ADMIN_ADJ', ?)
    `).run(id('tx'), clientId, val, val, direction, description || 'Owner wallet adjustment', new Date().toISOString());
    res.json({ ok: true });
  });

  app.post('/api/owner/milestones', requireAuth, requireOwner, (req, res) => {
    const { clientId, title, phase, status, dueDate, notes } = req.body as Record<string, string>;
    if (!clientId || !title?.trim()) {
      res.status(400).json({ error: 'Client ID and milestone title are required.' });
      return;
    }
    const msId = id('ms');
    db.prepare('INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      msId,
      clientId,
      title.trim(),
      phase || 'Delivery',
      status || 'in_progress',
      dueDate || new Date().toISOString().slice(0, 10),
      notes || ''
    );
    res.status(201).json({ ok: true, id: msId });
  });

  app.patch('/api/owner/enquiries/:enqId', requireAuth, requireOwner, (req, res) => {
    const { status } = req.body as { status: string };
    db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(status, req.params.enqId);
    res.json({ ok: true });
  });

  app.delete('/api/owner/enquiries/:enqId', requireAuth, requireOwner, (req, res) => {
    db.prepare('DELETE FROM enquiries WHERE id = ?').run(req.params.enqId);
    res.json({ ok: true });
  });

  app.delete('/api/owner/clients/:id', requireAuth, requireOwner, (req, res) => {
    db.prepare('DELETE FROM clients WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.patch('/api/owner/clients/:id/password', requireAuth, requireOwner, (req, res) => {
    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    db.prepare('UPDATE clients SET password_hash = ? WHERE id = ?').run(hashPassword(password), req.params.id);
    res.json({ ok: true });
  });

  app.patch('/api/owner/plans/:id', requireAuth, requireOwner, (req, res) => {
    const planId = req.params.id;
    const body = req.body as Record<string, unknown>;
    db.prepare(`
      UPDATE plans SET
        name = COALESCE(?, name),
        first_year_price = COALESCE(?, first_year_price),
        renewal_price = COALESCE(?, renewal_price),
        storage_limit_mb = COALESCE(?, storage_limit_mb),
        traffic_limit_gb = COALESCE(?, traffic_limit_gb),
        is_active = COALESCE(?, is_active)
      WHERE id = ?
    `).run(
      body.name !== undefined ? String(body.name) : null,
      body.firstYearPrice !== undefined ? Number(body.firstYearPrice) : null,
      body.renewalPrice !== undefined ? Number(body.renewalPrice) : null,
      body.storageLimitMb !== undefined ? Number(body.storageLimitMb) : null,
      body.trafficLimitGb !== undefined ? Number(body.trafficLimitGb) : null,
      body.isActive !== undefined ? (body.isActive ? 1 : 0) : null,
      planId
    );
    res.json({ ok: true });
  });

  app.delete('/api/owner/plans/:id', requireAuth, requireOwner, (req, res) => {
    db.prepare('DELETE FROM plans WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.patch('/api/owner/offers/:id', requireAuth, requireOwner, (req, res) => {
    const { isActive } = req.body as { isActive: boolean };
    db.prepare('UPDATE offers SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, req.params.id);
    res.json({ ok: true });
  });

  app.delete('/api/owner/offers/:id', requireAuth, requireOwner, (req, res) => {
    db.prepare('DELETE FROM offers WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.patch('/api/owner/orders/:id', requireAuth, requireOwner, (req, res) => {
    const { shippingStatus, paymentStatus, disbursementStatus } = req.body as Record<string, string>;
    db.prepare(`
      UPDATE client_orders SET
        shipping_status = COALESCE(?, shipping_status),
        payment_status = COALESCE(?, payment_status),
        disbursement_status = COALESCE(?, disbursement_status)
      WHERE id = ?
    `).run(shippingStatus ?? null, paymentStatus ?? null, disbursementStatus ?? null, req.params.id);
    res.json({ ok: true });
  });

  app.patch('/api/owner/milestones/:id', requireAuth, requireOwner, (req, res) => {
    const { status, notes } = req.body as Record<string, string>;
    db.prepare('UPDATE milestones SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?').run(
      status ?? null,
      notes ?? null,
      req.params.id
    );
    res.json({ ok: true });
  });

  app.delete('/api/owner/milestones/:id', requireAuth, requireOwner, (req, res) => {
    db.prepare('DELETE FROM milestones WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/owner/template-slots', requireAuth, requireOwner, (req, res) => {
    const { name, category, version, routePrefix, status, description } = req.body as Record<string, string>;
    if (!name?.trim()) {
      res.status(400).json({ error: 'Template slot name is required.' });
      return;
    }
    const slotId = id('slot');
    db.prepare(
      'INSERT INTO template_slots (id, name, category, version, route_prefix, status, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      slotId,
      name.trim(),
      category || 'ecommerce_full',
      version || 'v1.0',
      routePrefix || `/site/${slotId}`,
      status || 'awaiting_code',
      description || ''
    );
    res.status(201).json({ ok: true, id: slotId });
  });

  app.patch('/api/owner/template-slots/:id', requireAuth, requireOwner, (req, res) => {
    const { status, version, routePrefix, description } = req.body as Record<string, string>;
    db.prepare(`
      UPDATE template_slots SET
        status = COALESCE(?, status),
        version = COALESCE(?, version),
        route_prefix = COALESCE(?, route_prefix),
        description = COALESCE(?, description)
      WHERE id = ?
    `).run(status ?? null, version ?? null, routePrefix ?? null, description ?? null, req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/owner/change-passcode', requireAuth, requireOwner, (req, res) => {
    if ((process.env.OWNER_ADMIN_PASSCODE || '').trim()) {
      res.status(400).json({
        error: 'OWNER_ADMIN_PASSCODE is managed via environment Secrets. Update it in your Secrets / Cloudflare environment panel.',
      });
      return;
    }
    const newPasscode = String(req.body?.newPasscode || '').trim();
    if (newPasscode.length < 6) {
      res.status(400).json({ error: 'New Owner passcode must be at least 6 characters.' });
      return;
    }
    db.prepare('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)').run(
      'owner_passcode_hash',
      hashPassword(newPasscode)
    );
    res.json({ ok: true });
  });

  app.post('/api/owner/gemini/insights', requireAuth, requireOwner, async (_req, res) => {
    try {
      const clientsCount = (db.prepare('SELECT COUNT(*) as c FROM clients').get() as { c: number }).c;
      const trialCount = (db.prepare("SELECT COUNT(*) as c FROM clients WHERE billing_status = 'trial'").get() as { c: number }).c;
      const rzpVol = (db.prepare("SELECT COALESCE(SUM(gross_amount), 0) as s FROM wallet_transactions WHERE tx_type = 'razorpay_collection'").get() as { s: number }).s;
      const feeVol = (db.prepare("SELECT COALESCE(SUM(fee_amount), 0) as s FROM wallet_transactions WHERE tx_type = 'razorpay_collection'").get() as { s: number }).s;
      const shipVol = (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM wallet_transactions WHERE tx_type = 'shiprocket_charge'").get() as { s: number }).s;
      const summary = `Total Clients: ${clientsCount}, Active Trials: ${trialCount}, Razorpay Gross Volume: Rs ${rzpVol}, Platform Fees Earned: Rs ${feeVol}, Shiprocket Wallet Spend: Rs ${shipVol}`;
      const insights = await generateOwnerInsightsWithGemini(summary);
      res.json({ insights });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate insights.' });
    }
  });

  // ==========================================
  // VITE MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // ==========================================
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

  app.listen(3000, '0.0.0.0', () => {
    console.log('ShopCom SaaS server listening on http://0.0.0.0:3000');
  });
}

startServer().catch((err) => {
  console.error('Failed to start ShopCom server:', err);
  process.exit(1);
});
