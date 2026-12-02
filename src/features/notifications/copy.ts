import type { Language } from '@/store/useSettingsStore';

/**
 * Bildirim metinleri.
 *
 * İki kişilik (persona) var: hesabı olmayan misafir ve giriş yapmış üye.
 * Metinler hem haftanın gününe göre döner (her gün aynı cümle gelmesin) hem
 * de "uzun süre girmedi" geri çağırmalarında farklılaşır.
 *
 * Amaç suçlayıcı olmayan, kısa ve merak uyandıran bir dil: kullanıcıya
 * "ekran süren kötü" demek yerine bir sonraki küçük adımı gösteriyoruz.
 */

export type NotificationPersona = 'guest' | 'member';

export type NotificationCopy = { title: string; body: string };

const MEMBER_WEEK: Record<Language, NotificationCopy[]> = {
  tr: [
    { title: 'Günaydın, gardiyan nöbette', body: 'Bugünün hedefini görmek için bir dakikan var mı?' },
    { title: 'Serin duruyor mu?', body: 'Dünkü kullanımına bak, bugünü ona göre ayarla.' },
    { title: 'Küçük bir mola iyi gelir', body: '25 dakikalık odak seansı serini büyütür.' },
    { title: 'Haftanın ortası', body: 'Hedefine ne kadar yaklaştığını birlikte görelim.' },
    { title: 'En çok zaman giden uygulama', body: 'Hangi uygulama? Aç ve gör — belki bir sınır koymak istersin.' },
    { title: 'Hafta sonu yaklaşıyor', body: 'Haftalık özetin hazır. Bir göz atar mısın?' },
    { title: 'Haftanın kapanışı', body: 'Bu hafta neyi değiştirdin? Özetin seni bekliyor.' },
  ],
  en: [
    { title: 'Good morning, guardian on duty', body: 'Got a minute to check today’s goal?' },
    { title: 'How is your streak?', body: 'Look at yesterday and plan today around it.' },
    { title: 'A short break helps', body: 'A 25-minute focus session grows your streak.' },
    { title: 'Midweek check', body: 'Let’s see how close you are to your goal.' },
    { title: 'Most used app', body: 'Which one? Open and see — maybe you want a limit.' },
    { title: 'Weekend is close', body: 'Your weekly summary is ready. Take a look?' },
    { title: 'Week wrap-up', body: 'What changed this week? Your summary is waiting.' },
  ],
};

const GUEST_WEEK: Record<Language, NotificationCopy[]> = {
  tr: [
    { title: 'İlerlemen bu cihazda', body: 'Hesap oluşturursan serin ve hedeflerin güvenceye alınır.' },
    { title: 'Bir dakikalık kurulum', body: 'Giriş yap, geçmişin buluta taşınsın.' },
    { title: 'Misafir moddasın', body: 'Uygulama silinirse kayıtlar da gider. Hazır olduğunda hesap aç.' },
    { title: 'Hedefin seni bekliyor', body: 'Hesabına bağlan, hedefini her cihazda gör.' },
    { title: 'Arkadaşlarınla yarış', body: 'Meydan okumalar hesap gerektiriyor. Katılmak ister misin?' },
    { title: 'Haftalık özetin', body: 'Hesap açtığında özetler otomatik birikir.' },
    { title: 'Küçük bir adım', body: 'Giriş yap, 30 saniyede hazır olur.' },
  ],
  en: [
    { title: 'Your progress lives here', body: 'Create an account and your streak is safe.' },
    { title: 'One-minute setup', body: 'Sign in and carry your history to the cloud.' },
    { title: 'You are a guest', body: 'Uninstalling removes your records. Create an account when ready.' },
    { title: 'Your goal is waiting', body: 'Connect an account and see your goal on every device.' },
    { title: 'Compete with friends', body: 'Challenges need an account. Want to join?' },
    { title: 'Your weekly summary', body: 'Sign in and summaries build up automatically.' },
    { title: 'A small step', body: 'Sign in — takes about 30 seconds.' },
  ],
};

