import { router, useSegments } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchButton, SketchModal } from '@/components/hand-drawn';
import { useDesign } from '@/design-system/theme';
import { useSession } from '@/features/cloud/useSession';
import { useSettingsStore } from '@/store/useSettingsStore';
import { PROMPT_COOLDOWN_MS, useGuestStore } from '@/store/useGuestStore';

const PROMPT_DELAY_MS = 9_000;

/**
 * Giriş yapmamış kullanıcıya ara sıra (en fazla 3 günde bir) çıkan nazik
 * hatırlatma. Uygulama açıldıktan 9 saniye sonra, kullanıcı bir ekranı
 * incelerken gösterilir; giriş ekranındayken asla açılmaz.
 */
export function GuestPrompt() {
  const design = useDesign();
  const { t } = useTranslation();
  const session = useSession();
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const segments = useSegments();
  const { promptLastShownAt, promptMuted, markPromptShown, mutePrompt } = useGuestStore();
  const [open, setOpen] = useState(false);
  const shownRef = useRef(false);

  const inAuthFlow = String(segments[0] ?? '').includes('auth');

  useEffect(() => {
    if (shownRef.current) return;
    if (session.status !== 'signed_out' || !hasOnboarded || promptMuted || inAuthFlow) return;
    if (Date.now() - promptLastShownAt < PROMPT_COOLDOWN_MS) return;
    const id = setTimeout(() => {
      shownRef.current = true;
      markPromptShown();
      setOpen(true);
    }, PROMPT_DELAY_MS);
    return () => clearTimeout(id);
  }, [session.status, hasOnboarded, promptMuted, inAuthFlow, promptLastShownAt, markPromptShown]);

  const close = () => setOpen(false);

  return (
    <SketchModal visible={open} onClose={close} title={t('guest.promptTitle')} seed={701}>
      <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>{t('guest.promptBody')}</Text>
      <View style={{ marginTop: 12 }}>
        <SketchBadgeRow />
      </View>
      <View style={{ gap: 8, marginTop: 14 }}>
        <SketchButton
          label={t('guest.cta')}
          icon="user"
          fullWidth
          onPress={() => {
            close();
            router.push('/(auth)/sign-in');
          }}
        />
        <SketchButton
          label={t('guest.snooze')}
          variant="ghost"
          fullWidth
          onPress={() => {
            mutePrompt();
            close();
          }}
        />
      </View>
    </SketchModal>
  );
}

function SketchBadgeRow() {
  const design = useDesign();
  const { t } = useTranslation();
  const items = ['guest.perk1', 'guest.perk2', 'guest.perk3'];
  return (
    <View style={{ gap: 6 }}>
      {items.map((key) => (
        <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[design.type.caption, { color: design.colors.success }]}>✓</Text>
          <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t(key)}</Text>
        </View>
      ))}
    </View>
  );
}
