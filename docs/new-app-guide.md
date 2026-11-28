# How to Add a New App to the Mediant Labs QA Platform

A complete, standalone onboarding guide for QA engineers and platform architects. Follow this guide to onboard any new Mediant Labs web application (e.g., **Prism**, **ADDIE Arcade**, **Quil Track**) into the unified test automation and quality intelligence platform without external assistance.

---

## Table of Contents
1. [Prerequisites & Directory Layout](#1-prerequisites--directory-layout)
2. [Configuring `staging.json`](#2-configuring-stagingjson)
3. [Configuring Local Credentials in `.env`](#3-configuring-local-credentials-in-env)
4. [Drafting Initial Tests with AI (`ai/generator.ts`)](#4-drafting-initial-tests-with-ai)
5. [Developing Page Objects & Playwright Specs](#5-developing-page-objects--playwright-specs)
6. [Registering One-Command npm Scripts & Playwright](#6-registering-one-command-npm-scripts--playwright)
7. [Verifying Stability & Dashboard Telemetry](#7-verifying-stability--dashboard-telemetry)
8. [Optional: Adding k6 Load Testing](#8-optional-adding-k6-load-testing)

---

## 1. Prerequisites & Directory Layout

### Core Decoupling Mandate
The `core/` engine is strictly application-agnostic:
- **Zero app-specific names** (no hardcoded application identifiers) are permitted inside `core/`.
- All application-specific logic, selectors, test specs, and custom Page Objects reside strictly within `apps/<new-app>/`.
- Test specs inherit from `BasePage` (`core/base-page.ts`) and use the unified configuration loader (`core/config-loader.ts`).

### Directory Layout
Create a new folder under `apps/` with the following structure:

```
apps/<new-app>/
├── config/
│   └── staging.json         # Environment URLs, selectors, and user credential maps
├── pages/
│   ├── login-page.ts        # Page Object extending BasePage
│   └── dashboard-page.ts    # Application feature Page Objects
├── tests/
│   ├── auth.spec.ts         # Authentication & session tests
│   └── feature.spec.ts      # Core end-to-end journey tests
└── load-tests/              # (Optional) k6 high-concurrency performance scripts
    └── busiest-flow.js
```

To initialize the folder structure for your app:
```bash
mkdir -p apps/<new-app>/config apps/<new-app>/pages apps/<new-app>/tests apps/<new-app>/load-tests
```

---

## 2. Configuring `staging.json`

Create `apps/<new-app>/config/staging.json`. This configuration file defines your application's base URLs, named portals, selectors, and user accounts.

> **CRITICAL SECURITY RULE:** Never put real passwords, OTP codes, or API secrets into `staging.json`. Only provide environment variable reference keys via `passwordEnv` and `otpEnv`.

### Example A: Single-Role Application (e.g., ADDIE Arcade / Practice App)
For apps with a single portal and single user role:

```json
{
  "appName": "addie-arcade",
  "baseUrl": "https://addie-arcade.staging.mediantlabs.com",
  "loginPath": "/login",
  "browsers": ["chromium", "firefox", "webkit"],
  "selectors": {
    "usernameInput": "[data-testid='username']",
    "passwordInput": "[data-testid='password']",
    "submitButton": "[data-testid='login-button']",
    "dashboardHeader": "[data-testid='arcade-header']"
  },
  "users": {
    "standardUser": {
      "username": "gamer_one",
      "passwordEnv": "ADDIE_ARCADE_PASSWORD"
    }
  }
}
```

*Note:* If `passwordEnv` is omitted in single-user setups, `core/config-loader.ts` automatically falls back to `<NORMALIZED_APP_NAME>_PASSWORD` (e.g., `ADDIE_ARCADE_PASSWORD`).

### Example B: Multi-Role & Multi-Portal Application with 2FA/OTP (e.g., Prism)
For enterprise applications with distinct portals (e.g., Staff vs. Candidate) and multi-factor authentication:

```json
{
  "appName": "prism",
  "baseUrl": "https://prism.staging.mediantlabs.com",
  "portals": {
    "staff": "/staff/login",
    "candidate": "/careers/login",
    "admin": "/admin/auth"
  },
  "browsers": ["chromium", "firefox"],
  "selectors": {
    "usernameInput": "[data-testid='email-input']",
    "passwordInput": "[data-testid='password-input']",
    "submitButton": "[data-testid='sign-in-btn']",
    "otpInput": "[data-testid='otp-code-input']",
    "otpSubmitButton": "[data-testid='verify-otp-btn']",
    "staffDashboard": "[data-testid='recruiter-dashboard']",
    "candidatePortal": "[data-testid='candidate-profile']"
  },
  "users": {
    "staffUser": {
      "username": "recruiter@mediantlabs.com",
      "role": "recruiter",
      "portal": "staff",
      "passwordEnv": "PRISM_STAFF_PASSWORD",
      "otpEnv": "PRISM_STAFF_TOTP"
    },
    "candidateUser": {
      "username": "applicant.jane@example.com",
      "role": "candidate",
      "portal": "candidate",
      "passwordEnv": "PRISM_CANDIDATE_PASSWORD",
      "otpEnv": "PRISM_CANDIDATE_OTP"
    }
  }
}
```

---

## 3. Configuring Local Credentials in `.env`

Local credentials are injected dynamically into Node `process.env` at runtime.

1. Ensure `.env` exists in the repository root (copied from `.env.example`):
   ```bash
   cp -n .env.example .env
   ```

2. Add your application credentials to `.env`. Match the exact keys defined in your `staging.json` (`passwordEnv` and `otpEnv`):
   ```bash
   # Prism Staging Multi-Role Credentials
   PRISM_STAFF_PASSWORD=ActualStagingStaffSecret123!
   PRISM_STAFF_TOTP=123456
   PRISM_CANDIDATE_PASSWORD=ActualStagingCandidateSecret456!
   PRISM_CANDIDATE_OTP=654321

   # Or Single-Role Convention
   ADDIE_ARCADE_PASSWORD=ActualAddiePassword789!
   ```

3. **Governance & Security Verification:**
   - Both `.env` and `results.db` are listed in `.gitignore` and must **never** be committed.
   - All environment variables matching `PASSWORD`, `OTP`, `TOTP`, `SECRET`, `TOKEN`, or `API_KEY` are automatically scrubbed by `ai/generator.ts` before transmission to external AI models.

---

## 4. Drafting Initial Tests with AI

The platform includes an AI test draft generator (`ai/generator.ts`) powered by Anthropic Claude that converts plain-English workflows into POM-compliant Playwright TypeScript code.

### Step-by-Step AI Test Draft Generation

1. Run the generator script or create a quick generation script in `scripts/`:
   ```typescript
   import { generateTestDraft } from '../ai/generator';

   async function generate() {
     const flow = `
       Open Prism candidate portal at /careers/login.
       Log in as candidateUser with password and OTP verification code.
       Verify candidate dashboard is visible and displays "Active Applications".
     `;
     const filePath = await generateTestDraft(flow, 'candidate-login');
     console.log(`Generated: ${filePath}`);
   }
   generate();
   ```

2. Execute via `ts-node`:
   ```bash
   npx ts-node -e "import { generateTestDraft } from './ai/generator'; generateTestDraft('Open Prism staff portal, log in as recruiter, verify requisitions table', 'prism-staff-login');"
   ```

3. **Human-in-the-Loop Review:**
   - Claude writes the initial draft to `apps/practice-app/tests/` (or move it to `apps/<new-app>/tests/`).
   - Review the draft to verify:
     - Imports use relative paths to `core/` (`../../core/base-page`, `../../core/config-loader`).
     - No hardcoded passwords or fixed `sleep()` calls exist.
     - Move the verified spec into `apps/<new-app>/tests/<name>.spec.ts`.

---

## 5. Developing Page Objects & Playwright Specs

### 5.1 Page Object Guidelines
All page objects must inherit from `BasePage` (`core/base-page.ts`). Encapsulate user actions, locators, and assertions within Page Objects—never expose raw selectors in `.spec.ts`.

#### Selector Hierarchy (Best Practices):
1. User-facing locators: `page.getByRole(...)`, `page.getByLabel(...)`, `page.getByText(...)`
2. Explicit test IDs: `page.locator("[data-testid='...']")`
3. Avoid fragile CSS/XPath hierarchies (e.g., `div > span:nth-child(2)`).

#### Example Page Object (`apps/prism/pages/login-page.ts`):
```typescript
import { Page, expect } from '@playwright/test';
import { BasePage } from '../../../core/base-page';
import { loadAppConfig, getUserCredentials, getPortalUrl } from '../../../core/config-loader';

export class PrismLoginPage extends BasePage {
  private config = loadAppConfig('prism', 'staging');

  constructor(page: Page) {
    super(page);
  }

  /**
   * Navigates to a specific portal (e.g., 'staff' or 'candidate')
   */
  async navigateToPortal(portalKey: 'staff' | 'candidate') {
    const portalPath = getPortalUrl(this.config, portalKey);
    const fullUrl = portalPath.startsWith('http') 
      ? portalPath 
      : `${this.config.baseUrl}${portalPath}`;
    await this.navigate(fullUrl);
  }

  /**
   * Logs in using configured user profile credentials, supporting optional 2FA/OTP
   */
  async loginAsUser(userKey: 'staffUser' | 'candidateUser') {
    const creds = getUserCredentials(this.config, userKey);
    const sel = this.config.selectors;

    // Utilize generic core login helper with built-in auto-waiting
    await this.login(
      this.page.url(),
      { username: creds.username, password: creds.password, otp: creds.otp },
      {
        usernameInput: sel.usernameInput,
        passwordInput: sel.passwordInput,
        submitButton: sel.submitButton,
      },
      creds.otp ? {
        otpCode: creds.otp,
        otpSelector: sel.otpInput,
        otpSubmitSelector: sel.otpSubmitButton,
      } : undefined
    );
  }

  async verifyStaffDashboardVisible() {
    await expect(this.page.locator(this.config.selectors.staffDashboard)).toBeVisible();
  }

  async verifyCandidateDashboardVisible() {
    await expect(this.page.locator(this.config.selectors.candidatePortal)).toBeVisible();
  }
}
```

### 5.2 Test Spec Guidelines
Write clean, independent test specs in `apps/<new-app>/tests/`:
- **Zero Raw Selectors:** Every action and verification happens through Page Objects or `config.selectors`.
- **Zero Fixed Sleeps:** Never use `page.waitForTimeout()` or `setTimeout()`. Rely on Playwright auto-waiting.
- **Session Persistence & Isolation:** Validate session state across page reloads and context resets.

#### Example Spec (`apps/prism/tests/auth.spec.ts`):
```typescript
import { test, expect } from '@playwright/test';
import { PrismLoginPage } from '../pages/login-page';

test.describe('Prism Multi-Role Authentication & Session Persistence', () => {
  let loginPage: PrismLoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new PrismLoginPage(page);
  });

  test('Staff recruiter can log in via staff portal with 2FA/TOTP', async ({ page }) => {
    await loginPage.navigateToPortal('staff');
    await loginPage.loginAsUser('staffUser');
    await loginPage.verifyStaffDashboardVisible();

    // Session Persistence Check: Verify session remains valid after hard reload
    await page.reload();
    await loginPage.verifyStaffDashboardVisible();
  });

  test('Candidate can log in via candidate portal with email OTP', async ({ page }) => {
    await loginPage.navigateToPortal('candidate');
    await loginPage.loginAsUser('candidateUser');
    await loginPage.verifyCandidateDashboardVisible();
  });

  test('Unauthenticated user is redirected to login when visiting protected route', async ({ page }) => {
    await loginPage.navigate('https://prism.staging.mediantlabs.com/admin/dashboard');
    await expect(page).toHaveURL(/.*login.*/);
  });
});
```

---

## 6. Registering One-Command npm Scripts & Playwright

### 6.1 Register in `package.json`
Add dedicated runner scripts in `package.json`:

```json
{
  "scripts": {
    "test:prism": "playwright test apps/prism --pass-with-no-tests",
    "test:addie": "playwright test apps/addie-arcade --pass-with-no-tests",
    "test:<new-app>": "playwright test apps/<new-app> --pass-with-no-tests"
  }
}
```

### 6.2 Playwright Discovery
Playwright is configured with `testDir: './apps'`, so any spec matching `apps/<new-app>/tests/*.spec.ts` is automatically discovered.

If the application requires specific viewport configurations or browser overrides, add a project entry in `playwright.config.ts`:

```typescript
// playwright.config.ts (optional per-app project override)
{
  name: 'prism-desktop',
  testDir: './apps/prism',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
  },
}
```

---

## 7. Verifying Stability & Dashboard Telemetry

Before merging any new application test suite, verify its stability and check results in the Intelligence Dashboard:

### 7.1 Stability Verification (3 Consecutive Green Runs)
Ensure zero flakiness by executing 3 consecutive clean test runs:

```bash
for i in {1..3}; do
  echo "--- Run #$i ---"
  npm run test:<new-app> || { echo "Run #$i failed!"; exit 1; }
done
echo "✅ Stability Verified: 3 consecutive green runs with 0 flakes."
```

### 7.2 Dashboard Telemetry Verification
1. Start the Intelligence Dashboard:
   ```bash
   npm run dashboard
   ```
2. Open your browser to `http://localhost:4000`.
3. Verify that:
   - Your application appears in the per-app filter pills with the correct pass/fail counters.
   - Test durations, statuses, and timestamps are recorded in the test runs table.
   - For deliberate test failures, click on the row to inspect:
     - The high-resolution failure screenshot modal.
     - The recorded `.webm` video replay player.
     - Claude AI failure triage classification (`REAL BUG` vs. `TEST PROBLEM`) and selector healing recommendations.

---

## 8. Optional: Adding k6 Load Testing

If your application requires high-concurrency load testing, wire a k6 scenario script into the generic execution harness.

### 8.1 Create the k6 Scenario Script (`apps/<new-app>/load-tests/busiest-flow.js`)
```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

const targetUrl = __ENV.TARGET_URL || 'https://<new-app>.staging.mediantlabs.com/api/health';
const vus = parseInt(__ENV.VUS || '50', 10);
const duration = __ENV.DURATION || '30s';

export const options = {
  vus,
  duration,
  thresholds: {
    http_req_duration: ['p(95)<1500'], // 95% of requests must complete within 1.5s
    http_req_failed: ['rate<0.05'],     // Error rate must remain below 5%
  },
};

export default function () {
  const res = http.get(targetUrl);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'latency p95 < 1500ms': (r) => r.timings.duration < 1500,
  });
  sleep(1);
}

export function handleSummary(data) {
  return {
    'test-results/k6-summary.json': JSON.stringify(data, null, 2),
    stdout: `\n📊 k6 Execution Complete for ${targetUrl}\n`,
  };
}
```

### 8.2 Add npm Script
Add the load testing command to `package.json`:
```json
{
  "scripts": {
    "load:<new-app>": "ts-node core/load-testing/run-k6.ts --app <new-app>"
  }
}
```

### 8.3 Execute and Verify
Run the load test:
```bash
npm run load:<new-app>
```
The harness will:
1. Execute the real `k6` binary against the target URL.
2. Ingest genuine metrics (`avg_response_ms`, `p95_response_ms`, `error_rate`, `status`) into `load_test_runs` in `results.db`.
3. Display the real-time load performance data on the dashboard at `http://localhost:4000/api/load-tests`.
