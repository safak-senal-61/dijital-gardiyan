import React, { memo } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, FractalNoise, Rect } from '@shopify/react-native-skia';

type Props = { width: number; height: number; opacity?: number; seed?: number };

/**
 * Kâğıt grenliği — Skia gürültü gölgelendiricisi.
 *
 * Neden Skia: tam ekran gren, PNG doku dosyası yerine GPU'da bir kez
 * hesaplanır; 6 MB'lık bir doku görseli taşımaya gerek kalmaz ve düşük
 * donanımlı Android cihazlarda bellek baskısı yaratmaz.
 *
 * Yalnızca native tarafta yüklenir (.native uzantısı); web derlemesinde
 * CanvasKit indirilmez, bunun yerine SVG doku katmanı kullanılır.
 */
function GrainOverlayImpl({ width, height, opacity = 0.05, seed = 3 }: Props) {
  if (width <= 0 || height <= 0) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Rect x={0} y={0} width={width} height={height} opacity={opacity}>
        <FractalNoise freqX={0.62} freqY={0.62} octaves={3} seed={seed} />
      </Rect>
    </Canvas>
  );
}

export const GrainOverlay = memo(GrainOverlayImpl);
