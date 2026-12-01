/**
 * OneSignal REST API v2 üzerinden anlık bildirim gönderme yardımcısı.
 * Anahtarlar yalnızca Worker gizli değişkenlerinden (env) okunur; koda gömülmez.
 */
export type OneSignalEnv = {
  ONESIGNAL_APP_ID?: string;
  ONESIGNAL_REST_API_KEY?: string;
};

export type PushPayload = {
  externalUserIds: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
};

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
