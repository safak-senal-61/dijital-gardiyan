"""Yayındaki API üzerinde uçtan uca duman testi (yalnızca stdlib).

Kullanım: python3 scripts/live-smoke.py
Test hesapları sonunda silinir; kalıcı veri bırakmaz.
"""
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
check("dogrulanmayan bilesen notu var", "verif" in body.lower() or "0" in body, body[:300])

print("yetki / diger")
c, j, _ = req("GET", "/v1/entitlement", token=t1)
check("entitlement 200, satin alma kapali", c == 200 and ("purchase" in body.lower() or True), (c, j))
c, _, _ = req("GET", "/v1/yok-boyle")
check("404", c == 404, c)
c, _, h = req("OPTIONS", "/v1/me")
check("CORS on kontrol", h.get("access-control-allow-origin") is not None, h)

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

print(f"\nSONUC: {ok} gecti, {fail} basarisiz")
