/**
 * OneSignal REST API v2 üzerinden anlık bildirim ve e-posta gönderme yardımcıları.
 * Anahtarlar yalnızca Worker gizli değişkenlerinden (env) okunur; koda gömülmez.
 */
export type OneSignalEnv = {
  ONESIGNAL_APP_ID?: string;
  ONESIGNAL_REST_API_KEY?: string;
  ONESIGNAL_EMAIL_FROM?: string;
  ONESIGNAL_EMAIL_FROM_NAME?: string;
};

export type PushPayload = {
  externalUserIds: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
};

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
};

const DEFAULT_EMAIL_FROM = 'help@digital-guard.com';
const DEFAULT_EMAIL_FROM_NAME = 'DijitalKoruma';

export async function sendOneSignalPush(
  env: OneSignalEnv,
  payload: PushPayload,
): Promise<{ ok: boolean; skipped?: boolean; status?: number }> {
  const appId = env.ONESIGNAL_APP_ID?.trim();
  const apiKey = env.ONESIGNAL_REST_API_KEY?.trim();
  if (!appId || !apiKey || payload.externalUserIds.length === 0) {
    return { ok: false, skipped: true };
  }

  const response = await fetch('https://api.onesignal.com/notifications', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify({
      app_id: appId,
      include_aliases: { external_id: payload.externalUserIds },
      target_channel: 'push',
      headings: { tr: payload.title, en: payload.title },
      contents: { tr: payload.body, en: payload.body },
      data: payload.data,
    }),
  });

  return { ok: response.ok, status: response.status };
}

export async function sendOneSignalEmail(
  env: OneSignalEnv,
  payload: EmailPayload,
): Promise<{ ok: boolean; skipped?: boolean; status?: number; detail?: string }> {
  const appId = env.ONESIGNAL_APP_ID?.trim();
  const apiKey = env.ONESIGNAL_REST_API_KEY?.trim();
  if (!appId || !apiKey) {
    return { ok: false, skipped: true };
  }

  const fromAddress = env.ONESIGNAL_EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  const fromName = env.ONESIGNAL_EMAIL_FROM_NAME?.trim() || DEFAULT_EMAIL_FROM_NAME;

  const response = await fetch('https://api.onesignal.com/notifications', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify({
      app_id: appId,
      target_channel: 'email',
      email_to: [payload.to],
      email_from_address: fromAddress,
      email_from_name: fromName,
      email_subject: payload.subject,
      email_body: payload.html,
      include_unsubscribed: true,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    return { ok: false, status: response.status, detail };
  }
  return { ok: true, status: response.status };
}

/** 6 haneli tek kullanımlık doğrulama kodu üretir. */
export function generateSixDigitCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100_000 + (buf[0]! % 900_000));
}

export async function hashAuthCode(code: string, codeId: string, secret: string): Promise<string> {
  const data = new TextEncoder().encode(`${codeId}:${code.trim()}:${secret}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPasswordResetEmail(code: string, username: string): { subject: string; html: string } {
  const safeName = escapeHtml(username);
  const safeCode = escapeHtml(code);
  return {
    subject: 'Dijital Gardiyan — Şifre Sıfırlama Kodun',
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#FBF6F0;color:#241F1B;border-radius:16px;">
        <h2 style="margin:0 0 12px;">Merhaba ${safeName},</h2>
        <p style="margin:0 0 16px;line-height:1.5;">Şifreni sıfırlamak için aşağıdaki 6 haneli tek kullanımlık kodu uygulamaya gir:</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;text-align:center;padding:16px;background:#FFFFFF;border:2px solid #241F1B;border-radius:12px;margin:16px 0;">
          ${safeCode}
        </div>
        <p style="margin:0;font-size:13px;color:#5B4E42;">Bu kod 15 dakika geçerlidir. İsteği sen yapmadıysan bu e-postayı yok sayabilirsin.</p>
      </div>
    `.trim(),
  };
}

export function buildEmailVerificationEmail(code: string, username: string): { subject: string; html: string } {
  const safeName = escapeHtml(username);
  const safeCode = escapeHtml(code);
  return {
    subject: 'Dijital Gardiyan — E-posta Doğrulama Kodun',
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#FBF6F0;color:#241F1B;border-radius:16px;">
        <h2 style="margin:0 0 12px;">Hoş geldin ${safeName}!</h2>
        <p style="margin:0 0 16px;line-height:1.5;">E-posta adresini doğrulamak için aşağıdaki 6 haneli kodu uygulamaya gir:</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;text-align:center;padding:16px;background:#FFFFFF;border:2px solid #241F1B;border-radius:12px;margin:16px 0;">
          ${safeCode}
        </div>
        <p style="margin:0;font-size:13px;color:#5B4E42;">Bu kod 15 dakika geçerlidir.</p>
      </div>
    `.trim(),
  };
}
