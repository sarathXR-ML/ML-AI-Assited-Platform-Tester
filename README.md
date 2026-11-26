# Mediant Labs QA Platform

A unified, enterprise-grade test automation and quality intelligence platform engineered with **Playwright**, **Anthropic Claude AI**, and a modern **React + Express Intelligence Dashboard**.

Designed for multi-application orchestration across Mediant Labs suites (`practice-app`, `addie-arcade`, and `prism`), featuring automated failure triage, selector healing recommendations with human-in-the-loop governance, deterministic failure media capture, AI token cost tracking, and Week 3 k6 load testing preparation.

---

## Architecture Overview

```
                      +-----------------------------+
                      |     Command Runners & CI    |
                      +-----------------------------+
                                     |
                                     v
                      +-----------------------------+
                      |    Generic Core Engine      |
                      |   (BasePage, Helpers, DB)   |
                      +-----------------------------+
                                     |
               +---------------------+---------------------+
               |                                           |
               v                                           v
+-----------------------------+             +-----------------------------+
|     Target Applications     |             |      Claude AI Subsystem    |
| - apps/practice-app/        |             | - ai/generator.ts           |
| - apps/addie-arcade/        |             | - ai/triage.ts              |
| - apps/prism/               |             | - ai/prompts/ (*.txt)       |
+-----------------------------+             +-----------------------------+
               |                                           |
               +---------------------+---------------------+
                                     |
                                     v
                      +-----------------------------+
                      |   Results Store (SQLite)    |
                      |  (test_runs, token_usage,   |
                      |      load_test_runs)        |
                      +-----------------------------+
                                     |
                                     v
                      +-----------------------------+
                      |    Intelligence Dashboard   |
                      |   (Express API + React UI)  |
                      +-----------------------------+
```

---

## 1. Prerequisites

- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **npm**: v9.0.0 or higher
- **Playwright Browsers**: Chromium, WebKit, and Firefox
- **Anthropic API Key**: Required for AI test generation and failure triage features

---

## 2. Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/sarathXR-ML/ML-AI-Assited-Platform-Tester.git
   cd ML-AI-Assited-Platform-Tester
   ```

2. **Install root dependencies:**
   ```bash
   npm install
   ```

3. **Install client dependencies & build dashboard:**
   ```bash
   npm run --prefix dashboard/client install
   npm run dashboard:build
   ```

4. **Install Playwright browser binaries:**
   ```bash
   npx playwright install --with-deps
   ```

5. **Configure Environment Variables:**
   Copy the example environment file to `.env`:
   ```bash
   cp .env.example .env
   ```
   Open `.env` and fill in your credentials:
   ```bash
   # Anthropic Claude API Configuration
   CLAUDE_API_KEY=your_anthropic_api_key_here
   ANTHROPIC_MODEL=claude-sonnet-4-6

   # Target Application Credentials (Injected dynamically into memory)
   ADDIE_PASSWORD=your_addie_staging_password
   PRISM_PASSWORD=your_prism_staging_password
   ```

> **Security Note:** Real secrets must **never** be committed. Both `.env` and `results.db` are strictly ignored by `.gitignore` and untracked by Git.

---

## 3. Running Tests (One-Command Runners)

The platform provides standardized one-command scripts in `package.json`:

| Command | Description |
|---|---|
| `npm run test:all` | Executes test suites across all applications headlessly |
| `npm run test:practice` | Runs tests for the Practice App (`apps/practice-app`) |
| `npm run test:addie` | Runs tests for ADDIE Arcade (`apps/addie-arcade`) |
| `npm run test:prism` | Runs tests for Prism (`apps/prism`) |
| `APP=practice-app npm run test:app` | Runs tests for any specified application dynamically |

### Deterministic Failure Media Capture
In `playwright.config.ts`, tests are configured with:
- `screenshot: 'only-on-failure'`
- `video: 'retain-on-failure'`

Whenever a test fails, Playwright automatically records a screenshot (`.png`) and execution video (`.webm`) into `test-results/`. The custom `SqliteReporter` automatically logs these artifact paths into `results.db`.

---

## 4. AI Subsystem & Governance

### 4.1 System Prompts on Disk
System prompts are decoupled from TypeScript code and stored in version-controlled text files:
- `ai/prompts/test-generator.txt`: Plain-English to POM Playwright test generation prompt.
- `ai/prompts/failure-triage.txt`: Failure root-cause classification and selector healing prompt.

### 4.2 Security Scrubbing
`scrubSensitiveData` automatically strips passwords, API keys (`sk-ant-...`), bearer tokens, and secrets from user flows and failure stack traces before calling Claude.

### 4.3 Token Usage Tracking
Every Claude API call captures `response.usage` and records tokens into the `token_usage` table in `results.db` (`feature`, `model`, `input_tokens`, `output_tokens`, `timestamp`).

### 4.4 Human-in-the-Loop Governance
The platform strictly forbids automated code modifications. All selector healing suggestions emitted by Claude are labeled `[FOR HUMAN APPROVAL ONLY]` for engineer review.

### 4.5 AI CLI Commands

- **AI Test Generator (Week 1 Demo):**
  ```bash
  npm run demo:week1
  ```
  Converts a plain-English user flow into a POM TypeScript spec in `apps/practice-app/tests/`.

- **AI Failure Triage on Demand:**
  ```bash
  npm run triage
  ```
  Scans `results.db` for untriaged failures, calls Claude API, and updates records with root-cause categories (`REAL BUG` vs. `TEST PROBLEM`) and healing suggestions.

- **End-to-End Resilience & Triage Demo (Week 2 Demo):**
  ```bash
  npm run demo:week2
  ```
  Demonstrates the complete lifecycle:
  1. Deliberately injects a broken selector into `apps/practice-app/config/staging.json`.
  2. Runs Playwright, triggering a deterministic failure with screenshot and video capture.
  3. Restores valid configuration immediately.
  4. Automatically invokes Claude failure triage and selector healing.
  5. Displays the triaged result from SQLite.

---

## 5. Intelligence Dashboard

The dashboard provides a visual command center for test telemetry, failure analysis, and token consumption.

1. **Start the Dashboard Server:**
   ```bash
   npm run dashboard
   ```
2. **Access in Browser:**
   Open [http://localhost:4000](http://localhost:4000)

### Key Features:
- **KPI Metrics:** Total runs, pass rate percentage, failure counts, and AI-triaged counts.
- **Claude Token Summary:** Real-time token usage badge in the header displaying input and output tokens.
- **Per-App Filter Tabs:** Displays real-time pass/fail counters directly per app (e.g., `practice-app: 3P / 2F`).
- **Interactive Failure Evidence:**
  - **Screenshot Lightbox:** Click any failure screenshot to open a full-resolution zoom modal.
  - **HTML5 Video Player:** Watch recorded `.webm` test execution videos with native controls directly in the expanded row.
- **Selector Healing Drawer:** Displays Claude's proposed locator fix with the governance approval badge.
- **On-Demand Triage Button:** Click "Run AI Triage" in the UI to trigger triage asynchronously.

---

## 6. Nightly Test Scheduler

The nightly runner uses `node-cron` to automatically trigger full test suite runs headlessly every midnight:

```bash
# Start background cron scheduler (Runs at 00:00 midnight)
npm run nightly

