import React, { memo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useDesign } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

import { SketchFrame } from './SketchFrame';
import { SketchIcon } from './SketchIcon';

export type SketchInputProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  error?: string | null;
  hint?: string;
  secure?: boolean;
  seed?: number;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
};

/**
 * Kâğıda çizilmiş giriş alanı. Odaklandığında kenarlık koyulaşır ve altına
 * hafif bir kalem taraması gelir — imlecin nerede olduğunu renk değişimiyle
 * değil, "kalemin baskısı" ile anlatır.
 */
function SketchInputImpl({
  label,
  error,
  hint,
  secure = false,
  seed = 21,
  style,
  containerStyle,
  onFocus,
  onBlur,
  ...rest
}: SketchInputProps) {
  const design = useDesign();
  const { size, onLayout } = useMeasured();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  const inkColor = error ? design.colors.danger : focused ? design.colors.accent : design.colors.inkSoft;

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text style={[design.type.subheading, styles.label, { color: design.colors.ink }]}>{label}</Text>
      ) : null}

      <Pressable onPress={() => inputRef.current?.focus()} accessible={false}>
        <View onLayout={onLayout} style={[styles.box, style]}>
          <SketchFrame
            width={size.width}
            height={size.height}
            seed={seed}
            radius={14}
            fill={focused ? design.colors.card : design.colors.cardAlt}
            ink={inkColor}
            strokeWidth={focused ? design.stroke.bold : design.stroke.base}
            amp={design.wobble.input}
            hatch={focused}
            hatchOpacity={0.07}
            hatchSpacing={11}
          />
          <View style={styles.row}>
            <TextInput
              ref={inputRef}
              {...rest}
              secureTextEntry={secure && !revealed}
              placeholderTextColor={design.colors.inkSoft}
              selectionColor={design.colors.accent}
              onFocus={(event) => {
                setFocused(true);
                onFocus?.(event);
              }}
              onBlur={(event) => {
                setFocused(false);
                onBlur?.(event);
              }}
              style={[
                design.type.body,
                styles.input,
                { color: design.colors.ink, fontSize: 18 },
              ]}
            />
            {secure ? (
              <Pressable
                onPress={() => setRevealed((v) => !v)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={revealed ? 'Şifreyi gizle' : 'Şifreyi göster'}
                style={styles.eye}
              >
                <SketchIcon name={revealed ? 'unlock' : 'lock'} size={20} color={design.colors.inkSoft} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </Pressable>

      {error ? (
        <Text style={[design.type.caption, { color: design.colors.danger, marginTop: 5 }]}>{error}</Text>
      ) : hint ? (
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 5 }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  label: { marginLeft: 4, marginBottom: 2 },
  box: { position: 'relative', minHeight: 54, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  input: { flex: 1, paddingVertical: 12, minHeight: 50 },
  eye: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 2 },
});

export const SketchInput = memo(SketchInputImpl);
