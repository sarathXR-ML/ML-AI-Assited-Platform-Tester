# Mediant Labs QA Platform: Architecture & System Design Document

**Document Version:** 2.1.0  
**Status:** Active / Approved for Week 3  
**Authors:** Senior QA Platform Architect & Core Engineering Team  
**Scope:** Multi-App Playwright Orchestration, AI Failure Triage & Selector Healing, Media Artifact Capture, Token Usage Governance, and Week 3 k6 Load Testing Readiness  

> **Scope Update (2026-11-28):** ADDIE Arcade was formally descoped (went live with dedicated QA coverage). E2E test coverage, reload/new-session persistence checks, and the 50-VU k6 load test are now consolidated onto Prism staging (`https://prism.staging.mediantlabs.com`).

---

## 1. System Architecture Overview

The Mediant Labs QA Platform is a unified, scalable test automation and quality intelligence platform designed to serve multiple client applications (`apps/practice-app`, `apps/addie-arcade`, and `apps/prism`) through a clean, generic core engine (`core/`).

```
+-----------------------------------------------------------------------------------+
|                                 DEVELOPER & CI RUNNERS                            |
|       npm run test:all  |  npm run test:<app>  |  npm run nightly  |  npm run triage  |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                                    CORE ENGINE                                    |
|   +--------------------+  +----------------------+  +-------------------------+   |
|   |  BasePage & Hooks  |  |  Generic Config/Env  |  |   SqliteReporter        |   |
|   |  Wait / Screenshot |  |  Zero App-Specific   |  |   Media Capture Hook    |   |
|   +--------------------+  +----------------------+  +-------------------------+   |
+-----------------------------------------------------------------------------------+
                                         |
               +-------------------------+-------------------------+
               |                                                   |
               v                                                   v
+-----------------------------+                     +-----------------------------+
|       APPLICATION SUITES    |                     |      AI SUBSYSTEM (CLAUDE)  |
|  - apps/practice-app/       |                     |  - ai/generator.ts          |
|  - apps/addie-arcade/       |                     |  - ai/triage.ts             |
|  - apps/prism/              |                     |  - ai/prompts/ (*.txt)      |
|  (POM pattern, isolated)    |                     |  - scrubSensitiveData       |
+-----------------------------+                     +-----------------------------+
               |                                                   |
               +-------------------------+-------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                        PERSISTENCE STORE (results.db SQLite)                      |
|   +---------------------+  +-----------------------+  +-----------------------+   |
|   |     test_runs       |  |      token_usage      |  |    load_test_runs     |   |
|   | (Playwright Runs)   |  | (Claude API Metrics)  |  | (Week 3 k6 Metrics)   |   |
|   +---------------------+  +-----------------------+  +-----------------------+   |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                      INTELLIGENCE DASHBOARD (Port 4000)                           |
|   - Express API Server (`dashboard/server.js`)                                    |
|   - Static Artifact Serving (`/artifacts` -> `test-results/`)                     |
|   - React Client (`dashboard/client/`): KPIs, Filters, Failure Screenshots & Video |
+-----------------------------------------------------------------------------------+
```

---

## 2. Core Principles & Decoupling Mandate

1. **Zero App-Specific Logic in `core/`**:
   The `core/` directory contains strictly reusable components:
   - `BasePage`: Standard Playwright abstraction with built-in navigation, auto-waiting, and screenshot capture.
   - `core/helpers/`: Reusable `login`, `wait` (no hardcoded `sleep()`), and `screenshot` helpers.
   - `core/config-loader.ts`: Generic environment resolver that dynamically loads `apps/<appName>/config/<env>.json` and injects credentials using environment variables formatted as `<APP_NAME>_PASSWORD`.
   - `core/db/`: SQLite initialization, reporter hook, and schema management.
2. **Deterministic Artifact Capture**:
   Playwright is configured with `screenshot: 'only-on-failure'` and `video: 'retain-on-failure'`. When a test fails, screenshot and video paths are attached to test metadata and written into `results.db`.
