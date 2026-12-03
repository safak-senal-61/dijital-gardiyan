import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';

import { hatch, sketchCircle, smoothPath, wobblyLine, wobblyRect } from '@/design-system/pencil';
import { useMotionLevel } from '@/design-system/useMotion';
import { useDesign } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

export type ChartDatum = { label: string; value: number; tone?: 'lavender' | 'mint' | 'butter' | 'blush' | 'sky' | 'peach' };

export type SketchChartProps =
  | {
      variant: 'bars';
      data: ChartDatum[];
      height?: number;
      /** Vurgulanacak çubuk (bugün) */
      highlightIndex?: number;
      valueSuffix?: string;
      formatValue?: (value: number) => string;
    }
  | {
      variant: 'line';
      data: ChartDatum[];
      height?: number;
      formatValue?: (value: number) => string;
    }
  | {
      variant: 'donut';
      data: ChartDatum[];
      size?: number;
      centerLabel?: string;
      centerValue?: string;
    };

function niceMax(values: number[]): number {
  const max = Math.max(...values, 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const normalized = max / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

/**
 * El çizimi grafikler: çubuklar taranmış, çizgi hafif titrek, halka
 * kapatılmamış. Eksenler de kalemle çizilir — mükemmel dikdörtgen yok.
 */
function SketchChartImpl(props: SketchChartProps) {
  const design = useDesign();
  const { size, onLayout } = useMeasured();
  const width = size.width;

  if (props.variant === 'donut') return <Donut {...props} width={width} onLayout={onLayout} />;
  if (props.variant === 'line') return <Line {...props} width={width} onLayout={onLayout} />;
  return <Bars {...props} width={width} onLayout={onLayout} />;
}

type Measured = { width: number; onLayout: (e: import('react-native').LayoutChangeEvent) => void };

function Bars({
  data,
  height = 150,
  highlightIndex,
  formatValue,
  width,
  onLayout,
}: Extract<SketchChartProps, { variant: 'bars' }> & Measured) {
  const design = useDesign();
  const padLeft = 4;
  const chartHeight = height;
  const max = useMemo(() => niceMax(data.map((d) => d.value)), [data]);
  const slot = width > 0 ? (width - padLeft) / Math.max(data.length, 1) : 0;
  const barWidth = Math.max(10, Math.min(34, slot * 0.58));
  const baseline = chartHeight - 20;

  return (
    <View onLayout={onLayout}>
      {width > 0 ? (
        <Svg width={width} height={height + 18}>
          <Path
            d={wobblyLine(padLeft, baseline, width - 2, baseline + 0.8, 31, 0.7, 6)}
            stroke={design.colors.inkSoft}
            strokeWidth={1.1}
            fill="none"
            strokeLinecap="round"
          />
          {data.map((datum, index) => {
            const ratio = max > 0 ? Math.min(1, datum.value / max) : 0;
            const barHeight = Math.max(3, ratio * (baseline - 12));
            const x = padLeft + slot * index + (slot - barWidth) / 2;
            const y = baseline - barHeight;
            const tone = datum.tone ?? (index === highlightIndex ? 'lavender' : 'mint');
            const frame = wobblyRect({
              w: barWidth,
              h: barHeight,
              r: 3,
              seed: 40 + index * 7,
              amp: 1,
              density: 3,
            });
            const hatchPath = hatch(barWidth, barHeight, 60 + index, 5, -44, 0.6).path;
            const clipId = `bar-${index}`;
            return (
              <G key={datum.label}>
                <Defs>
                  <ClipPath id={clipId}>
                    <Path d={frame} />
                  </ClipPath>
                </Defs>
                <G transform={`translate(${x} ${y})`}>
                  <Path d={frame} fill={design.colors[tone]} opacity={index === highlightIndex ? 1 : 0.8} />
                  <G clipPath={`url(#${clipId})`}>
                    <Path d={hatchPath} stroke={design.colors.ink} strokeWidth={0.8} opacity={0.16} fill="none" />
                  </G>
                  <Path
                    d={frame}
                    stroke={design.colors.ink}
                    strokeWidth={index === highlightIndex ? 1.7 : 1.3}
                    fill="none"
                    strokeLinecap="round"
                  />
                </G>
              </G>
            );
          })}
        </Svg>
      ) : null}

      <View style={styles.labels}>
        {data.map((datum, index) => (
          <Text
            key={datum.label}
            numberOfLines={1}
            style={[
              design.type.caption,
              styles.label,
              {
                color: index === highlightIndex ? design.colors.ink : design.colors.inkSoft,
                fontSize: 11.5,
                lineHeight: 16,
              },
            ]}
          >
            {datum.label}
          </Text>
        ))}
      </View>

      {formatValue && data.length > 0 ? (
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 4 }]}>
          En yüksek: {formatValue(Math.max(...data.map((d) => d.value)))}
        </Text>
      ) : null}
    </View>
  );
}

