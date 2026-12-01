import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { SketchButton, SketchCard, SketchIcon, SketchInput } from '@/components/hand-drawn';
import { LinkAction } from '@/components/layout/Bits';
import { Screen } from '@/components/layout/Screen';
import { api, isApiConfigured } from '@/lib/api';
import { useDesign } from '@/design-system/theme';

export default function ForgotPasswordScreen() {
  const design = useDesign();
  const [step, setStep] = useState<'request' | 'confirm' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const sendCode = async () => {
    setError(null);
    setInfo(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes('@')) {
      setError('Geçerli bir e-posta adresi gir.');
      return;
    }
    if (!isApiConfigured) {
      setError('API adresi yapılandırılmamış.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.forgotPassword(trimmed);
      setInfo(res.message);
      setStep('confirm');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kod gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setError(null);
    setInfo(null);
    const trimmedCode = code.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setError('E-postana gelen 6 haneli kodu gir.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Yeni şifre en az 8 karakter olmalı.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.resetPassword({
        email: email.trim().toLowerCase(),
        code: trimmedCode,
        newPassword,
      });
      setInfo(res.message);
      setStep('done');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Şifre sıfırlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.head}>
          <View style={[styles.mark, { backgroundColor: design.colors.butter }]}>
            <SketchIcon name="lock" size={32} color={design.colors.ink} strokeWidth={1.5} />
          </View>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 34, marginTop: 8 }]}>
            Şifre Sıfırlama
          </Text>
          <Text style={[design.type.note, { color: design.colors.inkSoft, textAlign: 'center' }]}>
            {step === 'request'
              ? 'Hesabına kayıtlı e-posta adresine 6 haneli bir kod göndereceğiz.'
              : step === 'confirm'
                ? 'E-postana gelen 6 haneli kodu ve yeni şifreni gir.'
                : 'Şifren başarıyla güncellendi.'}
          </Text>
        </View>

        {info ? (
          <SketchCard tone="mint" padding={12} seed={31} style={{ marginTop: 14 }}>
            <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>{info}</Text>
          </SketchCard>
        ) : null}

        {error ? (
          <SketchCard tone="blush" padding={12} seed={43} style={{ marginTop: 14 }}>
            <Text style={[design.type.body, { color: design.colors.danger, fontSize: 15 }]}>{error}</Text>
          </SketchCard>
        ) : null}

        {step === 'request' ? (
          <View style={{ gap: 14, marginTop: 20 }}>
            <SketchInput
              label="E-posta"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              seed={17}
            />
            <SketchButton label="Doğrulama Kodu Gönder" onPress={sendCode} loading={busy} size="lg" fullWidth icon="arrowRight" />
          </View>
        ) : step === 'confirm' ? (
          <View style={{ gap: 14, marginTop: 20 }}>
            <SketchInput
              label="6 Haneli Kod"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              maxLength={6}
              seed={21}
            />
            <SketchInput
              label="Yeni Şifre (en az 8 karakter)"
              value={newPassword}
              onChangeText={setNewPassword}
              secure
              seed={29}
            />
            <SketchButton label="Şifreyi Güncelle" onPress={reset} loading={busy} size="lg" fullWidth icon="lock" />
            <SketchButton label="Kodu Tekrar Gönder" variant="outline" onPress={sendCode} disabled={busy} />
          </View>
        ) : (
          <View style={{ marginTop: 22 }}>
            <SketchButton
              label="Giriş Ekranına Dön"
              onPress={() => router.replace('/(auth)/sign-in')}
              size="lg"
              fullWidth
              icon="arrowRight"
            />
          </View>
        )}

        <LinkAction label="Giriş ekranına dön" onPress={() => router.replace('/(auth)/sign-in')} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginTop: 18, gap: 4 },
  mark: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
