import assert from 'node:assert/strict';

const BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://dijital-gardiyan-api.dijital-gardiyan.workers.dev').replace(/\/+$/, '');

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

async function run() {
  const health = await req('/healthz');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `e2e_${suffix}@example.com`;
  const username = `e2e_${suffix}`.slice(0, 20);
  const password = 'TestPassword123!';

  const signup = await req('/v1/auth/signup', {
    method: 'POST',
    body: { email, username, password },
  });
  assert.equal(signup.status, 201, `signup failed: ${JSON.stringify(signup.data)}`);
  const token = signup.data.token;
  assert.ok(token);

  try {
    const me = await req('/v1/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, email);
    assert.equal(me.data.user.emailVerified, false);

    const limitUpsert = await req('/v1/limits', {
      method: 'POST',
      token,
      body: {
        limits: [
          {
            appIdentifier: 'com.example.e2e',
            appDisplayName: 'E2E App',
            dailyLimitSeconds: 1800,
            enabled: true,
            schedule: { days: [1, 2, 3, 4, 5], start: '22:00', end: '07:00' },
          },
        ],
      },
    });
    assert.equal(limitUpsert.status, 200);

    const focusStart = await req('/v1/focus/start', {
      method: 'POST',
      token,
      body: { plannedSeconds: 1500 },
    });
    assert.equal(focusStart.status, 201);
    const sessionId = focusStart.data.session.id;

    const focusCancel = await req('/v1/focus/cancel', {
      method: 'POST',
      token,
      body: { sessionId },
    });
    assert.equal(focusCancel.status, 200);

    const saveReport = await req('/v1/reports', {
      method: 'POST',
      token,
      body: { format: 'html', content: '<html><body><h1>E2E Report</h1></body></html>' },
    });
    assert.equal(saveReport.status, 201, `POST /v1/reports failed: ${JSON.stringify(saveReport.data)}`);
    assert.ok(saveReport.data.url);

    const reports = await req('/v1/reports', { token });
    assert.equal(reports.status, 200);
    assert.ok(reports.data.reports.length >= 1);

    const fetchedReport = await fetch(`${BASE}${saveReport.data.url}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(fetchedReport.status, 200);
    const reportHtml = await fetchedReport.text();
    assert.match(reportHtml, /E2E Report/);

    console.log(`E2E passed against ${BASE} (R2 report saved & fetched: ${saveReport.data.url})`);
  } finally {
    const del = await req('/v1/me', { method: 'DELETE', token });
    assert.equal(del.status, 200);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
