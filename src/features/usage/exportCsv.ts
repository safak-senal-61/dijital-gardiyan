import { Platform, Share } from 'react-native';

import { buildUsageCsv } from './csv';

export { buildUsageCsv };

const pad = (value: number) => String(value).padStart(2, '0');

const fileName = () => {
  const now = new Date();
  return `dijital-gardiyan-kullanim-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
};

/**
 * CSV'yi dışa aktarır.
 * - Web: dosya indirilir (Blob + geçici bağlantı).
 * - Native: paylaşım sayfası açılır; kullanıcı kaydedeceği yeri seçer.
 * Hiçbir yerde veri sunucuya gönderilmez.
 */
export async function exportUsageCsv(csv: string): Promise<'downloaded' | 'shared' | 'unsupported'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    const canBlob = typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof document !== 'undefined';
    if (!canBlob || !nav) return 'unsupported';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName();
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'downloaded';
  }

  const result = await Share.share({ message: csv, title: fileName() });
  return result.action === Share.dismissedAction ? 'unsupported' : 'shared';
}
