export type AppCategory =
  | 'social'
  | 'video'
  | 'messaging'
  | 'games'
  | 'productivity'
  | 'browser'
  | 'other';

export type AppUsageEntry = {
  /** Android paket adı / iOS bundle id. iOS'ta yalnızca kullanıcı seçimi sonrası dolar. */
  appIdentifier: string;
  displayName: string;
  durationSeconds: number;
  category: AppCategory;
  /** Yerel uygulama simgesi (data URI). Cihaz dışına gönderilmez. */
  iconUri?: string;
};

export type DayUsage = {
  /** YYYY-MM-DD, cihazın yerel saat diliminde. */
  date: string;
  totalSeconds: number;
  apps: AppUsageEntry[];
  /** 24 elemanlı dizi, yerel saat dilimine göre. */
  hourlySeconds: number[];
};

export type UsagePermissionStatus = 'granted' | 'denied' | 'unavailable';

export type PlatformCapability = {
  canReadAllApps: boolean;
  canBlockApps: boolean;
  requiresUserAppSelection: boolean;
  note: string;
};
