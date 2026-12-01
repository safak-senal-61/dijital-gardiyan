import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { SketchButton, SketchCard, SketchIcon, SketchInput } from '@/components/hand-drawn';
import { Screen } from '@/components/layout/Screen';
import { getCachedSession } from '@/features/cloud/useSession';
import { api } from '@/lib/api';
import { useDesign } from '@/design-system/theme';

export default function VerifyEmailScreen() {
  const design = useDesign();
  const session = getCachedSession();
  const token = session.status === 'signed_in' ? session.accessToken : null;
  const email = session.status === 'signed_in' ? session.email : null;

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(
    email ? `${email} adresine 6 haneli doğrulama kodu gönderildi.` : null,
  );

  const verify = async () => {
    setError(null);
    if (!token) {
      setError('Oturum bulunamadı.');
      return;
    }
    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setError('6 haneli doğrulama kodunu gir.');
      return;
    }
    setBusy(true);
    try {
      await api.verifyEmail(token, trimmed);
      router.replace('/permissions');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kod doğrulanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setInfo(null);
    if (!token) return;
    setBusy(true);
    try {
      const res = await api.sendVerificationEmail(token);
      if (res.alreadyVerified) {
        router.replace('/permissions');
        return;
      }
      setInfo(res.message ?? 'Yeni doğrulama kodu gönderildi.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kod gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.head}>
          <View style={[styles.mark, { backgroundColor: design.colors.mint }]}>
            <SketchIcon name="shield" size={32} color={design.colors.ink} strokeWidth={1.5} />
          </View>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 34, marginTop: 8 }]}>
            E-posta Doğrulama
          </Text>
          <Text style={[design.type.note, { color: design.colors.inkSoft, textAlign: 'center' }]}>
            Hesabını güvenceye almak için e-postana gelen 6 haneli kodu gir.
          </Text>
        </View>

        {info ? (
          <SketchCard tone="mint" padding={12} seed={19} style={{ marginTop: 14 }}>
            <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>{info}</Text>
          </SketchCard>
        ) : null}

        {error ? (
          <SketchCard tone="blush" padding={12} seed={43} style={{ marginTop: 14 }}>
            <Text style={[design.type.body, { color: design.colors.danger, fontSize: 15 }]}>{error}</Text>
          </SketchCard>
        ) : null}

        <View style={{ gap: 12, marginTop: 20 }}>
          <SketchInput
            label="6 Haneli Doğrulama Kodu"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            seed={23}
          />
          <SketchButton label="Doğrula ve Devam Et" onPress={verify} loading={busy} size="lg" fullWidth icon="arrowRight" />
          <SketchButton label="Kodu Tekrar Gönder" variant="outline" onPress={resend} disabled={busy} />
          <SketchButton label="Şimdi Değil" variant="ghost" onPress={() => router.replace('/permissions')} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginTop: 18, gap: 4 },
  mark: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