3. **No Flaky Waits**:
   Tests rely on Playwright auto-waiting and the core `waitForElement` / `waitForUrl` / `waitForNetworkIdle` helpers. Arbitrary `sleep()` or `setTimeout()` calls are forbidden.

---

## 3. Results Database Schema (`results.db`)

The persistence layer uses SQLite with Write-Ahead Logging (`WAL` mode) for concurrent execution and dashboard reads.

### 3.1 `test_runs` Table
Captures functional test run executions from Playwright tests.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique identifier for test execution |
| `app_name` | `TEXT` | `NOT NULL` | Application name (`practice-app`, `addie-arcade`, `prism`) |
| `test_name` | `TEXT` | `NOT NULL` | Name/title of the test spec |
| `status` | `TEXT` | `NOT NULL` | Execution outcome (`pass` or `fail`) |
| `duration_ms` | `INTEGER` | `NULLABLE` | Total test execution duration in milliseconds |
| `error_message` | `TEXT` | `NULLABLE` | Stack trace and error message on failure |
| `screenshot_path` | `TEXT` | `NULLABLE` | Relative path to failure screenshot image |
| `video_path` | `TEXT` | `NULLABLE` | Relative path to recorded `.webm` video |
| `run_timestamp` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | UTC timestamp when test concluded |
| `ai_summary` | `TEXT` | `NULLABLE` | Claude AI failure classification and root cause analysis |
| `healing_suggestion` | `TEXT` | `NULLABLE` | Suggested locator healing marked for human approval |

### 3.2 `token_usage` Table
Enforces AI cost tracking and compliance monitoring for all Anthropic Claude API interactions.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique token usage record ID |
| `feature` | `TEXT` | `NOT NULL CHECK(feature IN ('generator', 'triage'))` | Subsystem generating the API call |
| `model` | `TEXT` | `NOT NULL` | Model name (e.g., `claude-sonnet-4-6`) |
| `input_tokens` | `INTEGER` | `NOT NULL` | Prompt tokens billed by Anthropic SDK |
| `output_tokens` | `INTEGER` | `NOT NULL` | Completion tokens billed by Anthropic SDK |
| `timestamp` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Timestamp of API invocation |

### 3.3 `load_test_runs` Table (Week 3 Preparation)
Pre-provisioned schema enabling Week 3 k6 load testing scripts to log high-concurrency performance metrics into `results.db` without schema migrations.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique load test run ID |
| `app_name` | `TEXT` | `NOT NULL` | Target application under load |
| `flow_name` | `TEXT` | `NOT NULL` | Evaluated business flow (e.g., `login_spike_test`, `checkout_endurance`) |
| `virtual_users` | `INTEGER` | `NOT NULL` | Peak simulated concurrent users (VUs) |
| `avg_response_ms` | `REAL` | `NOT NULL` | Mean latency across all requests in milliseconds |
| `p95_response_ms` | `REAL` | `NOT NULL` | 95th percentile response latency in milliseconds |
| `error_rate` | `REAL` | `NOT NULL` | Percentage of non-2xx responses (0.00 to 100.00) |
| `status` | `TEXT` | `NOT NULL` | SLA status (`PASS`, `FAIL`, or `SLA_BREACH`) |
| `timestamp` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Timestamp when load test completed |

---

## 4. AI Governance, Security & Compliance

### 4.1 System Prompts on Disk
All Claude system prompts are maintained as version-controlled text files:
- `ai/prompts/test-generator.txt`: Generates POM-compliant TypeScript test drafts from plain English.
- `ai/prompts/failure-triage.txt`: Classifies failures into `"real bug"` vs. `"test problem"` and generates selector healing suggestions.

### 4.2 Data Sanitization Before Transmission
To prevent sensitive data leaks to external LLMs, `scrubSensitiveData()` is mandatory in both `ai/generator.ts` and `ai/triage.ts`:
- Strips passwords, known test secrets (e.g., `secret_sauce`), and parameter pairings.
- Redacts API keys (`sk-ant-...`, `sk-...`, `Bearer <token>`).
- Redacts key-value tokens before prompt payload assembly.

