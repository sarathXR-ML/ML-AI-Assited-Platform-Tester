import http from 'k6/http';
import { check, sleep } from 'k6';

const targetUrl = __ENV.TARGET_URL || 'https://addie-arcade.staging.mediantlabs.com';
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

export default function () {
  const res = http.get(targetUrl);
  check(res, {
    'status is valid (2xx or 3xx)': (r) => r.status >= 200 && r.status < 400,
    'response time p95 under 1500ms': (r) => r.timings.duration < 1500,
  });
  sleep(1);
}

export function handleSummary(data) {
  return {
    'test-results/k6-summary.json': JSON.stringify(data, null, 2),
    stdout: `\n============================================================\n` +
            `📊 k6 Execution Finished\n` +
            `Target: ${targetUrl} | VUs: ${vus} | Duration: ${duration}\n` +
            `Summary exported to test-results/k6-summary.json\n` +
            `============================================================\n`,
  };
}
