import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { safeStorage } from '@/store/safeStorage';

// Eski sürümler oturum jetonunu AsyncStorage'da tutuyordu. Anahtar aynı
// kaldığı için ilk açılışta bir kez okunup SecureStore'a taşınır ve düz metin
// kopya silinir.
const SESSION_KEY = 'dg.api.session';

const isWeb = Platform.OS === 'web';

/**
 * Oturum jetonu hassas veridir: Android Keystore / iOS Keychain üzerinden
 * SecureStore'da tutulur. Web'de SecureStore bulunmadığı için mevcut
 * AsyncStorage davranışı korunur (web oturumu zaten tarayıcı deposunda).
 */
export async function loadSessionRaw(): Promise<string | null> {
  if (isWeb) return safeStorage.getItem(SESSION_KEY);

  const secure = await SecureStore.getItemAsync(SESSION_KEY);
  if (secure) return secure;

  const legacy = await safeStorage.getItem(SESSION_KEY);
  if (!legacy) return null;

  try {
    await SecureStore.setItemAsync(SESSION_KEY, legacy);
    await safeStorage.removeItem(SESSION_KEY);
    return legacy;
  } catch {
    // Taşıma başarısızsa oturumu kaybetmemek için eski kayıt okunmaya devam
    // eder; bir sonraki açılışta taşıma yeniden denenir.
    return legacy;
  }
}

export async function saveSessionRaw(value: string): Promise<void> {
  if (isWeb) {
    await safeStorage.setItem(SESSION_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, value);
  await safeStorage.removeItem(SESSION_KEY);
}

export async function clearSessionRaw(): Promise<void> {
  if (!isWeb) {
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {});
  }
  await safeStorage.removeItem(SESSION_KEY);
}
