/**
 * Çeviri anahtarı denetimi. Yeni bir dil eklerken eksik anahtar sessizce
 * kaybolmasın diye karşılaştırma saf fonksiyonlarla yapılır.
 */

export type LocaleTree = { [key: string]: string | LocaleTree };

/** İç içe nesneyi "a.b.c" biçiminde düz anahtar listesine çevirir. */
export function flattenKeys(tree: LocaleTree, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') keys.push(path);
    else keys.push(...flattenKeys(value, path));
  }
  return keys.sort();
}

/** `target` içinde olmayan anahtarlar. */
export function missingKeys(base: LocaleTree, target: LocaleTree): string[] {
  const have = new Set(flattenKeys(target));
  return flattenKeys(base).filter((key) => !have.has(key));
}

/** Bir dil dosyasının çeviri olarak kullanılabilir olması için asgari kapsam. */
export function coverage(base: LocaleTree, target: LocaleTree): number {
  const all = flattenKeys(base);
  if (all.length === 0) return 1;
  const have = new Set(flattenKeys(target));
  return Math.round((all.filter((key) => have.has(key)).length / all.length) * 100) / 100;
}
