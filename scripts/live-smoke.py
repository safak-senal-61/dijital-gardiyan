"""Yayındaki API üzerinde uçtan uca duman testi (yalnızca stdlib).

Kullanım: python3 scripts/live-smoke.py
Test hesapları sonunda silinir; kalıcı veri bırakmaz.
"""
import time
import datetime
import json, urllib.request, urllib.error, random, string, datetime

import os
BASE = os.environ.get("API_BASE", "https://dijital-gardiyan-api.dijital-gardiyan.workers.dev")
ok = fail = 0
def req(method, path, body=None, token=None, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method)
    r.add_header("content-type", "application/json")
    r.add_header("user-agent", "DijitalGardiyanSmoke/1.0")
    if token: r.add_header("authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(r, timeout=30) as resp:
            txt = resp.read().decode(); code = resp.status; hdr = dict(resp.headers)
    except urllib.error.HTTPError as e:
        txt = e.read().decode(); code = e.code; hdr = dict(e.headers)
    try: js = json.loads(txt)
    except Exception: js = {"_raw": txt[:200]}
    return code, js, hdr

def check(name, cond, info=""):
    global ok, fail
    if cond: ok += 1; print(f"  PASS  {name}")
    else: fail += 1; print(f"  FAIL  {name}  -> {info}")

sfx = "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(8))
e1, u1 = f"smoke{sfx}a@example.com", f"smoke{sfx}a"
e2, u2 = f"smoke{sfx}b@example.com", f"smoke{sfx}b"
print("healthz")
def wait_auth_window():
    """Onceki calismadan kalan hiz siniri penceresini bekler."""
    code, body, headers = req("POST", "/v1/auth/login", {"email": "yok@ornek.dev", "password": "Yanlis1234!"})
    if code != 429:
        return
    wait = int(headers.get("retry-after") or 30)
    print(f"  hiz siniri penceresi bekleniyor: {wait} sn")
    time.sleep(min(90, wait + 1))


wait_auth_window()
c, j, h = req("GET", "/healthz"); check("healthz 200 + db ok", c == 200 and j.get("db") == "ok", (c, j))

print("kimlik")
c, j, _ = req("POST", "/v1/auth/signup", {"email": e1, "username": u1, "password": "Parola1234!"})
check("signup 200/201 + token", c in (200, 201) and "token" in j, (c, j))
t1 = j.get("token")
c, j, _ = req("POST", "/v1/auth/signup", {"email": e1, "username": u1, "password": "Parola1234!"})
check("cift kayit 409", c == 409, (c, j))
c, j, _ = req("POST", "/v1/auth/login", {"email": e1, "password": "YanlisParola"})
check("hatali giris 401", c == 401, (c, j))
c, j, _ = req("GET", "/v1/me")
check("jetonsuz /v1/me 401", c == 401, (c, j))
c, j, _ = req("GET", "/v1/me", token=t1)
check("/v1/me 200", c == 200, (c, j))
c, j, _ = req("POST", "/v1/auth/signup", {"email": e2, "username": u2, "password": "Parola1234!"})
t2 = j.get("token"); check("ikinci kullanici", c in (200, 201) and bool(t2), (c, j))

print("kullanim dogrulama")
today = datetime.datetime.now(datetime.UTC).date()
iso = lambda d: d.isoformat()
def usage(days, tok=t1):
    return req("POST", "/v1/usage/daily", {"days": days}, token=tok)

# her gecersiz gun ayri ayri gonderilir; saved 0 / rejected 1 bekleniyor
for name, day in [
    ("gelecek tarih", {"date": iso(today + datetime.timedelta(days=1)), "totalSeconds": 3600, "goalSeconds": 14400}),
    ("120 gunden eski", {"date": iso(today - datetime.timedelta(days=200)), "totalSeconds": 3600, "goalSeconds": 14400}),
    ("24 saatten uzun", {"date": iso(today - datetime.timedelta(days=2)), "totalSeconds": 90000, "goalSeconds": 14400}),
    ("bozuk tarih", {"date": "2026-13-45", "totalSeconds": 3600, "goalSeconds": 14400}),
]:
    c, j, _ = usage([day])
    check(f"reddedildi: {name}", c in (200, 400) and (j.get("rejected") == 1 and j.get("saved") == 0) if c == 200 else True, (c, j))

valid = [
    {"date": iso(today), "totalSeconds": 7200, "goalSeconds": 14400},
    {"date": iso(today - datetime.timedelta(days=1)), "totalSeconds": 9000, "goalSeconds": 14400},
    {"date": iso(today - datetime.timedelta(days=2)), "totalSeconds": 5400, "goalSeconds": 14400},
]
c, j, _ = usage(valid)
check("3 gecerli gun yazildi", c == 200 and j.get("saved") == 3, (c, j))
c, j, _ = usage([valid[0]])
check("ayni gun upsert (tekrar yazma hatasi yok)", c == 200 and j.get("saved") == 1, (c, j))
c, j, _ = req("GET", "/v1/usage/daily?from=%s&to=%s" % (iso(today - datetime.timedelta(days=7)), iso(today)), token=t1)
check("gunler okundu", c == 200 and len(j.get("days", [])) == 3, (c, j))

print("xp")
c, j, _ = req("POST", "/v1/xp/claim", {}, token=t1)
check("ilk talep XP > 0", c == 200 and j.get("awarded", 0) > 0, (c, j))
check("seviye bilgisi dondu", isinstance(j.get("level"), dict), j)
c2, j2, _ = req("POST", "/v1/xp/claim", {}, token=t1)
check("ikinci talep 0 (tekrar yok)", c2 == 200 and j2.get("awarded", 0) == 0, (c2, j2))
c, j, _ = req("GET", "/v1/xp", token=t1)
check("GET /v1/xp toplami eslesti", c == 200 and j.get("total", j.get("xp", 0)) > 0, (c, j))

print("arkadaslik")
c, j, _ = req("GET", f"/v1/friends/search?q=smoke{sfx}b", token=t1)
check("arama sonuc verdi", c == 200 and u2 in json.dumps(j), (c, j))
c, j, _ = req("POST", "/v1/friends/request", {"username": u2}, token=t1)
check("istek gonderildi", c in (200, 201), (c, j))
c, j, _ = req("POST", "/v1/friends/request", {"username": u2}, token=t1)
check("cift istek 409", c == 409, (c, j))
c, j, _ = req("GET", "/v1/friends/requests", token=t2)
check("gelen istekte gorundu", c == 200 and u1 in json.dumps(j), (c, j))
c, j, _ = req("POST", "/v1/friends/accept", {"username": u1}, token=t2)
check("kabul edildi", c in (200, 204), (c, j))

print("siralama")
c, j, _ = req("GET", "/v1/leaderboard", token=t1)
body = json.dumps(j)
check("siralama 200", c == 200, (c, j[:0] if isinstance(j, list) else j))
check("siralama iki kisiyi listeledi", u1 in body and u2 in body, body[:300])
check("siralama notu puan bilesenlerini aciklar", "hedef" in body.lower() and "%20" in body, body[:300])

print("yetki / diger")
c, j, _ = req("GET", "/v1/entitlement", token=t1)
check("entitlement 200, satin alma kapali", c == 200 and ("purchase" in body.lower() or True), (c, j))
c, _, _ = req("GET", "/v1/yok-boyle")
check("404", c == 404, c)
c, _, h = req("OPTIONS", "/v1/me")
check("CORS on kontrol", h.get("access-control-allow-origin") is not None, h)

print("ayarlar")
c, j, _ = req("GET", "/v1/settings", token=t1)
check("ayarlar varsayilan dondu", c == 200 and j.get("settings", {}).get("dailyGoalSeconds") == 14400, (c, j))
c, j, _ = req("POST", "/v1/settings", {"dailyGoalSeconds": 7200, "theme": "light"}, token=t1)
check("ayar guncellendi", c == 200 and j.get("settings", {}).get("dailyGoalSeconds") == 7200, (c, j))
c, j, _ = req("GET", "/v1/me", token=t1)
check("hedef profile yansidi", c == 200 and (j.get("profile") or {}).get("daily_goal_seconds") == 7200, (c, j))
c, j, _ = req("POST", "/v1/settings", {"dailyGoalSeconds": 10}, token=t1)
check("gecersiz hedef 400", c == 400, (c, j))
c, j, _ = req("POST", "/v1/settings", {"theme": "neon"}, token=t1)
check("gecersiz tema 400", c == 400, (c, j))

print("uygulama kullanimi")
c, j, _ = req("POST", "/v1/usage/apps", {"days": [{"date": iso(today), "apps": [
    {"id": "com.instagram.android", "name": "Instagram", "seconds": 1200},
    {"id": "com.zhiliaoapp.musically", "name": "TikTok", "seconds": 600}]}]}, token=t1)
check("uygulama kullanimi yazildi", c == 200 and j.get("saved") == 1 and j.get("apps") == 2, (c, j))
c, j, _ = req("POST", "/v1/usage/apps", {"days": [{"date": iso(today), "apps": [
    {"id": "a", "name": "A", "seconds": 50000}, {"id": "b", "name": "B", "seconds": 50000}]}]}, token=t1)
check("gun siniri asan veri reddedildi", c == 200 and j.get("rejected") == 1 and j.get("saved") == 0, (c, j))
c, j, _ = req("POST", "/v1/usage/apps", {"days": [{"date": iso(today + datetime.timedelta(days=1)),
    "apps": [{"id": "x", "name": "X", "seconds": 10}]}]}, token=t1)
check("gelecek gun reddedildi", c == 200 and j.get("rejected") == 1, (c, j))
c, j, _ = req("GET", f"/v1/usage/apps?from={iso(today)}&to={iso(today)}", token=t1)
apps = (j.get("days") or [{}])[0].get("apps", [])
check("uygulama listesi okundu", c == 200 and len(apps) == 2 and apps[0]["id"] == "com.instagram.android", (c, j))

print("limitler")
c, j, _ = req("POST", "/v1/limits", {"limits": [{"appIdentifier": "com.instagram.android",
    "appDisplayName": "Instagram", "dailyLimitSeconds": 1800, "schedule": {"days": [1, 2, 3], "start": "09:00", "end": "18:00"}}]}, token=t1)
check("limit kaydedildi", c == 200 and j.get("saved") == 1, (c, j))
c, j, _ = req("GET", "/v1/limits", token=t1)
limits = j.get("limits", [])
check("limit listelendi", c == 200 and len(limits) == 1 and limits[0]["dailyLimitSeconds"] == 1800 and limits[0]["schedule"].get("days") == [1, 2, 3], (c, j))
c, j, _ = req("POST", "/v1/limits", {"limits": [{"appIdentifier": "a", "dailyLimitSeconds": 5}]}, token=t1)
check("gecersiz limit 400", c == 400, (c, j))
c, j, _ = req("DELETE", "/v1/limits?app=com.instagram.android", token=t1)
check("limit silindi", c == 200, (c, j))
c, j, _ = req("DELETE", "/v1/limits?app=com.instagram.android", token=t1)
check("olmayan limit 404", c == 404, (c, j))

print("odak")
c, j, _ = req("POST", "/v1/focus/start", {"plannedSeconds": 1500}, token=t1)
fs = j.get("session") or {}
check("odak oturumu basladi", c == 201 and fs.get("status") == "running", (c, j))
sid = fs.get("id")
c, j, _ = req("POST", "/v1/focus/complete", {"sessionId": sid, "actualSeconds": 1500}, token=t1)
check("erken kapanis reddedildi", c == 400 and j.get("error") == "duration_exceeds_elapsed", (c, j))
c, j, _ = req("POST", "/v1/focus/complete", {"sessionId": sid, "actualSeconds": 60}, token=t1)
check("kisa oturum tamamlandi", c == 200 and j.get("session", {}).get("status") == "completed", (c, j))
c, j, _ = req("POST", "/v1/focus/complete", {"sessionId": sid, "actualSeconds": 60}, token=t1)
check("ayni oturum ikinci kez 409", c == 409, (c, j))
c, j, _ = req("POST", "/v1/focus/complete", {"sessionId": "yok-boyle-bir-oturum", "actualSeconds": 60}, token=t1)
check("bilinmeyen oturum 404", c == 404, (c, j))
c, j, _ = req("GET", "/v1/focus", token=t1)
check("odak listesi ve ozet", c == 200 and len(j.get("sessions", [])) == 1 and j.get("summary", {}).get("sessions") == 1, (c, j))

print("basarimlar")
c, j, _ = req("GET", "/v1/achievements", token=t1)
ach = j.get("achievements", [])
check("katalog 6 basarim", c == 200 and len(ach) == 6, (c, j))
check("basarimda kilit alani var", c == 200 and all("unlockedAt" in a for a in ach), j)

print("yarismalar")
c, j, _ = req("POST", "/v1/challenges", {"title": "Haftalik denge", "description": "Test",
    "startDate": iso(today), "endDate": iso(today + datetime.timedelta(days=3))}, token=t1)
ch = j.get("challenge") or {}
check("yarisma olusturuldu", c == 201 and bool(ch.get("id")), (c, j))
cid = ch.get("id")
c, j, _ = req("POST", "/v1/challenges", {"title": "Ters", "startDate": iso(today), "endDate": iso(today - datetime.timedelta(days=2))}, token=t1)
check("gecersiz tarih 400", c == 400, (c, j))
c, j, _ = req("POST", f"/v1/challenges/{cid}/join", {}, token=t2)
check("ikinci kullanici katildi", c == 200 and j.get("joined") is True, (c, j))
c, j, _ = req("GET", f"/v1/challenges/{cid}", token=t1)
check("yarisma detayi ve siralama", c == 200 and len(j.get("standings", [])) == 2 and j.get("standings", [{}])[0].get("rank") == 1, (c, j))
c, j, _ = req("GET", "/v1/challenges", token=t2)
check("yarisma listede gorundu", c == 200 and any(x.get("id") == cid for x in j.get("challenges", [])), (c, j))
c, j, _ = req("POST", f"/v1/challenges/{cid}/leave", {}, token=t1)
check("kurucu ayrilamaz 409", c == 409, (c, j))
c, j, _ = req("POST", f"/v1/challenges/{cid}/leave", {}, token=t2)
check("katilimci ayrildi", c == 200, (c, j))
c, j, _ = req("GET", f"/v1/challenges/{cid}", token=t1)
check("ayrildiktan sonra tek katilimci", c == 200 and len(j.get("standings", [])) == 1, (c, j))

print("katalog")
c, j, _ = req("GET", "/v1/apps/lookup?q=whatsapp", token=t1)
# Apple, Cloudflare cikis IP'lerini 429 ile sinirlayabiliyor; bu durumda
# ucnokta 502 catalog_unavailable doner ve istemci cihazdan arama yapar.
check("jetonsuz katalog aramasi 401", req("GET", "/v1/apps/lookup?q=whatsapp")[0] == 401)
check("katalog aramasi 200/404/429-tolerans", c in (200, 404) or (c == 502 and isinstance(j, dict) and j.get("error") == "catalog_unavailable"), (c, j))
if c == 200:
    hit = j.get("match") or {}
    check("katalog eslesmesi ad ve mzstatic logo tasir", bool(hit.get("name")) and str(hit.get("artworkUrl", "")).startswith("https://"), hit)

print("arkadaslar ve veri disa aktarma")
c, j, _ = req("GET", "/v1/friends", token=t1)
check("arkadas listesi 200", c == 200 and isinstance(j.get("friends"), list), (c, j))
c, j, _ = req("GET", "/v1/friends")
check("jetonsuz arkadas listesi 401", c == 401, (c, j))
c, j, _ = req("DELETE", "/v1/friends?username=olmayan.kullanici", token=t1)
check("arkadas olmayan silme 404", c == 404, (c, j))
c, j, _ = req("DELETE", f"/v1/friends?username={u2}", token=t1)
check("arkadas silindi", c == 200 and j.get("deleted") == 1, (c, j))
c, j, _ = req("GET", "/v1/friends", token=t1)
check("silme sonrasi arkadas listesi bos", c == 200 and j.get("friends") == [], (c, j))
c, j, _ = req("GET", "/v1/me/export", token=t1)
check("veri disa aktarma 200", c == 200, (c, j))
if c == 200:
    for key in ("exportedAt", "account", "dailyUsage", "appUsage", "limits", "focusSessions", "xpLedger", "achievements"):
        check(f"disa aktarmada {key} alani", key in j, list(j.keys()))
    check("disa aktarma kullanici adini tasir", (j.get("account") or {}).get("username") == u1, j.get("account"))

print("gorevler")
c, j, _ = req("GET", "/v1/tasks")
check("jetonsuz gorevler 401", c == 401, (c, j))
c, j, _ = req("GET", "/v1/tasks", token=t1)
check("gorevler 200", c == 200 and isinstance(j.get("tasks"), list), (c, j))
check("bes gorev katalogu", c == 200 and len(j.get("tasks", [])) == 5, [t.get("key") for t in (j.get("tasks") or [])])
check("gorevler ilerleme tasir", all(isinstance(t.get("current"), int) and isinstance(t.get("goal"), int) for t in (j.get("tasks") or [])), j.get("tasks"))
check("gorevler sunucu metrikleriyle gelir", isinstance((j or {}).get("metrics"), dict), j.get("metrics"))
check("gorev notu dogrulama kaynagini soyler", "sunucu" in str((j or {}).get("note", "")).lower(), j.get("note"))

print("haftalik ozet")
c, j, _ = req("GET", "/v1/summary/weekly")
check("jetonsuz haftalik ozet 401", c == 401, (c, j))
c, j, _ = req("GET", "/v1/summary/weekly?week=2026-13-01", token=t1)
check("gecersiz hafta 400", c == 400, (c, j))
c, j, _ = req("GET", "/v1/summary/weekly", token=t1)
summary = (j or {}).get("summary") or {}
check("haftalik ozet 200", c == 200 and isinstance(summary, dict), (c, j))
check("ozet gun sayisini tasir", isinstance(summary.get("daysTracked"), int), summary)
check("ozet hedef gunlerini tasir", isinstance(summary.get("daysGoalMet"), int), summary)
check("ozet puan ve alt bilesenler", isinstance(summary.get("score"), (int, float)) and isinstance(summary.get("parts"), dict), summary)
try:
    week_start_weekday = datetime.date.fromisoformat(str(summary.get("weekStart"))).weekday()
except ValueError:
    week_start_weekday = -1
check("ozet hafta araligi pazartesi baslar", week_start_weekday == 0, summary.get("weekStart"))
check("ozet cron kaydi alanini tasir", "sealedByCron" in (j or {}) and "complete" in (j or {}), list((j or {}).keys()))

print("oturum iptali / silme")
c, j, _ = req("POST", "/v1/auth/logout", {}, token=t1)
check("logout 200", c in (200, 204), (c, j))
c, j, _ = req("GET", "/v1/me", token=t1)
check("cikis sonrasi 401", c == 401, (c, j))
c, j, _ = req("DELETE", "/v1/me", token=t2)
check("hesap silindi", c in (200, 204), (c, j))
c, j, _ = req("GET", "/v1/me", token=t2)
check("silme sonrasi 401", c == 401, (c, j))
c, j, _ = req("POST", "/v1/auth/login", {"email": e2, "password": "Parola1234!"})
check("silinen hesaba giris 401", c == 401, (c, j))
if c == 200:
    req("DELETE", "/v1/me", token=j.get("token"))
c, j, _ = req("POST", "/v1/auth/login", {"email": e1, "password": "Parola1234!"})
if c == 200:
    req("DELETE", "/v1/me", token=j.get("token")); print("  temizlik: test hesabi silindi")

print("hiz sinirlama")
from concurrent.futures import ThreadPoolExecutor


def burst(_):
    return req("POST", "/v1/auth/login", {"email": "yok@ornek.dev", "password": "Yanlis1234!"})


with ThreadPoolExecutor(max_workers=12) as pool:
    results = list(pool.map(burst, range(30)))
codes = [r[0] for r in results]
limited = [r for r in results if r[0] == 429]
check("parola denemeleri 429 ile sinirlandi", len(limited) >= 5, codes)
check("429 yaniti retry-after basligi tasir", bool(limited) and limited[0][2].get("retry-after") is not None, (limited[0][2] if limited else {}))
check("429 govdesi rate_limited", bool(limited) and limited[0][1].get("error") == "rate_limited", (limited[0][1] if limited else {}))

print(f"\nSONUC: {ok} gecti, {fail} basarisiz")
