import { useEffect, useState } from 'react';

import { api, type ApiWeeklySummary } from '@/lib/api';
import { useSession } from '@/features/cloud/useSession';

/**
 * Sunucunun haftalık özeti (cron pazartesi yazar, hafta sürerken canlı hesap
 * döner). Oturum yoksa veya istek başarısızsa `null`: ekranda sahte bir kart
 * gösterilmez.
 */
export type ServerWeekly = { summary: ApiWeeklySummary; complete: boolean; sealedByCron: boolean };

export function useServerWeeklySummary(): ServerWeekly | null {
  const session = useSession();
  const [data, setData] = useState<ServerWeekly | null>(null);
  const token = session.status === 'signed_in' ? session.accessToken : null;

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }
    let active = true;
    void api
      .weeklySummary(token)
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setData(null);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return data;
}
