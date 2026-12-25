import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type Router } from 'express';
import nodemailer, { type Transporter } from 'nodemailer';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  GAME_PRICE_INR,
  GAME_TRIAL_PRICE_INR,
  SELLER_PAYOUT_EMAIL,
} from '../src/game/types.ts';

const EMAIL_RE = /^[^\s@<>()\[\]\\,;:"']{1,64}@[^\s@<>()\[\]\\,;:"']{1,189}\.[^\s@<>()\[\]\\,;:"']{2,24}$/;
const ORDER_CODE_RE = /^[A-Za-z0-9_-]{3,40}$/;
const UTR_RE = /^[A-Za-z0-9]{8,22}$/;
const MAX_DEDUP_ENTRIES = 10000;

function readFirebaseProjectId(): string | null {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PROJECT_ID.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  const baseDir = import.meta.dirname ?? process.cwd();
  const candidates = [
    path.resolve(baseDir, 'firebase-applet-config.json'),
    path.resolve(baseDir, '..', 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { projectId?: unknown };
        if (typeof parsed.projectId === 'string' && parsed.projectId.trim() && parsed.projectId !== 'remixed-project-id') {
          return parsed.projectId.trim();
        }
      }
    } catch {
      // Ignore malformed candidate and check next
    }
  }
  return null;
}

