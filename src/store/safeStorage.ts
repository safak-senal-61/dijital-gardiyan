import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Depolama erişimi engellenmiş ortamlarda (üçüncü taraf çerez/storage engelli
 * iframe, Safari gizli mod, kısıtlı webview) `localStorage`'a dokunmak
 * SecurityError fırlatır ve uygulama hiç açılmaz. Bu sarmalayıcı hatayı yutar,
 * o oturum için bellek içi depoya düşer: ayarlar kalıcı olmaz ama uygulama
 * çalışmaya devam eder.
 */
const memory = new Map<string, string>();

function fail(error: unknown): null {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn('[storage] kalıcı depolama kullanılamıyor, bellek içi kullanılıyor', error);
  }
  return null;
}

export const safeStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(key);
    } catch (error) {
      fail(error);
      return memory.get(key) ?? null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      await AsyncStorage.setItem(key, value);
      memory.set(key, value);
    } catch (error) {
      fail(error);
      memory.set(key, value);
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(key);
    } catch (error) {
      fail(error);
    }
    memory.delete(key);
  },
};
