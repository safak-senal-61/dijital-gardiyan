import { useEffect, useState } from 'react';

import { api, type ApiTasks } from '@/lib/api';
import { useSession } from '@/features/cloud/useSession';

/**
 * Sunucunun bu hafta için doğruladığı görevler. Oturum yoksa veya istek
 * başarısızsa `null`: ekranda uydurma görev/progress gösterilmez.
 */
export function useTasks(): ApiTasks | null {
  const session = useSession();
  const [data, setData] = useState<ApiTasks | null>(null);
  const token = session.status === 'signed_in' ? session.accessToken : null;

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }
    let active = true;
    void api
      .tasks(token)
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
