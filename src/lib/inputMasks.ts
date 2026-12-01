/**
 * Tarih ve saat girişleri için otomatik ayraç ve sınır doğrulama yardımcıları.
 * - `formatDateInput`: YYYY-MM-DD (ay 01-12, gün 01-31 sınırları; otomatik `-` ekler)
 * - `formatTimeInput`: HH:MM (saat 00-23, dakika 00-59 sınırları; otomatik `:` ekler)
 */

export function formatTimeInput(raw: string, prev = ''): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return '';

  let h1 = digits[0]!;
  if (Number(h1) > 2) h1 = '2';

  if (digits.length === 1) return h1;

  let h2 = digits[1]!;
  if (h1 === '2' && Number(h2) > 3) h2 = '3';
  const hh = `${h1}${h2}`;

  const isDeletingColon = prev.endsWith(':') && raw.length < prev.length && digits.length === 2;
  if (digits.length === 2) {
    return isDeletingColon ? hh : `${hh}:`;
  }

  let m1 = digits[2]!;
  if (Number(m1) > 5) m1 = '5';
  if (digits.length === 3) return `${hh}:${m1}`;

  const m2 = digits[3]!;
  return `${hh}:${m1}${m2}`;
}

export function formatDateInput(raw: string, prev = ''): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 3) return digits;

  const yyyy = digits.slice(0, 4);
  const isDeletingFirstDash = prev.endsWith('-') && raw.length < prev.length && digits.length === 4;
  if (digits.length === 4) {
    return isDeletingFirstDash ? yyyy : `${yyyy}-`;
  }

  let m1 = digits[4]!;
  if (Number(m1) > 1) m1 = '1';
  if (digits.length === 5) return `${yyyy}-${m1}`;

  let m2 = digits[5]!;
  if (m1 === '0' && m2 === '0') m2 = '1';
  if (m1 === '1' && Number(m2) > 2) m2 = '2';
  const mm = `${m1}${m2}`;

  const isDeletingSecondDash = prev.endsWith('-') && raw.length < prev.length && digits.length === 6;
  if (digits.length === 6) {
    return isDeletingSecondDash ? `${yyyy}-${mm}` : `${yyyy}-${mm}-`;
  }

  let d1 = digits[6]!;
  if (Number(d1) > 3) d1 = '3';
  if (digits.length === 7) return `${yyyy}-${mm}-${d1}`;

  let d2 = digits[7]!;
  if (d1 === '0' && d2 === '0') d2 = '1';
  if (d1 === '3' && Number(d2) > 1) d2 = '1';
  return `${yyyy}-${mm}-${d1}${d2}`;
}

export function shiftTimeMinutes(hhmm: string, deltaMinutes: number): string {
  const match = hhmm.match(/^(\d{2}):(\d{2})$/);
  const baseMin = match
    ? Math.min(23, Number(match[1])) * 60 + Math.min(59, Number(match[2]))
    : 22 * 60;
  const wrapped = ((baseMin + deltaMinutes) % 1440 + 1440) % 1440;
  const h = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const m = String(wrapped % 60).padStart(2, '0');
  return `${h}:${m}`;
}
