import { Redirect } from 'expo-router';
import React from 'react';

/**
 * Bilinmeyen yollar (örneğin önizleme sunucusunun "/index.html" adresi veya
 * eski bir derin bağlantı) uygulamanın girişine yönlendirilir. Giriş ekranı
 * onboarding durumuna göre doğru yeri seçer.
 */
export default function NotFound() {
  return <Redirect href="/" />;
}
