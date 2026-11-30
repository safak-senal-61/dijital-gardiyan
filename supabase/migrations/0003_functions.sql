-- ============================================================
-- Sunucu tarafı doğrulama: XP, görevler, seri, yarışma puanı, premium.
-- İstemci hiçbir zaman "bana şu kadar XP ver" diyemez.
-- ============================================================

-- ---------- Premium kontrolü ----------
create or replace function public.has_entitlement(p_entitlement text default 'pro')
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = auth.uid()
      and s.entitlement = p_entitlement
      and s.status in ('active','trialing','grace')
      and (s.expires_at is null or s.expires_at > now())
  );
$$;

-- ---------- XP defteri ----------
create or replace function public.award_xp(p_user_id uuid, p_amount integer, p_reason text, p_ref uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  total integer;
begin
  if p_amount <= 0 or p_amount > 500 then
    raise exception 'Geçersiz XP miktarı';
  end if;

  -- Aynı referans için iki kez XP verilmez.
  if p_ref is not null and exists (
    select 1 from public.xp_ledger where ref_id = p_ref and reason = p_reason
  ) then
    raise exception 'Bu işlem için XP zaten verildi';
  end if;

  insert into public.xp_ledger (user_id, amount, reason, ref_id)
  values (p_user_id, p_amount, p_reason, p_ref);

  select coalesce(sum(amount), 0) into total from public.xp_ledger where user_id = p_user_id;
  return total;
end;
$$;

-- ---------- Odak oturumu tamamlama ----------
create or replace function public.complete_focus_session(p_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.focus_sessions;
  earned integer;
  xp integer;
begin
  select * into s from public.focus_sessions where id = p_session_id and user_id = auth.uid();
  if s is null then
    raise exception 'Oturum bulunamadı';
  end if;
  if s.status = 'completed' then
    return 0;
  end if;

  -- Süre sunucuda yeniden hesaplanır; istemcinin bildirdiği süreye güvenilmez.
  earned := least(
    s.duration_seconds,
    greatest(0, extract(epoch from (now() - s.started_at))::integer)
  );

  if earned < s.duration_seconds then
    update public.focus_sessions
      set status = 'abandoned', actual_duration_seconds = earned, completed_at = now()
      where id = s.id;
    return 0;
  end if;

  update public.focus_sessions
    set status = 'completed', actual_duration_seconds = earned, completed_at = now()
    where id = s.id;

  xp := greatest(1, earned / 60);
  perform public.award_xp(auth.uid(), xp, 'focus_session', s.id);

  insert into public.daily_usage (user_id, usage_date, focus_seconds)
  values (auth.uid(), (s.started_at at time zone 'UTC')::date, earned)
  on conflict (user_id, usage_date) do update
    set focus_seconds = public.daily_usage.focus_seconds + excluded.focus_seconds;

  return xp;
end;
$$;

-- ---------- Günlük hedef XP ----------
create or replace function public.claim_daily_goal(p_date date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  du public.daily_usage;
  goal integer;
  xp integer := 50;
begin
  select * into du from public.daily_usage where user_id = auth.uid() and usage_date = p_date;
  if du is null then
    raise exception 'Kullanım kaydı yok';
  end if;

  select daily_goal_seconds into goal from public.user_settings where user_id = auth.uid();
  if du.total_seconds > goal then
    raise exception 'Hedef aşıldı';
  end if;

  perform public.award_xp(auth.uid(), xp, 'daily_goal', du.id);
  return xp;
end;
$$;

-- ---------- Yarışma puanı ----------
-- Puan = hedef tutma %40 + odak süresi %30 + görev %20 + gelişim %10
create or replace function public.recalculate_challenge_points(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.challenges;
  participant record;
  goal_pts int;
  focus_pts int;
  task_pts int;
  improve_pts int;
begin
  select * into c from public.challenges where id = p_challenge_id;
  if c is null then return; end if;

  for participant in
    select * from public.challenge_participants where challenge_id = p_challenge_id
  loop
    select coalesce(round(100.0 * count(*) filter (where du.total_seconds <= du.goal_seconds) / greatest(count(*), 1)), 0)
      into goal_pts
      from public.daily_usage du
      where du.user_id = participant.user_id
        and du.usage_date between c.start_date and c.end_date;

    select coalesce(round(sum(fs.actual_duration_seconds) / 3600.0 * 10), 0)
      into focus_pts
      from public.focus_sessions fs
      where fs.user_id = participant.user_id
        and fs.status = 'completed'
        and fs.started_at::date between c.start_date and c.end_date;

    select coalesce(count(*) * 20, 0)
      into task_pts
      from public.user_tasks ut
      where ut.user_id = participant.user_id
        and ut.completed_at::date between c.start_date and c.end_date;

    -- Gelişim: yarışma haftası ortalaması, önceki haftaya göre iyileşme yüzdesi (en fazla 100 puan)
    with cur as (
      select avg(total_seconds) a from public.daily_usage
      where user_id = participant.user_id and usage_date between c.start_date and c.end_date
    ), prev as (
      select avg(total_seconds) a from public.daily_usage
      where user_id = participant.user_id
        and usage_date between c.start_date - 7 and c.start_date - 1
    )
    select coalesce(greatest(0, least(100, round((1 - cur.a / nullif(prev.a, 0)) * 100))), 0)
      into improve_pts
      from cur, prev;

    update public.challenge_participants
      set points = coalesce(goal_pts,0) + coalesce(focus_pts,0) + coalesce(task_pts,0) + coalesce(improve_pts,0)
      where id = participant.id;
  end loop;
end;
$$;

-- ---------- Görev ilerlemesi ----------
create or replace function public.refresh_user_tasks(p_period_start date default current_date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  t record;
  du public.daily_usage;
  progress int;
  xp int;
begin
  for t in select * from public.tasks where active loop
    progress := 0;

    if t.metric = 'screen_time_under' then
      select * into du from public.daily_usage where user_id = auth.uid() and usage_date = p_period_start;
      progress := case when du is not null and du.total_seconds <= t.target_value * 60 then 1 else 0 end;

    elsif t.metric = 'focus_minutes' then
      select coalesce(sum(actual_duration_seconds) / 60, 0) into progress
      from public.focus_sessions
      where user_id = auth.uid() and status = 'completed' and started_at::date = p_period_start;

    elsif t.metric = 'focus_sessions' then
      select count(*) into progress
      from public.focus_sessions
      where user_id = auth.uid() and status = 'completed' and started_at::date = p_period_start;

    elsif t.metric = 'no_phone_minutes' then
      select coalesce(max(actual_duration_seconds) / 60, 0) into progress
      from public.focus_sessions
      where user_id = auth.uid() and status = 'completed' and started_at::date = p_period_start;
    end if;

    insert into public.user_tasks (user_id, task_id, period_start, period_end, progress, completed_at, xp_awarded)
    values (
      auth.uid(), t.id, p_period_start, p_period_start,
      progress,
      case when progress >= t.target_value then now() else null end,
      case when progress >= t.target_value then t.xp_reward else 0 end
    )
    on conflict (user_id, task_id, period_start) do update
      set progress = excluded.progress,
          completed_at = coalesce(public.user_tasks.completed_at, excluded.completed_at);

    if progress >= t.target_value then
      select xp_awarded into xp from public.user_tasks
      where user_id = auth.uid() and task_id = t.id and period_start = p_period_start;
      if xp = 0 then
        perform public.award_xp(auth.uid(), t.xp_reward, 'task',
          (select id from public.user_tasks where user_id = auth.uid() and task_id = t.id and period_start = p_period_start));
        update public.user_tasks set xp_awarded = t.xp_reward
          where user_id = auth.uid() and task_id = t.id and period_start = p_period_start;
      end if;
    end if;
  end loop;
end;
$$;

-- ---------- Hesap silme ----------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Profil silindiğinde kullanım, odak, sosyal ve abonelik kayıtları cascade ile silinir.
  delete from public.profiles where id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------- Tohum veriler ----------
insert into public.tasks (code, title_tr, title_en, cadence, metric, target_value, xp_reward) values
  ('focus_25', '25 dakika odaklan', 'Focus for 25 minutes', 'daily', 'focus_minutes', 25, 25),
  ('no_social_1h', '1 saat sosyal medyasız kal', 'Stay off social for 1 hour', 'daily', 'no_phone_minutes', 60, 40),
  ('goal_today', 'Günlük ekran süresi hedefini tamamla', 'Hit your daily screen-time goal', 'daily', 'screen_time_under', 240, 50),
  ('week_5days', '5 gün hedefini tamamla', 'Complete your goal 5 days', 'weekly', 'goal_days', 5, 150),
  ('week_10focus', '10 odak oturumu yap', 'Complete 10 focus sessions', 'weekly', 'focus_sessions', 10, 150)
on conflict (code) do nothing;

insert into public.achievements (code, title_tr, title_en, description_tr, description_en, icon, threshold) values
  ('first_step', 'İlk Adım', 'First Step', 'İlk odak oturumunu tamamla', 'Complete your first focus session', 'sparkle', '{"focus_sessions":1}'),
  ('streak_3', '3 Günlük Seri', '3-Day Streak', 'Hedefini 3 gün üst üste tut', 'Hold your goal 3 days in a row', 'flame', '{"streak":3}'),
  ('streak_7', '7 Günlük Seri', '7-Day Streak', 'Hedefini 7 gün üst üste tut', 'Hold your goal 7 days in a row', 'flame', '{"streak":7}'),
  ('focus_master', 'Odak Ustası', 'Focus Master', '50 odak oturumu tamamla', 'Complete 50 focus sessions', 'target', '{"focus_sessions":50}'),
  ('social_control', 'Sosyal Medya Kontrolü', 'Social Control', 'Sosyal medyayı bir hafta %20 azalt', 'Cut social media by 20% for a week', 'shield', '{"social_reduction":20}'),
  ('digital_freedom', 'Dijital Özgürlük', 'Digital Freedom', '30 gün üst üste hedefini tut', 'Hold your goal 30 days in a row', 'sparkle', '{"streak":30}'),
  ('focus_100h', '100 Saat Odaklanma', '100 Hours of Focus', 'Toplam 100 saat odaklan', 'Focus for 100 hours total', 'clock', '{"focus_seconds":360000}')
on conflict (code) do nothing;
