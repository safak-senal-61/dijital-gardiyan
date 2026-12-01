import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { SketchButton, SketchCard, SketchIcon, SketchInput } from '@/components/hand-drawn';
import { LinkAction } from '@/components/layout/Bits';
import { Screen } from '@/components/layout/Screen';
import { authMode, isAuthConfigured, signUpWithApi } from '@/features/cloud/authActions';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { useDesign } from '@/design-system/theme';

const schema = z.object({
  username: z.string().trim().min(3, 'Kullanıcı adı en az 3 karakter olmalı.').max(24),
  email: z.string().trim().email('Geçerli bir e-posta gir.'),
  password: z.string().min(8, 'Şifre en az 8 karakter olmalı.'),
});

export default function SignUpScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const submit = async () => {
    const parsed = schema.safeParse({ username, email, password });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        const key = String(issue.path[0] ?? 'form');
        if (!next[key]) next[key] = issue.message;
      });
      setErrors(next);
      return;
    }
    setErrors({});
    setServerError(null);

    if (!isAuthConfigured) {
      setServerError(t('auth.notConfigured'));
      return;
    }

    setBusy(true);
    try {
      if (authMode === 'api') {
        const outcome = await signUpWithApi(parsed.data.email, parsed.data.username, parsed.data.password);
        if (!outcome.ok) {
          setServerError(outcome.message || t('auth.errorGeneric'));
          return;
        }
        router.replace('/(auth)/verify-email');
        return;
      }
      if (!isSupabaseConfigured) throw new Error(t('auth.notConfigured'));
      const { error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { data: { username: parsed.data.username } },
      });
      if (error) throw error;
      router.replace('/permissions');
    } catch (error) {
      setServerError(error instanceof Error ? error.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.head}>
          <View style={[styles.mark, { backgroundColor: design.colors.lavender }]}>
            <SketchIcon name="shield" size={34} color={design.colors.ink} strokeWidth={1.4} />
          </View>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 38, marginTop: 6 }]}>
            {t('auth.signUp')}
          </Text>
          <Text style={[design.type.note, { color: design.colors.inkSoft }]}>{t('common.slogan')}</Text>
        </View>

        <View style={{ gap: 12, marginTop: 18 }}>
          <SketchInput
            label={t('auth.username')}
            value={username}
            onChangeText={setUsername}
            error={errors.username}
            autoCapitalize="none"
            autoComplete="username"
            seed={11}
          />
          <SketchInput
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            error={errors.email}
            seed={23}
          />
          <SketchInput
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            secure
            hint={t('auth.passwordHint')}
            error={errors.password}
            seed={37}
          />
        </View>

        {serverError ? (
          <SketchCard tone="blush" padding={12} seed={41} style={{ marginTop: 12 }} rotate={0.3}>
            <Text style={[design.type.body, { color: design.colors.danger, fontSize: 15 }]}>{serverError}</Text>
          </SketchCard>
        ) : null}

        <View style={{ marginTop: 18, gap: 10 }}>
          <SketchButton label={t('auth.signUp')} onPress={submit} loading={busy} size="lg" fullWidth icon="check" />
          <SketchButton
            label={t('auth.continueWithoutAccount')}
            variant="ghost"
            onPress={() => router.replace('/permissions')}
          />
        </View>

        <LinkAction label={t('auth.haveAccount')} onPress={() => router.push('/(auth)/sign-in')} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginTop: 8 },
  mark: { width: 70, height: 70, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  link: { textAlign: 'center', marginTop: 18 },
});