const MEMBER_REVIVE: Record<Language, NotificationCopy[]> = {
  tr: [
    { title: 'Bir gün ara verdin', body: 'Serin hâlâ duruyor. Bugün tek bir kontrol yeterli.' },
    { title: 'Seni özledik', body: 'İki gündür yoktun; hedefin seni bekliyor.' },
    { title: 'Serin risk altında', body: 'Bugün uygulamaya bir göz atarsan seri devam eder.' },
    { title: 'Kısa bir dönüş', body: 'Bir dakikanı ayır, kaldığın yerden devam et.' },
  ],
  en: [
    { title: 'You took a day off', body: 'Your streak is still alive. One check-in is enough.' },
    { title: 'We missed you', body: 'Two days away — your goal is waiting.' },
    { title: 'Your streak is at risk', body: 'A quick look today keeps it going.' },
    { title: 'A short return', body: 'Give it a minute and pick up where you left off.' },
  ],
};

const GUEST_REVIVE: Record<Language, NotificationCopy[]> = {
  tr: [
    { title: 'Gardiyan seni bekliyor', body: 'Misafir ilerlemen bu cihazda duruyor; bir göz at.' },
    { title: 'Hâlâ burada mısın?', body: 'İki gündür yoksun. Kayıtların silinmeden devam et.' },
    { title: 'Hesap açmanın tam zamanı', body: 'İlerlemeni kalıcı yapmak için tek adım kaldı.' },
    { title: 'Kaldığın yerden', body: 'Aç, kaldığın yerden devam et — verilerin yerinde.' },
  ],
  en: [
    { title: 'Your guardian is waiting', body: 'Guest progress stays on this device — take a look.' },
    { title: 'Still there?', body: 'Two days away. Continue before anything is lost.' },
    { title: 'Good time to sign up', body: 'One step to make your progress permanent.' },
    { title: 'Pick up where you left off', body: 'Open and continue — your data is still here.' },
  ],
};

/** Uygulama içi "bildirimleri aç" penceresi: her seferinde farklı cümle. */
const NUDGE: Record<NotificationPersona, Record<Language, NotificationCopy[]>> = {
  member: {
    tr: [
      { title: 'Hatırlatmalar kapalı', body: 'Serin ve hedefin sessizce takip edilsin ister misin? Bildirimleri aç.' },
      { title: 'Bir hatırlatma yeter', body: 'Günde tek bir nazik bildirim, hedefini unutmamanı sağlar.' },
      { title: 'Farkında olmadan kaçıyor', body: 'Bildirimler kapalı olduğu için günlük özetini gönderemiyoruz.' },
      { title: 'Sessiz modda mı kaldı?', body: 'Bildirimleri açarsan hedefin ve serin hakkında haber verebiliriz.' },
    ],
    en: [
      { title: 'Reminders are off', body: 'Want your streak and goal quietly watched? Turn notifications on.' },
      { title: 'One reminder is enough', body: 'A single gentle nudge a day keeps your goal in sight.' },
      { title: 'Slipping unnoticed', body: 'With notifications off we cannot send your daily summary.' },
      { title: 'Stuck on silent?', body: 'Turn notifications on and we can tell you about your goal and streak.' },
    ],
  },
  guest: {
    tr: [
      { title: 'İlerlemen sessizce bekliyor', body: 'Bildirimleri açarsan seni nazikçe geri çağırabiliriz.' },
      { title: 'Bağlantıda kal', body: 'Misafir modda da hatırlatma alabilirsin. İstersen aç.' },
      { title: 'Bir hatırlatma ister misin?', body: 'Günde tek bildirim; serini unutmaman için.' },
      { title: 'Hazır olduğunda', body: 'Bildirimleri aç, hedefini birlikte takip edelim.' },
    ],
    en: [
      { title: 'Your progress waits quietly', body: 'Turn notifications on and we can gently nudge you back.' },
      { title: 'Stay in the loop', body: 'Even as a guest you can get reminders. Turn them on if you like.' },
      { title: 'Want a reminder?', body: 'One notification a day so your streak stays in mind.' },
      { title: 'When you are ready', body: 'Turn notifications on and let’s track your goal together.' },
    ],
  },
};

export function weeklyCopy(persona: NotificationPersona, language: Language): NotificationCopy[] {
  return (persona === 'member' ? MEMBER_WEEK : GUEST_WEEK)[language];
}

export function reviveCopy(persona: NotificationPersona, language: Language): NotificationCopy[] {
  return (persona === 'member' ? MEMBER_REVIVE : GUEST_REVIVE)[language];
}

export function nudgeCopy(
  persona: NotificationPersona,
  language: Language,
  index: number,
): NotificationCopy {
  const list = NUDGE[persona][language];
  return list[Math.abs(index) % list.length] ?? list[0]!;
}
