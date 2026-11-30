import React, { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import { hatch, wobblyRect } from '@/design-system/pencil';
import { springs } from '@/design-system/motion';
import { pastelColor, useDesign, type PastelTone } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

export type SketchProgressBarProps = {
  /** 0–1 arası; dışında verilirse kırpılır */
  value: number;
  tone?: PastelTone;
  height?: number;
  label?: string;
  valueLabel?: string;
  seed?: number;
  /** Aşım durumunda kırmızıya döner */
  overLimit?: boolean;
};

/** Kalemle taranmış ilerleme çubuğu; dolgu genişliği UI thread'de büyür. */
function SketchProgressBarImpl({
  value,
  tone = 'mint',
  height = 18,
  label,
  valueLabel,
  seed = 52,
  overLimit = false,
}: SketchProgressBarProps) {
  const design = useDesign();
  const { size, onLayout } = useMeasured();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

  const progress = useSharedValue(clamped);

  useEffect(() => {
    progress.value = withSpring(clamped, springs.float);
  }, [clamped, progress]);

  const fillStyle = useAnimatedStyle(() => ({
    width: Math.max(0, size.width * progress.value),
  }));

  const track = wobblyRect({
    w: size.width,
    h: height,
    r: height / 2,
    seed,
    amp: 0.9,
    density: Math.max(3, Math.round(size.width / 30)),
  });
  const clipId = `pb-${seed}-${Math.round(size.width)}-${height}`;
  const fill = pastelColor(design, overLimit ? 'blush' : tone);
  const shade = hatch(Math.max(1, size.width), height, seed + 4, 5, -42, 0.6).path;

  return (
    <View style={styles.wrap}>
      {label || valueLabel ? (
        <View style={styles.head}>
          {label ? <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{label}</Text> : null}
          {valueLabel ? (
            <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>{valueLabel}</Text>
          ) : null}
        </View>
      ) : null}

      <View onLayout={onLayout} style={{ height }}>
        {size.width > 0 ? (
          <>
            <Svg width={size.width} height={height} style={StyleSheet.absoluteFill}>
              <Defs>
                <ClipPath id={clipId}>
                  <Path d={track} />
                </ClipPath>
              </Defs>
              <Path d={track} fill={design.colors.cardAlt} />
              <G clipPath={`url(#${clipId})`}>
                <Path d={shade} stroke={design.colors.ink} strokeWidth={0.7} opacity={0.1} fill="none" />
              </G>
              <Path
                d={track}
                stroke={overLimit ? design.colors.danger : design.colors.ink}
                strokeWidth={design.stroke.thin}
                fill="none"
                strokeLinecap="round"
              />
            </Svg>

            <Animated.View style={[styles.fillWrap, fillStyle]}>
              <Svg width="100%" height={height}>
                <Defs>
                  <ClipPath id={`${clipId}-f`}>
                    <Path d={track} />
                  </ClipPath>
                </Defs>
                <G clipPath={`url(#${clipId}-f)`}>
                  <Path d={track} fill={fill} />
                  <Path
                    d={hatch(Math.max(1, size.width), height, seed + 7, 4.5, -40, 0.5).path}
                    stroke={design.colors.ink}
                    strokeWidth={0.8}
                    opacity={0.18}
                    fill="none"
                  />
                </G>
              </Svg>
            </Animated.View>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 5 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  fillWrap: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
});

export const SketchProgressBar = memo(SketchProgressBarImpl);
