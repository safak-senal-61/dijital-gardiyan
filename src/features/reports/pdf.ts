import { Platform } from 'react-native';

/**
 * PDF rapor üretimi.
 *
 * HTML cihazda kurulur, `expo-print` ile PDF'e çevrilir ve paylaşım sayfası
 * açılır. Hiçbir veri sunucuya gönderilmez. Rapor yalnızca gerçek ölçümleri
 * içerir; veri yoksa bunu açıkça yazar.
 */

export { buildReportHtml, type PdfLabels } from './reportHtml';

export type PdfResult =
  | { status: 'saved'; uri: string }
  | { status: 'shared' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

/** PDF üretir ve paylaşım sayfasını açar. */
export async function exportReportPdf(html: string): Promise<PdfResult> {
  try {
    const print = await import('expo-print');
    const { uri } = await print.printToFileAsync({ html });
    if (Platform.OS === 'web') return { status: 'saved', uri };
    const { Share } = await import('react-native');
    await Share.share({ url: uri, title: 'Dijital Gardiyan' });
    return { status: 'shared' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unavailable|not available|platform/i.test(message)) return { status: 'unsupported' };
    return { status: 'error', message };
  }
}