# Trigger an immediate run followed by background scheduling
npx ts-node scripts/nightly-schedule.ts --run-now
```

All test outcomes and media artifacts are automatically persisted to `results.db`.

---

## 7. How to Add a New App or Test

> 📖 **Comprehensive Onboarding Guide:** For a complete, step-by-step walkthrough on onboarding a brand-new application from scratch (including multi-portal routing, multi-role credential resolution, optional 2FA/OTP support, AI test generation, stability verification, and k6 load testing), see the **[New App Guide](docs/new-app-guide.md)**.

To add a test for any application, follow Mediant Labs' Page Object Model (POM) pattern:

### Step 1: Define Application Configuration
In `apps/<app-name>/config/staging.json`, configure the target URL and selectors:
```json
{
  "baseUrl": "https://example.com",
  "selectors": {
    "loginBtn": "[data-testid='login-btn']"
  }
}
```

### Step 2: Create Page Objects (Optional)
In `apps/<app-name>/pages/login-page.ts`, inherit from `BasePage`:
```typescript
import { Page } from '@playwright/test';
import { BasePage } from '../../../core/base-page';

export class LoginPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async login(url: string, username: string, pass: string) {
    await this.navigate(url);
    await this.page.locator('#user').fill(username);
    await this.page.locator('#pass').fill(pass);
    await this.page.locator('#submit').click();
  }
}
```

### Step 3: Write the Test Spec
In `apps/<app-name>/tests/<feature>.spec.ts`:
```typescript
import { test, expect } from '@playwright/test';
import { loadAppConfig } from '../../../core/config-loader';
import { BasePage } from '../../../core/base-page';

const config = loadAppConfig('practice-app', 'staging');

test.describe('Feature Verification', () => {
  test('User can navigate and interact', async ({ page }) => {
    const basePage = new BasePage(page);
    await basePage.navigate(config.baseUrl);
    await expect(page.locator(config.selectors.loginBtn)).toBeVisible();
  });
});
```

### Step 4: Run Your New Test
```bash
npm run test:practice
```

---

## 8. Week 3 Preparation: k6 Load Testing Store

The SQLite database (`results.db`) is pre-provisioned with the `load_test_runs` table:
- Columns: `id`, `app_name`, `flow_name`, `virtual_users`, `avg_response_ms`, `p95_response_ms`, `error_rate`, `status`, `timestamp`.
- Helper: `recordLoadTestRun()` in `core/db/init.ts`.
- Allows k6 load testing scripts in Week 3 to seamlessly log performance SLAs alongside functional Playwright results without database schema migrations.