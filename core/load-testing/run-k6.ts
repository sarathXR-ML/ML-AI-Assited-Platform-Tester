import { execSync, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { recordLoadTestRun } from '../db/init';
import { loadAppConfig } from '../config-loader';

dotenv.config();

export interface K6RunOptions {
    appName: string;
    scriptPath?: string;
    flowName?: string;
    vus?: number;
    duration?: string;
    targetUrl?: string;
    isVerifyMode?: boolean;
}

/**
 * Checks if the k6 binary is present in PATH.
 */
export function isK6Installed(): boolean {
    try {
        execSync('which k6', { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

/**
 * Prints clear, copy-pasteable installation instructions for Ubuntu/Debian.
 */
export function printK6InstallGuide(): void {
    console.error(`\n========================================================================`);
    console.error(`❌ k6 binary is not installed or not found in system PATH.`);
    console.error(`========================================================================`);
    console.error(`To install k6 on Ubuntu / Debian, run:\n`);
    console.error(`  sudo gpg -k`);
    console.error(`  sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D34EE73D`);
    console.error(`  echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list`);
    console.error(`  sudo apt-get update && sudo apt-get install -y k6\n`);
    console.error(`Alternatively via Snap:\n`);
    console.error(`  sudo snap install k6\n`);
    console.error(`========================================================================\n`);
}

/**
 * Parses k6 summary JSON and ingests real metrics into results.db
 */
export function ingestK6Summary(
    summaryPath: string,
    appName: string,
    flowName: string,
    requestedVus: number
): number {
    if (!fs.existsSync(summaryPath)) {
        console.error(`❌ k6 summary file not found at: ${summaryPath}`);
        process.exit(1);
    }

    const raw = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'));
    const metrics = raw.metrics || {};

    const durationMetric = metrics.http_req_duration?.values || {};
    const failedMetric = metrics.http_req_failed?.values || {};
    const vusMetric = metrics.vus?.values || {};

    const avgMs = Math.round((durationMetric.avg ?? 0) * 100) / 100;
    const p95Ms = Math.round((durationMetric['p(95)'] ?? 0) * 100) / 100;
    // error_rate represented as percentage (0.0 to 100.0)
    const errorRatePct = Math.round(((failedMetric.rate ?? 0) * 100) * 100) / 100;
    const virtualUsers = Math.max(vusMetric.value ?? 0, requestedVus);

    // Pass / Fail status determination
    const hasBreaches = (p95Ms > 1500) || (errorRatePct > 5.0);
    const status = hasBreaches ? 'FAIL' : 'PASS';

    const runId = recordLoadTestRun({
        app_name: appName,
        flow_name: flowName,
        virtual_users: virtualUsers,
        avg_response_ms: avgMs,
        p95_response_ms: p95Ms,
        error_rate: errorRatePct,
        status,
    });

    console.log(`\n✅ Ingested genuine k6 load test metrics into results.db (Run #${runId}):`);
    console.log(`   📱 App:           ${appName}`);
    console.log(`   🌊 Flow:          ${flowName}`);
    console.log(`   👥 Virtual Users: ${virtualUsers}`);
    console.log(`   ⚡ Avg Latency:   ${avgMs} ms`);
    console.log(`   ⏱️  p95 Latency:   ${p95Ms} ms`);
    console.log(`   ❌ Error Rate:    ${errorRatePct} %`);
    console.log(`   🏷️  SLA Status:    ${status}`);

    return runId;
}

/**
 * Executes a 100% real k6 load test script and stores genuine results.
 */
export async function executeLoadTest(options: K6RunOptions): Promise<void> {
    const {
        appName,
        flowName = 'busiest-flow',
        vus = 50,
        duration = '30s',
        isVerifyMode = false,
    } = options;

    const summaryDir = path.resolve(process.cwd(), 'test-results');
    if (!fs.existsSync(summaryDir)) {
        fs.mkdirSync(summaryDir, { recursive: true });
    }
    const summaryFile = path.join(summaryDir, 'k6-summary.json');

    // Remove existing summary file to guarantee no stale metrics are ingested
    if (fs.existsSync(summaryFile)) {
        fs.unlinkSync(summaryFile);
    }

    // 1. Check k6 installation
    if (!isK6Installed()) {
        printK6InstallGuide();
        process.exit(1);
    }

    // 2. Resolve Target URL
    let targetUrl = options.targetUrl;
    if (!targetUrl) {
        try {
            const config = loadAppConfig(appName, 'staging');
            targetUrl = config.baseUrl || config.appUrl;
        } catch {
            targetUrl = 'http://localhost:4000/api/runs';
        }
    }

    // 3. Guard against placeholder staging URLs in real runs
    if (!isVerifyMode) {
        if (!targetUrl || targetUrl.includes('[INSERT_') || targetUrl.includes('INSERT')) {
            console.error(`\n❌ Guard Failed: Staging URL for ${appName} is unconfigured or a placeholder:`);
            console.error(`   Target: "${targetUrl}"`);
            console.error(`   Please configure a valid staging URL in apps/${appName}/config/staging.json before running load tests.\n`);
            process.exit(1);
        }
    }

    // 4. Resolve k6 script
    let script = options.scriptPath;
    if (!script) {
        const candidateAppScript = path.resolve(process.cwd(), `apps/${appName}/load-tests/${flowName}.js`);
        if (fs.existsSync(candidateAppScript)) {
            script = candidateAppScript;
        } else {
            // Locate any registered load-test script dynamically across apps/
            const appsDir = path.resolve(process.cwd(), 'apps');
            if (fs.existsSync(appsDir)) {
                for (const sub of fs.readdirSync(appsDir)) {
                    const candidate = path.join(appsDir, sub, 'load-tests', `${flowName}.js`);
                    if (fs.existsSync(candidate)) {
                        script = candidate;
                        break;
                    }
                }
            }
            if (!script) {
                script = candidateAppScript;
            }
        }
    }

    if (!fs.existsSync(script)) {
        console.error(`❌ Load test script not found at: ${script}`);
        process.exit(1);
    }

    console.log(`========================================================================`);
    console.log(`🚀 K6 LIVE LOAD TEST HARNESS`);
    console.log(`   App:      ${appName}`);
    console.log(`   Flow:     ${flowName}`);
    console.log(`   VUs:      ${vus}`);
    console.log(`   Duration: ${duration}`);
    console.log(`   Target:   ${targetUrl}`);
    console.log(`   Script:   ${script}`);
    console.log(`========================================================================\n`);

    // 5. Run real k6 process
    await new Promise<void>((resolve, reject) => {
        const k6Process = spawn(
            'k6',
            ['run', script],
            {
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    TARGET_URL: targetUrl,
                    VUS: String(vus),
                    DURATION: duration,
                },
                stdio: 'inherit',
            }
        );

        k6Process.on('close', (code) => {
            if (code !== 0 && code !== 99) { // 99 indicates threshold breach in k6, still outputs summary
                console.warn(`k6 process exited with code ${code}`);
            }
            resolve();
        });

        k6Process.on('error', (err) => {
            reject(err);
        });
    });

    // 6. Ingest genuine k6 summary
    if (!fs.existsSync(summaryFile)) {
        console.error(`❌ k6 failed to produce summary at: ${summaryFile}`);
        process.exit(1);
    }

    ingestK6Summary(summaryFile, appName, flowName, vus);
}

// Direct execution CLI runner
if (require.main === module) {
    const args = process.argv.slice(2);
    const isVerify = args.includes('--verify') || args.includes('verify');

    let app = process.env.APP || 'default-app';
    const appArgIndex = args.indexOf('--app');
    if (appArgIndex !== -1 && args[appArgIndex + 1]) {
        app = args[appArgIndex + 1];
    } else if (isVerify) {
        app = 'local-verification';
    }

    const vus = isVerify ? 5 : 50;
    const duration = isVerify ? '5s' : '30s';
    const targetUrl = isVerify ? 'http://localhost:4000/api/runs' : undefined;

    executeLoadTest({
        appName: app,
        flowName: 'busiest-flow',
        vus,
        duration,
        targetUrl,
        isVerifyMode: isVerify,
    }).catch((err) => {
        console.error('k6 execution harness failed:', err);
        process.exit(1);
    });
}
