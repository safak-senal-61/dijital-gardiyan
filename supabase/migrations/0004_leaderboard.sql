-- ============================================================
-- Haftalık arkadaş sıralaması
-- Sıralama yalnızca "en az ekran süresi" üzerinden yapılmaz; dört ölçüt
-- birlikte puanlanır (yarışma puanıyla aynı ağırlıklar):
--   hedef tutma %40 · odak süresi %30 · görev %20 · önceki haftaya göre gelişim %10
-- Böylece az telefon kullanan ama hedefini tutmayan kullanıcı otomatik
-- birinci olmaz.
--
-- Gizlilik: kullanıcı yalnızca kendisini ve kullanım paylaşımına açık
-- arkadaşlarını görür. share_usage_with_friends kapalıysa arkadaş listede
-- yer almaz.
-- ============================================================

create or replace function public.weekly_leaderboard(p_week_start date default null)
returns table (
  rank           integer,
  user_id        uuid,
  username       citext,
  display_name   text,
  avatar_url     text,
  points         integer,
  goal_rate      integer,
  focus_minutes  integer,
  screen_minutes integer,
  is_self        boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with me as (
    select auth.uid() as uid
  ),
  bounds as (
    select
      coalesce(p_week_start, date_trunc('week', current_date)::date) as d0,
      coalesce(p_week_start, date_trunc('week', current_date)::date) + 6 as d1
  ),
  scope as (
    -- Kendisi her zaman listede
    select p.id, p.username, p.display_name, p.avatar_url, true as is_self
    from public.profiles p, me
    where p.id = me.uid

    union all

    -- Kabul edilmiş arkadaşlar; yalnızca paylaşıma açıksa
    select p.id, p.username, p.display_name, p.avatar_url, false as is_self
    from public.friendships f
    join public.profiles p
      on p.id = case when f.requester_id = (select uid from me) then f.receiver_id else f.requester_id end
    left join public.user_settings us on us.user_id = p.id
    cross join me
    where f.status = 'accepted'
      and (f.requester_id = me.uid or f.receiver_id = me.uid)
      and coalesce((us.privacy_settings ->> 'share_usage_with_friends')::boolean, false)
  ),
  usage as (
    select
      du.user_id,
      count(*) filter (where du.total_seconds > 0) as days,
      count(*) filter (where du.total_seconds > 0 and du.total_seconds <= du.goal_seconds) as goal_days,
      coalesce(sum(du.total_seconds), 0) as total_seconds,
      coalesce(avg(du.total_seconds), 0) as avg_seconds
    from public.daily_usage du, bounds b
    where du.usage_date between b.d0 and b.d1
    group by du.user_id
  ),
  previous as (
    select du.user_id, coalesce(avg(du.total_seconds), 0) as avg_seconds
    from public.daily_usage du, bounds b
    where du.usage_date between b.d0 - 7 and b.d0 - 1
    group by du.user_id
  ),
  focus as (
    select
      fs.user_id,
      coalesce(sum(fs.actual_duration_seconds), 0) as seconds
    from public.focus_sessions fs, bounds b
    where fs.status = 'completed'
      and fs.started_at::date between b.d0 and b.d1
    group by fs.user_id
  ),
  tasks as (
    select ut.user_id, count(*) as done
    from public.user_tasks ut, bounds b
    where ut.completed_at is not null
      and ut.completed_at::date between b.d0 and b.d1
    group by ut.user_id
  ),
  scored as (
    select
      s.id,
      s.username,
      s.display_name,
      s.avatar_url,
      s.is_self,
      coalesce(round(100.0 * u.goal_days / greatest(u.days, 1)), 0)::integer as goal_rate,
      coalesce(round(u.total_seconds / 60.0), 0)::integer as screen_minutes,
      coalesce(round(f.seconds / 60.0), 0)::integer as focus_minutes,
      -- 0..100 arası iyileşme yüzdesi, yalnızca geçen hafta verisi varsa
      coalesce(greatest(0, least(100, round((1 - u.avg_seconds / nullif(pv.avg_seconds, 0)) * 100))), 0)::integer as improvement
    from scope s
    left join usage u on u.user_id = s.id
    left join previous pv on pv.user_id = s.id
    left join focus f on f.user_id = s.id
    left join tasks t on t.user_id = s.id
  ),
  final as (
    select
      sc.*,
      (
        round(sc.goal_rate * 0.40)
        + least(30, round(sc.focus_minutes / 60.0 * 10))
        + least(20, coalesce(t.done, 0) * 5)
        + least(10, round(sc.improvement / 10.0))
      )::integer as points
    from scored sc
    left join tasks t on t.user_id = sc.id
  )
  select
    row_number() over (
      order by f.points desc, f.goal_rate desc, f.screen_minutes asc, f.username asc
    )::integer as rank,
    f.id,
    f.username,
    coalesce(nullif(f.display_name, ''), f.username::text),
    f.avatar_url,
    f.points,
    f.goal_rate,
    f.focus_minutes,
    f.screen_minutes,
    f.is_self
  from final f
  order by rank;
$$;

comment on function public.weekly_leaderboard(date) is
  'Haftalık arkadaş sıralaması: hedef tutma, odak, görev ve gelişim puanlanır; gizlilik ayarına uyar.';

revoke all on function public.weekly_leaderboard(date) from public;
grant execute on function public.weekly_leaderboard(date) to authenticated;

-- Kullanıcı adı araması (arkadaş ekleme ekranı için) — yalnızca kullanıcı adı
-- ve görünen ad döner, hassas veri yok.
create or replace function public.search_profiles(p_query text, p_limit integer default 10)
returns table (user_id uuid, username citext, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, coalesce(nullif(p.display_name, ''), p.username::text), p.avatar_url
  from public.profiles p
  where p.id <> auth.uid()
    and p.username::text ilike '%' || trim(p_query) || '%'
  order by p.username
  limit least(greatest(p_limit, 1), 25);
$$;

revoke all on function public.search_profiles(text, integer) from public;
grant execute on function public.search_profiles(text, integer) to authenticated;
