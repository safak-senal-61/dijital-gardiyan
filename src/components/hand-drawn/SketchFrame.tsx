import React, { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import { hatch, wobblyRect } from '@/design-system/pencil';
import { useDesign } from '@/design-system/theme';

export type SketchFrameProps = {
  width: number;
  height: number;
  seed?: number;
  radius?: number;
  /** Dolgu rengi; null ise yalnızca kenarlık */
  fill?: string | null;
  /** Kenarlık rengi; varsayılan mürekkep */
  ink?: string;
  strokeWidth?: number;
  /** Kenar sapması */
  amp?: number;
  /** Kurşun kalem taraması (dolgu üstüne) */
  hatch?: boolean;
  hatchColor?: string;
  hatchOpacity?: number;
  hatchSpacing?: number;
  /** İkinci kalem geçişi — çizginin "iki kere çizilmiş" görünmesi */
  doublePass?: boolean;
};

/**
 * El çizimi çerçeve. Kardeş bileşenlerin arkasına mutlak konumlanır;
 * dolgu + iki geçişli kenarlık + isteğe bağlı kalem taraması çizer.
 *
 * Yalnızca SVG kullanır (Skia değil): küçük yüzeylerde SVG daha hafif ve
 * Android'in düşük donanımlı cihazlarında daha öngörülebilir.
 */
function SketchFrameImpl({
  width,
  height,
  seed = 7,
  radius = 16,
  fill = null,
  ink,
  strokeWidth,
  amp = 2.2,
  hatch: withHatch = false,
  hatchColor,
  hatchOpacity = 0.16,
  hatchSpacing = 8,
  doublePass = true,
}: SketchFrameProps) {
  const design = useDesign();
  const color = ink ?? design.colors.ink;
  const lineWidth = strokeWidth ?? design.stroke.base;

  const { main, second, hatchPath, clipId } = useMemo(() => {
    const mainPath = wobblyRect({
      w: width,
      h: height,
      r: radius,
      seed,
      amp,
      density: Math.max(3, Math.round(width / 26)),
      overshoot: 3,
    });
    const secondPath = wobblyRect({
      w: width,
      h: height,
      r: radius,
      seed: seed + 101,
      amp: amp * 0.75,
      density: Math.max(3, Math.round(width / 26)),
    });
    const h = withHatch
      ? hatch(width, height, seed + 3, hatchSpacing, -40, 1.2).path
      : '';
    return {
      main: mainPath,
      second: secondPath,
      hatchPath: h,
      clipId: `clip-${seed}-${Math.round(width)}-${Math.round(height)}`,
    };
  }, [amp, height, seed, withHatch, hatchSpacing, radius, width]);

  if (width <= 0 || height <= 0) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <ClipPath id={clipId}>
            <Path d={main} />
          </ClipPath>
        </Defs>

        {fill ? <Path d={main} fill={fill} /> : null}

        {withHatch && hatchPath ? (
          <G clipPath={`url(#${clipId})`}>
            <Path
              d={hatchPath}
              stroke={hatchColor ?? color}
              strokeWidth={0.9}
              opacity={hatchOpacity}
              fill="none"
              strokeLinecap="round"
            />
          </G>
        ) : null}

        {doublePass ? (
          <Path
            d={second}
            stroke={color}
            strokeWidth={Math.max(0.6, lineWidth * 0.55)}
            opacity={0.5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        <Path
          d={main}
          stroke={color}
          strokeWidth={lineWidth}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

export const SketchFrame = memo(SketchFrameImpl);
