import { Platform } from 'react-native';

import type { PlatformCapability } from './types';

export const capability: PlatformCapability =
  Platform.OS === 'android'
    ? {
        canReadAllApps: true,
        canBlockApps: true,
        requiresUserAppSelection: false,
        note: 'Android: UsageStatsManager ile gerçek kullanım okunur, engelleme erişilebilirlik servisi ile yapılır.',
      }
    : Platform.OS === 'ios'
      ? {
          canReadAllApps: false,
          canBlockApps: true,
          requiresUserAppSelection: true,
          note: 'iOS: Apple yalnızca seçilen uygulama ve kategorilerin izlenmesine izin verir (FamilyControls).',
        }
      : {
          canReadAllApps: false,
          canBlockApps: false,
          requiresUserAppSelection: true,
          note: 'Web: native kullanım verisi yok. Bu ortam yalnızca arayüz geliştirme içindir.',
        };
