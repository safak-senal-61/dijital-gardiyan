import { useWindowDimensions } from 'react-native';

import { breakpointFor, type Breakpoint } from './breakpoints';

/** Ekran genişliğine göre duyarlı yerleşim değerleri. */
export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  return breakpointFor(width);
}