### 4.3 Human-in-the-Loop Governance
The platform strictly forbids automated code modification or auto-commits:
- All selector healing suggestions emitted by Claude are tagged with `[FOR HUMAN APPROVAL ONLY]`.
- Engineers review suggestions via the Intelligence Dashboard or CLI before updating selectors manually.

---

## 5. Intelligence Dashboard Architecture

1. **Static File Serving**:
   - `dashboard/server.js` serves Playwright test artifacts at `/artifacts` mapped to `test-results/`.
   - `/results-store` is also served for historical screenshots.
2. **Normalized API Endpoints**:
   - `GET /api/runs`: Returns all test runs with normalized `screenshot_url` and `video_url`.
   - `GET /api/stats/apps`: Returns per-app test run totals, pass counts, fail counts, and pass rate percentages.
   - `GET /api/tokens`: Returns token consumption by feature (`generator`, `triage`) and overall totals.
   - `POST /api/triage`: Triggers failure triage on demand.
3. **Frontend Capabilities (`dashboard/client`)**:
   - Compact Claude Token Usage summary in header.
   - Per-app filter buttons displaying real-time pass/fail metrics (e.g., `practice-app: 3P / 2F`).
   - Expanded row view featuring:
     - Click-to-zoom failure screenshot preview with modal lightbox.
     - Native HTML5 `<video controls>` player for Playwright video replays.
     - Claude AI classification badges and formatted self-healing recommendations.

---

## 6. Week 3 Roadmap: ADDIE Arcade & k6 Load Testing

During Week 3, the platform expands from functional and AI triage into high-concurrency load testing:
1. **k6 Scenario Harness**: Integration of k6 scripts modeling virtual user ramping and steady-state load against ADDIE Arcade and Prism flows.
2. **Threshold Audits**: Enforce SLA thresholds (e.g., p95 < 800ms, error rate < 1.0%).
3. **Unified Results Dashboard**: Surface k6 metrics from `load_test_runs` alongside functional test results.

---

## 7. Core Gaps & Generic Architectural Decisions

As Mediant Labs expands coverage to complex enterprise platforms (such as Prism with Staff and Candidate portals, or ADDIE with multi-tier roles), the generic `core/` framework was upgraded to address key enterprise testing gaps while strictly maintaining 100% decoupling (zero app names inside `core/`) and backward compatibility with single-user apps like `practice-app`.

### 7.1 Multi-Portal Routing Support (`portals` & `getPortalUrl`)
- **Gap Identified:** Enterprise web applications often host distinct functional portals (e.g., `staff`, `candidate`, `admin`) on distinct paths or subdomains rather than a single `loginPath`. Previously, tests had to manually assemble portal URLs or duplicate base URL logic.
- **Architectural Solution:**
  - `AppConfig` now supports an optional `portals?: Record<string, string>` map alongside `baseUrl` and `loginPath`.
  - Added helper `getPortalUrl(config, portalKey)` in `core/config-loader.ts`. If `portalKey` matches an entry in `config.portals`, it returns the absolute or relative path; if omitted or not found, it falls back to `config.loginPath` or `config.baseUrl`.
  - Page Objects and test specs never concatenate URLs or manage routing logic manually.

### 7.2 Multi-Role Credential Resolution (`getUserCredentials`)
- **Gap Identified:** Realistic enterprise tests require role switching (e.g., a Staff recruiter creates a requisition, then a Candidate logs in to apply). Storing single passwords under `<APP_NAME>_PASSWORD` precluded role-specific credentials and custom secret mapping.
- **Architectural Solution:**
  - Extended user profile configuration in `apps/<app>/config/<env>.json` to allow per-user `role`, `portal`, `passwordEnv`, and `otpEnv` keys.
  - Added helper `getUserCredentials(config, userKey)` in `core/config-loader.ts` returning `{ username, password, otp?, role?, portal? }`.
  - Password resolution dynamically checks `process.env[user.passwordEnv]` first; if not specified, it falls back to the existing `<NORMALIZED_APP_NAME>_PASSWORD` convention, guaranteeing 100% backward compatibility for existing single-user suites.
  - OTP/TOTP resolution dynamically reads `process.env[user.otpEnv]` and retains the code strictly in memory.

