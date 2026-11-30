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
  /**
   * Kalem gölgesi: kartın kendi eğri konturunu izleyen, sağa-aşağı kaymış
   * ikinci dolgu. Dikdörtgen box-shadow köşelerde taşıp kartı sıkıştırıyor
   * gibi göründüğü için gölge de çizgiyle birlikte üretiliyor.
   */
  shadow?: { dx: number; dy: number; opacity?: number; color?: string } | null;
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
  shadow = null,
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

  // Çizgi uçları ve gölge kayması kutunun dışına taşabildiği için tuvali
  // her yönden biraz büyütüyoruz; aksi halde köşelerde kesik kenar oluşuyor.
  const bleed = Math.max(6, Math.ceil(Math.max(Math.abs(shadow?.dx ?? 0), Math.abs(shadow?.dy ?? 0), lineWidth) + 3));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width + bleed * 2} height={height + bleed * 2} style={[styles.svg, { left: -bleed, top: -bleed }]}>
        <G transform={`translate(${bleed} ${bleed})`}>
        <Defs>
          <ClipPath id={clipId}>
            <Path d={main} />
          </ClipPath>
        </Defs>

        {shadow ? (
          <Path
            d={main}
            fill={shadow.color ?? color}
            opacity={shadow.opacity ?? design.shadow.opacity}
            transform={`translate(${shadow.dx} ${shadow.dy})`}
          />
        ) : null}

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
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  svg: { position: 'absolute' },
});

export const SketchFrame = memo(SketchFrameImpl);
