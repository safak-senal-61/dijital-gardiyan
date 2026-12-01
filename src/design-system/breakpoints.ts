/**
 * Duyarlı yerleşim eşikleri. React Native bağımlılığı yok; testlerle doğrulanır.
 */

export type Breakpoint = {
  width: number;
  /** 600dp ve üzeri: tablet/daraltılmış pencere */
  isTablet: boolean;
  /** 900dp ve üzeri: masaüstü tarayıcı penceresi */
  isWide: boolean;
  /** İçeriğin büyüyebileceği en geniş ölçü (okunabilirlik için sınırlı). */
  contentMaxWidth: number;
  /** Uygulama ızgarasında kullanılacak sütun sayısı. */
  gridColumns: 3 | 4 | 5 | 6;
};

export function breakpointFor(width: number): Breakpoint {
  const safe = Number.isFinite(width) && width > 0 ? Math.round(width) : 390;
  const isTablet = safe >= 600;
  const isWide = safe >= 900;
  const gridColumns: Breakpoint['gridColumns'] = safe < 340 ? 3 : safe < 600 ? 4 : safe < 900 ? 5 : 6;
  return {
    width: safe,
    isTablet,
    isWide,
    contentMaxWidth: isWide ? 980 : isTablet ? 760 : safe,
    gridColumns,
  };
}
