import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * SSRF-safe Web Push endpoint validator + responsive Human Mastery email templates (M4).
 * Lock-screen & email privacy invariant: never include intimate user answers, notes,
 * financial amounts, health limits, or relationship details.
 */

const BLOCKED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '169.254.169.254',
  'metadata.google.internal',
]);

export function validatePushEndpoint(raw: string): { ok: boolean; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: 'URL inválida.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'El endpoint push debe usar HTTPS.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTS.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { ok: false, reason: 'Endpoint push no permitido (red privada).' };
  }
  if (host.endsWith('.nip.io') || host.endsWith('.sslip.io') || host === 'localtest.me' || host.endsWith('.localtest.me')) {
    return { ok: false, reason: 'Ese nombre codifica una dirección y no se acepta como endpoint push.' };
  }
  return { ok: true };
}

export function isPrivateAddress(address: string): boolean {
  const host = address.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTS.has(host) || host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
    return true;
  }
  const mapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const ipv4 = mapped?.[1] ?? (isIP(host) === 4 ? host : null);
  if (!ipv4) return false;
  return (
    ipv4.startsWith('10.') ||
    ipv4.startsWith('127.') ||
    ipv4.startsWith('0.') ||
    ipv4.startsWith('169.254.') ||
    ipv4.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ipv4)
  );
}

/** Resolve at use time. A check done only at registration does not stop DNS rebinding. */
export async function validatePushEndpointLive(raw: string): Promise<{ ok: boolean; reason?: string }> {
  const shape = validatePushEndpoint(raw);
  if (!shape.ok) return shape;
  const host = new URL(raw).hostname;
  try {
    const resolved = await lookup(host);
    if (isPrivateAddress(resolved.address)) {
      return { ok: false, reason: 'El endpoint resuelve a una red no pública.' };
    }
  } catch {
    return { ok: false, reason: 'No se pudo resolver el endpoint push.' };
  }
  return { ok: true };
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

export function renderHumanMasteryEmail(input: {
  category: 'ACCOMPANIMENT' | 'BILLING';
  title: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
}): { subject: string; html: string; text: string } {
  const eyebrow = input.category === 'BILLING' ? 'MK · MEMBRESÍA' : 'MK · ACOMPAÑAMIENTO';
  const safeHref = input.ctaUrl.startsWith('https://') || input.ctaUrl.startsWith('/') ? input.ctaUrl : '/panel';
  const title = escapeHtml(input.title);
  const body = escapeHtml(input.body);
  const ctaLabel = escapeHtml(input.ctaLabel);
  const html = `<!doctype html>
<html lang="es">
<body style="margin:0;padding:24px;background:#0C0D10;color:#F3F1ED;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#14161A;border-radius:18px;border:1px solid rgba(255,255,255,0.08);">
    <tr><td style="padding:28px 24px;">
      <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#DDB878;font-weight:600;">${eyebrow}</p>
      <h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#F3F1ED;font-weight:600;">${title}</h1>
      <p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#A6A9B2;">${body}</p>
      <a href="${escapeHtml(safeHref)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#C4252E;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;">${ctaLabel}</a>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#8B909C;">Por privacidad, este correo nunca incluye tus metas, notas ni datos personales. Puedes ajustar tus avisos en Cuenta.</p>
    </td></tr>
  </table>
</body>
</html>`;
  const text = `${eyebrow}\n\n${input.title}\n\n${input.body}\n\n${input.ctaLabel}: ${safeHref}\n`;
  return { subject: `${input.title} — Maximus Kratos`, html, text };
}