let cachedAdminApp: App | null = null;
function getAdminAuth() {
  if (!cachedAdminApp) {
    const projectId = readFirebaseProjectId();
    if (!projectId) {
      throw new Error('Firebase project ID is unavailable for token verification.');
    }
    cachedAdminApp = getApps().length ? getApp() : initializeApp({ projectId });
  }
  return getAuth(cachedAdminApp);
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function getSmtpConfig(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim() ?? '';
  const pass = process.env.SMTP_PASS?.trim() ?? '';
  if (!user || !pass) return null;

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const parsedPort = Number(process.env.SMTP_PORT?.trim() || '465');
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 465;
  const secure = port === 465;
  const rawFrom = process.env.MAIL_FROM?.trim();
  const from = rawFrom ? stripHeaderBreaks(rawFrom) : `Sunline City <${stripHeaderBreaks(user)}>`;

  return { host, port, secure, user, pass, from };
}

let cachedTransporter: Transporter | null = null;
let cachedTransportKey = '';

function getTransporter(): { transporter: Transporter; from: string } | null {
  const cfg = getSmtpConfig();
  if (!cfg) return null;

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.pass.length}:${cfg.from}`;
  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
    cachedTransportKey = key;
  }
  return { transporter: cachedTransporter, from: cfg.from };
}

function stripHeaderBreaks(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeDisplayText(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const clean = stripHeaderBreaks(value).slice(0, maxLen);
  return clean.length > 0 ? clean : fallback;
}

function isValidEmail(email: string): boolean {
  return email.length <= 254 && !/[\r\n\0]/.test(email) && EMAIL_RE.test(email);
}

function isOwnerToken(decoded: DecodedIdToken): boolean {
  return Boolean(
    decoded.email_verified === true &&
      typeof decoded.email === 'string' &&
      decoded.email.toLowerCase() === SELLER_PAYOUT_EMAIL.toLowerCase()
  );
}

function rememberKey(set: Set<string>, key: string) {
  if (set.size >= MAX_DEDUP_ENTRIES) {
    const first = set.values().next().value;
    if (first) set.delete(first);
  }
  set.add(key);
}

async function verifyBearerToken(req: Request): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) return null;
  try {
    return await getAdminAuth().verifyIdToken(token);
  } catch {
    return null;
  }
}

function buildWelcomeEmail(displayName: string) {
  const safeName = escapeHtml(displayName);
  const subject = 'Welcome to Sunline City!';
  const text = [
    `Hi ${displayName},`,
    '',
    'Welcome to Sunline City — our live Multiplayer Open World Game! We are glad to have you on the streets.',
    '',
    'Here is what you can enjoy right away:',
    '- 30 Minutes FREE Every Day — available 24/7 anytime, resets daily at 12:00 AM IST.',
    '- Guard Mode — turn on your 10-minute shield anytime to stay safe from other real players (10-minute cooldown after).',
    '- City Toll Gates — drive through to auto-pay tolls ($150–$250). Keep enough cash so police do not arrest you!',
    '- Heists, Police Chases & Garage — pull off vault jobs, upgrade your ride, and climb the live leaderboard.',
    '',
    `Need help? Contact us anytime at ${SELLER_PAYOUT_EMAIL}.`,
    '',
    'See you in the city!',
    '— Sunline City Team',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#0B0F14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#E2E8F0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B0F14;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#121820;border:1px solid rgba(255,255,255,0.1);border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);background:#0F151C;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#34D399;font-weight:700;">Sunline City</div>
              <h1 style="margin:8px 0 0;font-size:22px;line-height:1.25;color:#F8FAFC;">Welcome to the Streets, ${safeName}!</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:1.65;color:#CBD5E1;">
              <p style="margin:0 0 16px;">Welcome to <strong style="color:#F8FAFC;">Sunline City</strong> — our live Multiplayer Open World Game. Your account is ready and your daily free play is active right now.</p>
              <div style="background:#0B0F14;border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:16px 18px;margin:0 0 18px;">
                <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.1em;color:#E5A93B;font-weight:700;margin-bottom:10px;">What you can enjoy right away</div>
                <ul style="margin:0;padding-left:18px;color:#E2E8F0;line-height:1.7;">
                  <li><strong>30 Minutes FREE Every Day</strong> — open 24/7, resets at 12:00 AM IST.</li>
                  <li><strong>Guard Mode</strong> — 10-minute shield from other real players (10-minute cooldown).</li>
                  <li><strong>City Toll Gates</strong> — auto-pay tolls ($150–$250); keep cash handy to avoid police arrest.</li>
                  <li><strong>Heists &amp; Garage</strong> — complete vault runs, customize rides, and climb the leaderboard.</li>
                </ul>
              </div>
              <p style="margin:0 0 8px;">Need help? Reply or write to <a href="mailto:${escapeHtml(SELLER_PAYOUT_EMAIL)}" style="color:#34D399;text-decoration:none;">${escapeHtml(SELLER_PAYOUT_EMAIL)}</a>.</p>
              <p style="margin:18px 0 0;color:#94A3B8;">See you in the city!<br/><strong style="color:#F8FAFC;">— Sunline City Team</strong></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

function buildPurchaseVerifiedEmail(params: {
  buyerName: string;
  orderCode: string;
  edition: 'trial' | 'full';
  amountInr: number;
  utr: string;
}) {
  const isTrial = params.edition === 'trial';
  const planLabel = isTrial ? 'Monthly Subscription (30 Days)' : 'Founders Edition (Lifetime Pass)';
  const statusLabel = isTrial ? 'Active (30 days from today, server time)' : 'Active (Lifetime Ownership)';
  const subject = isTrial
    ? `Payment Verified — Monthly Pass Active (${params.orderCode})`
    : `Payment Verified — Founders Edition Unlocked (${params.orderCode})`;

  const safeName = escapeHtml(params.buyerName);
  const safePlan = escapeHtml(planLabel);
  const safeOrder = escapeHtml(params.orderCode);
  const safeUtr = escapeHtml(params.utr);
  const safeStatus = escapeHtml(statusLabel);

  const noteText = isTrial
    ? 'You now have unlimited 24/7 access for the next 30 days. When your month ends, you can renew manually anytime via UPI — zero auto-debit.'
    : 'Welcome to the Founding Owners club! Your Gold Founder Crest, membership card, and exclusive Obsidian Gold & Champagne Satin garage finishes are unlocked forever.';

  const text = [
    `Hi ${params.buyerName},`,
    '',
    'Your UPI payment has been verified and approved by the Sunline City owner!',
    '',
    `Plan: ${planLabel}`,
    `Amount Verified: INR ${params.amountInr}`,
    `Order Code: ${params.orderCode}`,
    `UTR Reference: ${params.utr}`,
    `Account Status: ${statusLabel}`,
    '',
    noteText,
    '',
    'Thank you for supporting Sunline City!',
    `— Sunline City Owner (${SELLER_PAYOUT_EMAIL})`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#0B0F14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#E2E8F0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B0F14;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#121820;border:1px solid rgba(52,211,153,0.28);border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);background:#0F151C;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#34D399;font-weight:700;">Payment Verified Receipt</div>
              <h1 style="margin:8px 0 0;font-size:22px;line-height:1.25;color:#F8FAFC;">${isTrial ? 'Monthly Pass Active!' : 'Founders Edition Unlocked!'}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:1.65;color:#CBD5E1;">
              <p style="margin:0 0 18px;">Hi <strong style="color:#F8FAFC;">${safeName}</strong>, your UPI payment has been verified and approved by the Sunline City owner.</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B0F14;border:1px solid rgba(255,255,255,0.08);border-radius:8px;margin:0 0 18px;font-size:13px;">
                <tr>
                  <td style="padding:10px 14px;color:#94A3B8;border-bottom:1px solid rgba(255,255,255,0.06);">Plan</td>
                  <td style="padding:10px 14px;color:#F8FAFC;font-weight:600;text-align:right;border-bottom:1px solid rgba(255,255,255,0.06);">${safePlan}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;color:#94A3B8;border-bottom:1px solid rgba(255,255,255,0.06);">Amount Verified</td>
                  <td style="padding:10px 14px;color:#34D399;font-weight:700;text-align:right;border-bottom:1px solid rgba(255,255,255,0.06);">₹${params.amountInr}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;color:#94A3B8;border-bottom:1px solid rgba(255,255,255,0.06);">Order Code</td>
                  <td style="padding:10px 14px;color:#F8FAFC;font-family:monospace;text-align:right;border-bottom:1px solid rgba(255,255,255,0.06);">${safeOrder}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;color:#94A3B8;border-bottom:1px solid rgba(255,255,255,0.06);">UTR Reference</td>
                  <td style="padding:10px 14px;color:#E5A93B;font-family:monospace;text-align:right;border-bottom:1px solid rgba(255,255,255,0.06);">${safeUtr}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;color:#94A3B8;">Status</td>
                  <td style="padding:10px 14px;color:#34D399;font-weight:600;text-align:right;">${safeStatus}</td>
                </tr>
              </table>
              <p style="margin:0 0 18px;">${escapeHtml(noteText)}</p>
              <p style="margin:0;color:#94A3B8;">Thank you for supporting Sunline City!<br/><strong style="color:#F8FAFC;">— Sunline City Owner</strong> (<a href="mailto:${escapeHtml(SELLER_PAYOUT_EMAIL)}" style="color:#34D399;text-decoration:none;">${escapeHtml(SELLER_PAYOUT_EMAIL)}</a>)</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export function createEmailRouter(): Router {
  const router = express.Router();
  router.use(express.json({ limit: '16kb' }));

  const sentWelcomeUids = new Set<string>();
  const sentOrderCodes = new Set<string>();

  // Owner-only status check (exposes only whether SMTP secrets are configured — never values)
  router.get('/status', async (req: Request, res: Response) => {
    const decoded = await verifyBearerToken(req);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOwnerToken(decoded)) {
      res.status(403).json({ error: 'Owner access required.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ configured: getSmtpConfig() !== null });
  });

  // Sends the Welcome Email ONLY to the verified signed-in user's own email address (never arbitrary recipients)
  router.post('/welcome', async (req: Request, res: Response) => {
    const decoded = await verifyBearerToken(req);
    if (!decoded || decoded.email_verified !== true || typeof decoded.email !== 'string') {
      res.status(401).json({ error: 'Verified sign-in required.' });
      return;
    }

    const recipient = decoded.email.trim().toLowerCase();
    if (!isValidEmail(recipient)) {
      res.status(400).json({ error: 'Invalid account email address.' });
      return;
    }

    if (sentWelcomeUids.has(decoded.uid)) {
      res.json({ sent: false, alreadySent: true, configured: getSmtpConfig() !== null });
      return;
    }

    const mailer = getTransporter();
    if (!mailer) {
      res.json({ sent: false, configured: false });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { displayName?: unknown };
    const displayName = sanitizeDisplayText(
      body.displayName ?? decoded.name ?? recipient.split('@')[0],
      40,
      'Driver'
    );
    const mail = buildWelcomeEmail(displayName);

    try {
      await mailer.transporter.sendMail({
        from: mailer.from,
        to: recipient,
        subject: stripHeaderBreaks(mail.subject),
        text: mail.text,
        html: mail.html,
      });
      rememberKey(sentWelcomeUids, decoded.uid);
      res.json({ sent: true, configured: true });
    } catch (err) {
      console.error('Failed to send welcome email:', err instanceof Error ? err.message : 'SMTP error');
      res.status(502).json({ sent: false, configured: true, error: 'Email delivery failed.' });
    }
  });

  // Sends the Purchase Verification Email (strictly owner-only)
  router.post('/purchase-verified', async (req: Request, res: Response) => {
    const decoded = await verifyBearerToken(req);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOwnerToken(decoded)) {
      res.status(403).json({ error: 'Only the verified store owner can send purchase verification emails.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const buyerEmail = typeof body.buyerEmail === 'string' ? body.buyerEmail.trim().toLowerCase() : '';
    const orderCode = typeof body.orderCode === 'string' ? body.orderCode.trim().toUpperCase() : '';
    const utr = typeof body.utr === 'string' ? body.utr.trim().toUpperCase() : '';
    const edition: 'trial' | 'full' | null =
      body.edition === 'trial' ? 'trial' : body.edition === 'full' ? 'full' : null;
    const buyerName = sanitizeDisplayText(body.buyerName, 40, 'Player');

    if (!isValidEmail(buyerEmail)) {
      res.status(400).json({ error: 'Invalid buyer email address.' });
      return;
    }
    if (!ORDER_CODE_RE.test(orderCode)) {
      res.status(400).json({ error: 'Invalid order code.' });
      return;
    }
    if (!UTR_RE.test(utr)) {
      res.status(400).json({ error: 'Invalid UTR reference.' });
      return;
    }
    if (!edition) {
      res.status(400).json({ error: 'Invalid edition.' });
      return;
    }

    if (sentOrderCodes.has(orderCode)) {
      res.json({ sent: false, alreadySent: true, configured: getSmtpConfig() !== null });
      return;
    }

    const mailer = getTransporter();
    if (!mailer) {
      res.json({ sent: false, configured: false });
      return;
    }

    // Authoritative server-side price mapping — never trusts client-supplied amount
    const amountInr = edition === 'trial' ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR;
    const mail = buildPurchaseVerifiedEmail({
      buyerName,
      orderCode,
      edition,
      amountInr,
      utr,
    });

    try {
      await mailer.transporter.sendMail({
        from: mailer.from,
        to: buyerEmail,
        replyTo: SELLER_PAYOUT_EMAIL,
        subject: stripHeaderBreaks(mail.subject),
        text: mail.text,
        html: mail.html,
      });
      rememberKey(sentOrderCodes, orderCode);
      res.json({ sent: true, configured: true });
    } catch (err) {
      console.error('Failed to send purchase verification email:', err instanceof Error ? err.message : 'SMTP error');
      res.status(502).json({ sent: false, configured: true, error: 'Email delivery failed.' });
    }
  });

  return router;
}
