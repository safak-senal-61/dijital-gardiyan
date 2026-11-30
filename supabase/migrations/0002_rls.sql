-- ============================================================
-- Satır Düzeyi Güvenlik (RLS)
-- İlke: her kullanıcı yalnızca kendi özel verisini okur/yazar.
-- Arkadaşlar arasında paylaşım yalnızca açık izinle ve sınırlı kolonlarla.
-- ============================================================

alter table public.profiles              enable row level security;
alter table public.user_settings         enable row level security;
alter table public.daily_usage           enable row level security;
alter table public.app_usage             enable row level security;
alter table public.app_limits            enable row level security;
alter table public.focus_sessions        enable row level security;
alter table public.tasks                 enable row level security;
alter table public.user_tasks            enable row level security;
alter table public.achievements          enable row level security;
alter table public.user_achievements     enable row level security;
alter table public.xp_ledger             enable row level security;
alter table public.friendships           enable row level security;
alter table public.challenges            enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.subscriptions         enable row level security;

-- ---------- profiles ----------
create policy "profiles: kendi kaydını oku" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles: arkadaş profilini oku" on public.profiles
  for select using (
    exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = auth.uid() and f.receiver_id = profiles.id)
          or (f.receiver_id = auth.uid() and f.requester_id = profiles.id))
    )
  );

create policy "profiles: kendi kaydını güncelle" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- ---------- user_settings ----------
create policy "settings: sahibi" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- kullanım ----------
create policy "daily_usage: sahibi" on public.daily_usage
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "app_usage: sahibi" on public.app_usage
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "app_limits: sahibi" on public.app_limits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- odak ----------
create policy "focus: sahibi" on public.focus_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- görevler ----------
create policy "tasks: herkes okur" on public.tasks
  for select using (true);

create policy "user_tasks: sahibi" on public.user_tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "achievements: herkes okur" on public.achievements
  for select using (true);

create policy "user_achievements: sahibi" on public.user_achievements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- xp_ledger: yalnızca okunabilir; yazma yalnızca SECURITY DEFINER fonksiyonlarıyla.
create policy "xp: sahibi okur" on public.xp_ledger
  for select using (auth.uid() = user_id);

-- ---------- arkadaşlık ----------
create policy "friendships: taraflar görür" on public.friendships
  for select using (auth.uid() in (requester_id, receiver_id));

create policy "friendships: istek gönderen oluşturur" on public.friendships
  for insert with check (auth.uid() = requester_id and status = 'pending');

create policy "friendships: alıcı yanıtlar" on public.friendships
  for update using (auth.uid() = receiver_id)
  with check (auth.uid() = receiver_id);

create policy "friendships: taraflar siler" on public.friendships
  for delete using (auth.uid() in (requester_id, receiver_id));

-- ---------- yarışmalar ----------
create policy "challenges: katılımcı veya kurucu okur" on public.challenges
  for select using (
    creator_id = auth.uid()
    or exists (
      select 1 from public.challenge_participants p
      where p.challenge_id = challenges.id and p.user_id = auth.uid()
    )
  );

create policy "challenges: kullanıcı kendi yarışmasını oluşturur" on public.challenges
  for insert with check (creator_id = auth.uid());

create policy "challenges: kurucu günceller" on public.challenges
  for update using (creator_id = auth.uid()) with check (creator_id = auth.uid());

create policy "participants: katılımcılar okur" on public.challenge_participants
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.challenge_participants me
      where me.challenge_id = challenge_participants.challenge_id and me.user_id = auth.uid()
    )
  );

create policy "participants: kendini ekler" on public.challenge_participants
  for insert with check (user_id = auth.uid());

-- Puanlar istemciden yazılamaz; yalnızca recalculate_challenge_points fonksiyonu.

-- ---------- abonelik ----------
create policy "subscriptions: sahibi okur" on public.subscriptions
  for select using (auth.uid() = user_id);
-- Yazma yalnızca Edge Function (service role) tarafından yapılır.
