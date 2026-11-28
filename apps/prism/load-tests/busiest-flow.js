import http from 'k6/http';
import { check, sleep } from 'k6';

const rawTarget = __ENV.TARGET_URL || 'https://prism.staging.mediantlabs.com';
const targetUrl = rawTarget.replace(/\/+$/, '').replace(/\/(portal|dashboard).*$/, '');
const vus = parseInt(__ENV.VUS || '50', 10);
const duration = __ENV.DURATION || '30s';

export const options = {
  vus,
  duration,
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.05'],
  },
};

/**
 * setup() runs ONCE before any VUs execute.
 * Authenticates staff and candidate accounts cleanly to obtain session cookies,
 * preventing multi-VU rate limiting or credential lockout during load test.
 */
export function setup() {
  const staffPass = __ENV.PRISM_STAFF_PASSWORD;
  const staffTotp = __ENV.PRISM_STAFF_TOTP;
  const candPass = __ENV.PRISM_CANDIDATE_PASSWORD;
  const candOtp = __ENV.PRISM_CANDIDATE_OTP;

  let staffCookie = '';
  let candCookie = '';

  // 1. Staff Authentication (Lead access to items and pool-analytics)
  if (staffPass && staffTotp) {
    const beginRes = http.post(`${targetUrl}/api/auth/login/begin`, JSON.stringify({
      email: 'qa-lead@example.com',
      password: staffPass,
    }), {
      headers: {
        'Content-Type': 'application/json',
        Origin: targetUrl,
        Referer: `${targetUrl}/dashboard/login`,
      },
    });

    if (beginRes.status === 200) {
      const challengeId = beginRes.json('challenge_id');
      const verifyRes = http.post(`${targetUrl}/api/auth/login/verify`, JSON.stringify({
        challenge_id: challengeId,
        totp_code: staffTotp,
        trust_device: false,
      }), {
        headers: {
          'Content-Type': 'application/json',
          Origin: targetUrl,
          Referer: `${targetUrl}/dashboard/login`,
        },
      });

      if (verifyRes.status === 200) {
        staffCookie = verifyRes.headers['Set-Cookie'] || (verifyRes.cookies && verifyRes.cookies['prism_staff_session'] ? `prism_staff_session=${verifyRes.cookies['prism_staff_session'][0].value}` : '');
      }
    }
  }

  // 2. Candidate Authentication (/portal/status access)
  if (candPass && candOtp) {
    const cBeginRes = http.post(`${targetUrl}/portal/login/begin`, JSON.stringify({
      email: 'qa-cand1@example.com',
      password: candPass,
    }), {
      headers: {
        'Content-Type': 'application/json',
        Origin: targetUrl,
        Referer: `${targetUrl}/portal/login`,
      },
    });

    if (cBeginRes.status === 200) {
      const cChallengeId = cBeginRes.json('challenge_id');
      const cVerifyRes = http.post(`${targetUrl}/portal/login/verify`, JSON.stringify({
        challenge_id: cChallengeId,
        code: candOtp,
        trust_device: false,
      }), {
        headers: {
          'Content-Type': 'application/json',
          Origin: targetUrl,
          Referer: `${targetUrl}/portal/login`,
        },
      });

      if (cVerifyRes.status === 200) {
        candCookie = cVerifyRes.headers['Set-Cookie'] || (cVerifyRes.cookies && cVerifyRes.cookies['prism_session'] ? `prism_session=${cVerifyRes.cookies['prism_session'][0].value}` : '');
      }
    }
  }

  console.log(`[setup] target: ${targetUrl} | staffCookie: ${!!staffCookie} | candCookie: ${!!candCookie}`);

  return {
    baseUrl: targetUrl,
    staffCookie,
    candCookie,
  };
}

export default function (data) {
  const staffHeaders = {
    Origin: data.baseUrl,
    Referer: `${data.baseUrl}/dashboard/`,
  };
  if (data.staffCookie) {
    staffHeaders['Cookie'] = data.staffCookie;
  }

  const candHeaders = {
    Origin: data.baseUrl,
    Referer: `${data.baseUrl}/portal/`,
  };
  if (data.candCookie) {
    candHeaders['Cookie'] = data.candCookie;
  }

  // 1. High-traffic read-only Item Bank catalog
  const itemsRes = http.get(`${data.baseUrl}/api/items`, { headers: staffHeaders });
  check(itemsRes, {
    'GET /api/items status is 200': (r) => r.status === 200,
  });

  // 2. High-traffic read-only candidate pool analytics
  const poolRes = http.get(`${data.baseUrl}/api/explorer/pool-analytics`, { headers: staffHeaders });
  check(poolRes, {
    'GET /api/explorer/pool-analytics status is 200': (r) => r.status === 200,
  });

  // 3. High-traffic read-only candidate journey state
  const statusRes = http.get(`${data.baseUrl}/portal/status`, { headers: candHeaders });
  check(statusRes, {
    'GET /portal/status status is 200': (r) => r.status === 200,
  });

  sleep(0.5);
}

export function handleSummary(data) {
  return {
    'test-results/k6-summary.json': JSON.stringify(data, null, 2),
    stdout: `\n============================================================\n` +
            `📊 Prism k6 Execution Finished\n` +
            `Target: ${targetUrl} | VUs: ${vus} | Duration: ${duration}\n` +
            `Summary exported to test-results/k6-summary.json\n` +
            `============================================================\n`,
  };
}
