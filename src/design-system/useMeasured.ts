import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

export type Size = { width: number; height: number };

/**
 * Kenarlık SVG'si gerçek ölçüye ihtiyaç duyar. Ölçüm gelene kadar (ilk kare)
 * çerçeve çizilmez; böylece yanlış boyutta bir kenarlık görünüp zıplamaz.
 */
export function useMeasured(initial: Size = { width: 0, height: 0 }) {
  const [size, setSize] = useState<Size>(initial);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) =>
      Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
        ? prev
        : { width, height },
    );
  }, []);

  return { size, onLayout, ready: size.width > 0 && size.height > 0 };
}
