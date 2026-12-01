import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Illustration, SketchButton, SketchCard, SketchIcon, SketchInput } from '@/components/hand-drawn';
import { LinkAction } from '@/components/layout/Bits';
import { Screen } from '@/components/layout/Screen';
import { authMode, isAuthConfigured, signInWithApi } from '@/features/cloud/authActions';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDesign } from '@/design-system/theme';

export default function SignInScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const setOnboarded = useSettingsStore((s) => s.setOnboarded);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!isAuthConfigured) {
      setError(t('auth.notConfigured'));
      return;
    }
    setBusy(true);
    try {
      if (authMode === 'api') {
        const outcome = await signInWithApi(email.trim(), password);
        if (!outcome.ok) {
          setError(outcome.message || t('auth.errorGeneric'));
          return;
        }
        setOnboarded(true);
        router.replace('/home');
        return;
      }
      if (!isSupabaseConfigured) throw new Error(t('auth.notConfigured'));
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;
      setOnboarded(true);
      router.replace('/home');
    } catch (authFailure) {
      setError(authFailure instanceof Error ? authFailure.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.head}>
          <Illustration name="auth-door" size={116} />
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 38, marginTop: 6 }]}>
            {t('auth.welcome')}
          </Text>
          <Text style={[design.type.note, { color: design.colors.inkSoft }]}>{t('auth.subtitle')}</Text>
        </View>

        <View style={{ gap: 12, marginTop: 20 }}>
          <SketchInput
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            seed={13}
          />
          <SketchInput
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            secure
            seed={27}
            onSubmitEditing={submit}
            returnKeyType="go"
          />
        </View>

        {error ? (
          <SketchCard tone="blush" padding={12} seed={43} style={{ marginTop: 12 }} rotate={-0.3}>
            <Text style={[design.type.body, { color: design.colors.danger, fontSize: 15 }]}>{error}</Text>
          </SketchCard>
        ) : null}

        <View style={{ marginTop: 18, gap: 10 }}>
          <SketchButton label={t('auth.signIn')} onPress={submit} loading={busy} size="lg" fullWidth icon="arrowRight" />
          <SketchButton label={t('auth.continueWithoutAccount')} variant="ghost" onPress={() => router.replace('/home')} />
        </View>

        <LinkAction label="Şifremi unuttum" onPress={() => router.push('/(auth)/forgot-password')} />
        <LinkAction label={t('auth.noAccount')} onPress={() => router.push('/(auth)/sign-up')} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginTop: 10 },
  mark: { width: 70, height: 70, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  link: { textAlign: 'center', marginTop: 18 },
});