function Line({
  data,
  height = 150,
  formatValue,
  width,
  onLayout,
}: Extract<SketchChartProps, { variant: 'line' }> & Measured) {
  const design = useDesign();
  const level = useMotionLevel();
  const max = useMemo(() => niceMax(data.map((d) => d.value)), [data]);
  const points = useMemo(() => {
    if (width <= 0 || data.length === 0) return [];
    const step = width / Math.max(1, data.length - 1);
    return data.map((datum, index) => ({
      x: 6 + step * index * 0.96,
      y: height - 24 - (max > 0 ? (datum.value / max) * (height - 42) : 0),
    }));
  }, [data, height, max, width]);

  const path = useMemo(() => smoothPath(points), [points]);

  return (
    <View onLayout={onLayout}>
      {width > 0 && points.length > 1 ? (
        <Animated.View entering={level === 'off' ? undefined : FadeIn.duration(320)}>
          <Svg width={width} height={height}>
            <Path
              d={wobblyLine(4, height - 22, width - 4, height - 22, 12, 0.8, 6)}
              stroke={design.colors.inkSoft}
              strokeWidth={1.1}
              fill="none"
              strokeLinecap="round"
            />
            <Path d={path} stroke={design.colors.accent} strokeWidth={2.2} fill="none" strokeLinecap="round" />
            {points.map((point, index) => (
              <Circle
                key={`p-${index}`}
                cx={point.x}
                cy={point.y}
                r={3.4}
                fill={design.colors.card}
                stroke={design.colors.accent}
                strokeWidth={1.8}
              />
            ))}
          </Svg>
        </Animated.View>
      ) : null}
      <View style={styles.labels}>
        {data.map((datum) => (
          <Text key={datum.label} numberOfLines={1} style={[design.type.caption, styles.label, { color: design.colors.inkSoft, fontSize: 11.5 }]}>
            {datum.label}
          </Text>
        ))}
      </View>
      {formatValue && data.length > 0 ? (
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 4 }]}>
          Toplam: {formatValue(data.reduce((sum, d) => sum + d.value, 0))}
        </Text>
      ) : null}
    </View>
  );
}

function Donut({
  data,
  size: diameter = 168,
  centerLabel,
  centerValue,
  width,
  onLayout,
}: Extract<SketchChartProps, { variant: 'donut' }> & Measured) {
  const design = useDesign();
  const level = useMotionLevel();
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const radius = diameter / 2 - 12;
  const center = diameter / 2;
  const thickness = 15;

  const arcs = useMemo(() => {
    let angle = -Math.PI / 2;
    return data.map((datum, index) => {
      const ratio = total > 0 ? datum.value / total : 0;
      const sweep = ratio * Math.PI * 2;
      const start = angle;
      const end = angle + sweep;
      angle = end;
      const x1 = center + Math.cos(start) * radius;
      const y1 = center + Math.sin(start) * radius;
      const x2 = center + Math.cos(end - 0.03) * radius;
      const y2 = center + Math.sin(end - 0.03) * radius;
      const large = sweep > Math.PI ? 1 : 0;
      const tone = datum.tone ?? 'mint';
      return {
        key: `${datum.label}-${index}`,
        d: `M${x1} ${y1} A${radius} ${radius} 0 ${large} 1 ${x2} ${y2}`,
        color: design.colors[tone],
      };
    });
  }, [center, data, design.colors, radius, total]);

  const ring = sketchCircle(center, center, radius, 29, 1.6, 0.98);

  return (
    <View onLayout={onLayout} style={[styles.donutRow, width > 0 ? undefined : styles.donutHidden]}>
      <View style={{ width: diameter, height: diameter }}>
        <Svg width={diameter} height={diameter}>
          <Path d={ring} stroke={design.colors.inkFaint} strokeWidth={1} fill="none" />
          {arcs.map((arc) => (
            <Path
              key={arc.key}
              d={arc.d}
              stroke={arc.color}
              strokeWidth={thickness}
              fill="none"
              strokeLinecap="butt"
            />
          ))}
          {arcs.map((arc) => (
            <Path
              key={`${arc.key}-edge`}
              d={arc.d}
              stroke={design.colors.ink}
              strokeWidth={thickness + 2}
              fill="none"
              opacity={0.12}
              strokeLinecap="butt"
            />
          ))}
        </Svg>
        <View style={styles.donutCenter}>
          <Text
            style={[design.type.heading, { color: design.colors.ink, fontSize: 16, textAlign: 'center' }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
          >
            {centerValue ?? ''}
          </Text>
          <Text style={[design.type.caption, { color: design.colors.inkSoft, fontSize: 12 }]} numberOfLines={1}>
            {centerLabel ?? ''}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {data.map((datum, index) => (
          <Animated.View
            key={datum.label}
            entering={level === 'off' ? undefined : FadeInDown.delay(index * 60).duration(260)}
            style={styles.legendRow}
          >
            <View style={[styles.legendDot, { backgroundColor: design.colors[datum.tone ?? 'mint'] }]} />
            <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15, flex: 1 }]} numberOfLines={1}>
              {datum.label}
            </Text>
            <Text style={[design.type.number, { color: design.colors.inkSoft, fontSize: 15 }]}>
              {total > 0 ? `${Math.round((datum.value / total) * 100)}%` : '—'}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  label: { flex: 1, textAlign: 'center' },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  donutHidden: { opacity: 0 },
  donutCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { flex: 1, gap: 7 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
});

export const SketchChart = memo(SketchChartImpl);
