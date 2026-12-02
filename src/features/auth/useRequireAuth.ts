import { router } from 'expo-router';
import { useCallback } from 'react';

import { useSession } from '@/features/cloud/useSession';

/**
 * Hesap gerektiren eylemleri korur. Misafir kullanıcı "Arkadaş ara", "Yarışmaya
 * katıl", "Verilerimi indir" gibi bir düğmeye bastığında sessizce hata almak
 * yerine giriş ekranına yönlendirilir.
 */
export function useRequireAuth() {
  const session = useSession();
  const signedIn = session.status === 'signed_in';

  const requireAuth = useCallback(
    (action: () => void) => {
      if (signedIn) {
        action();
        return true;
      }
      router.push('/(auth)/sign-in');
      return false;
    },
    [signedIn],
  );

  return { signedIn, session, requireAuth };
}

/** Doğrudan giriş ekranına gider (giriş yapmışsa hiçbir şey yapmaz). */
export function goToSignIn() {
  router.push('/(auth)/sign-in');
}