### 7.3 Optional 2FA/OTP Authentication Step in Core Login
- **Gap Identified:** Staging environments for enterprise systems frequently enforce 2FA (email OTP or static TOTP code). Previously, `core/helpers/login.ts` only filled username and password before clicking submit.
- **Architectural Solution:**
  - Extended `core/helpers/login.ts` and `BasePage.login()` with generic optional parameters: `otpCode`, `otpSelector`, and `otpSubmitSelector`.
  - Execution is conditional: if and only if `otpCode` and `otpSelector` are provided, the helper fills the OTP input and clicks the OTP submission button.
  - Utilizes Playwright's native auto-waiting (`waitFor({ state: 'visible' })`) without hardcoded sleeps (`waitForTimeout` is forbidden).
  - Standard single-factor login flows (such as `practice-app`) skip the OTP branch entirely with zero regression risk.

### 7.4 Hardened Sensitive Data Scrubbing (`scrubSensitiveData`)
- **Gap Identified:** Multi-role passwords, staging API keys, and OTP codes must never leak into stack traces, logs, or external AI prompts transmitted to Claude during test generation or failure triage.
- **Architectural Solution:**
  - `scrubSensitiveData()` in `ai/generator.ts` (shared by `ai/triage.ts`) dynamically inspects all keys in `process.env` matching `PASSWORD`, `OTP`, `TOTP`, `SECRET`, `TOKEN`, or `API_KEY`. Non-empty values (length >= 4) are automatically extracted and redacted to `[REDACTED_ENV_SECRET]`.
  - Added regex patterns targeting inline OTP/TOTP tokens, bearer tokens, and generic password parameters.
  - Provides a centralized zero-leak barrier across all LLM interactions and triage logs.

### 7.5 Core Login Button & Selector Compatibility (`loginButton` vs `submitButton`)
- **Gap Identified:** During Prism onboarding, `staging.json` configured `submitButton` (matching modern form semantic conventions), while `core/helpers/login.ts` strictly required `loginButton`, and `docs/new-app-guide.md` contained a typo calling `this.login()` with separate credentials parameters rather than a single `LoginCredentials` object.
- **Architectural Solution:**
  - Updated `LoginSelectors` interface in `core/helpers/login.ts` to make `loginButton` optional and add `submitButton?: string`.
  - Added generic fallback locator `selectors.loginButton || selectors.submitButton || 'button[type="submit"]'` in `login()`.
  - Fixed `docs/new-app-guide.md` Page Object example to pass `{ username: creds.username, password: creds.password, otp: creds.otp }` directly into `this.login()`.

### 7.6 Known Staging RBAC Discrepancies (Findings Note)
- **Item Health (`/dashboard/item-health`):** On Prism staging, the Item Health reliability analytics dashboard is accessible to `admin`, `lead`, `seniorAssessor`, and `assessor` roles, but is excluded from `itemBankManager` navigation (which is constrained to `/dashboard/items`, `/dashboard/portfolio`, and `/dashboard/content-review`). Tests must respect this boundary and assert Item Health accessibility only on eligible reviewer/lead roles.
- **Data-Rights Queue (`/dashboard/data-rights`):** On Prism staging, the Data-Rights Queue and Audit Log compliance ledgers are strictly restricted to the `admin` identity (`qa-admin@example.com`). `lead` accounts (`qa-lead@example.com`) are intentionally excluded from `/dashboard/data-rights` and `/dashboard/audit-log`. Test suites must not assert Lead access to these compliance ledgers.

