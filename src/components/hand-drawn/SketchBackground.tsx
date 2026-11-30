import React, { memo, useMemo, type ReactNode } from 'react';
import { Dimensions, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { speckField, wobblyLine } from '@/design-system/pencil';
import { useDesign } from '@/design-system/theme';

import { GrainOverlay } from './GrainOverlay';

export type SketchBackgroundProps = {
  children?: ReactNode;
  /** Sayfa üstünde soluk ızgara */
  grid?: boolean;
  /** Kâğıt benekleri */
  speckle?: boolean;
  style?: StyleProp<ViewStyle>;
  seed?: number;
};

const { width: SCREEN_W } = Dimensions.get('window');

/**
 * Kâğıt zemin: benek dokusu (SVG) + gren (native'de Skia) + isteğe bağlı
 * soluk ızgara. Hepsi `pointerEvents="none"` ve memoized; kaydırmada
 * yeniden hesaplanmaz.
 */
function SketchBackgroundImpl({ children, grid = false, speckle = true, style, seed = 17 }: SketchBackgroundProps) {
  const design = useDesign();
  const width = Math.ceil(SCREEN_W);
  const height = Math.ceil(Dimensions.get('window').height) + 120;

  const specks = useMemo(
    () => (speckle ? speckField(width, height, seed, 260) : ''),
    [height, seed, speckle, width],
  );

  const gridLines = useMemo(() => {
    if (!grid) return '';
    let d = '';
    for (let y = 28; y < height; y += 28) {
      d += `${wobblyLine(-10, y, width, y + 0.6, y, 0.35, 4)} `;
    }
    return d;
  }, [grid, height, width]);

  const paper = design.colors.paper;

  return (
    <View style={[styles.fill, { backgroundColor: paper }, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
        <Svg width={width} height={height} style={styles.svg}>
          {gridLines ? (
            <Path d={gridLines} stroke={design.colors.inkFaint} strokeWidth={0.8} opacity={0.5} fill="none" />
          ) : null}
          {specks ? (
            <Path
              d={specks}
              stroke={design.colors.ink}
              fill={design.colors.ink}
              strokeWidth={0.55}
              opacity={design.isDark ? 0.12 : 0.16}
            />
          ) : null}
        </Svg>
        <GrainOverlay width={width} height={height} opacity={design.isDark ? 0.06 : 0.045} seed={seed} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  clip: { overflow: 'hidden' },
  svg: { position: 'absolute', top: 0, left: 0 },
});

export const SketchBackground = memo(SketchBackgroundImpl);
