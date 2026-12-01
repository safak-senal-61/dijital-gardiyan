import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDesign } from '@/design-system/theme';

import { SketchCard } from './SketchCard';

type Props = {
  value: string;
  onSelect: (isoDate: string) => void;
};

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

function parseIsoOrToday(iso: string): Date {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** El çizimi tasarımla uyumlu kompakt takvim seçici. */
export function SketchDatePicker({ value, onSelect }: Props) {
  const design = useDesign();
  const initial = parseIsoOrToday(value);
  const [cursor, setCursor] = useState({ year: initial.getFullYear(), month: initial.getMonth() });

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const offset = (first.getDay() + 6) % 7; // Pzt = 0
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const list: (number | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= daysInMonth; d += 1) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [cursor]);

  const moveMonth = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <SketchCard tone="plain" padding={10} radius={14} seed={97} shadow={false}>
      <View style={styles.header}>
        <Pressable onPress={() => moveMonth(-1)} style={styles.navBtn} accessibilityLabel="Önceki ay">
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>‹</Text>
        </Pressable>
        <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 16 }]}>
          {MONTHS[cursor.month]} {cursor.year}
        </Text>
        <Pressable onPress={() => moveMonth(1)} style={styles.navBtn} accessibilityLabel="Sonraki ay">
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>›</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={[design.type.caption, styles.cellLabel, { color: design.colors.inkSoft }]}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, idx) => {
          if (!day) return <View key={`e-${idx}`} style={styles.cell} />;
          const iso = toIso(cursor.year, cursor.month, day);
          const selected = iso === value;
          return (
            <Pressable
              key={iso}
              onPress={() => onSelect(iso)}
              style={[
                styles.cell,
                selected ? { backgroundColor: design.colors.accent, borderRadius: 10 } : null,
              ]}
            >
              <Text
                style={[
                  design.type.body,
                  {
                    fontSize: 13.5,
                    color: selected ? design.colors.card : design.colors.ink,
                    fontWeight: selected ? '700' : '400',
                  },
                ]}
              >
                {day}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  navBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', marginBottom: 4 },
  cellLabel: { flex: 1, textAlign: 'center', fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.285%', height: 32, alignItems: 'center', justifyContent: 'center' },
});
