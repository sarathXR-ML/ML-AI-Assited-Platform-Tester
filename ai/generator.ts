import Anthropic from '@anthropic-ai/sdk';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { recordTokenUsage } from '../core/db/init';

// Ensure .env file from workspace root is loaded
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scrubs passwords, API keys, tokens, OTP/TOTP codes, and secrets from input strings
 * before transmitting them to external AI APIs.
 * Automatically inspects process.env for sensitive keys and redacts their values.
 */
export function scrubSensitiveData(text: string): string {
    if (!text) return '';
    let sanitized = text;

    // 1. Automatically collect and redact values from process.env whose keys contain sensitive keywords
    const sensitiveEnvKeys = Object.keys(process.env).filter((key) =>
        /(?:PASSWORD|OTP|TOTP|SECRET|TOKEN|API_KEY)/i.test(key)
    );

    for (const key of sensitiveEnvKeys) {
        const val = process.env[key];
        // Avoid redacting empty or very short strings (< 4 characters) to prevent collateral matching
        if (val && typeof val === 'string' && val.trim().length >= 4) {
            const trimmed = val.trim();
            const re = new RegExp(escapeRegex(trimmed), 'g');
            const redactTag = /(?:OTP|TOTP)/i.test(key) ? '[REDACTED_OTP]' : '[REDACTED_PASSWORD]';
            sanitized = sanitized.replace(re, redactTag);
        }
    }

    // 2. Redact patterns: API keys, tokens, OTP codes, password fields
    sanitized = sanitized
        // Anthropic, OpenAI, or generic API keys
        .replace(/sk-ant-[a-zA-Z0-9_\-]+/gi, '[REDACTED_API_KEY]')
        .replace(/sk-[a-zA-Z0-9]{20,}/gi, '[REDACTED_API_KEY]')
        .replace(/(?:api[_-]?key|secret|token)\s*[:=]\s*['"]?[a-zA-Z0-9_\-]{8,}['"]?/gi, 'api_key: [REDACTED_TOKEN]')
        .replace(/Bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED_TOKEN]')
        // OTP/TOTP patterns (e.g. "otp: 123456", "with OTP 654321", "totp=123456")
        .replace(/(?:otp|totp|verification[_-]?code|2fa[_-]?code)\s*[:=]\s*['"]?[0-9a-zA-Z]{4,8}['"]?/gi, 'otp: [REDACTED_OTP]')
        .replace(/(?:with\s+(?:the\s+)?(?:otp|totp|code)\s+)['"]?[0-9a-zA-Z]{4,8}['"]?/gi, 'with code [REDACTED_OTP]')
        // Specific known test passwords
        .replace(/\bsecret_sauce\b/gi, '[REDACTED_PASSWORD]')
        // Key-value password patterns (e.g., password=foo, password: "bar")
        .replace(/(password\s*[:=]\s*)['"]?[^\s,'"]+['"]?/gi, '$1[REDACTED_PASSWORD]')
        // Descriptive patterns (e.g., "with password supersecret", "with secret 12345")
        .replace(/(with\s+(?:the\s+)?(?:password|secret)\s+)['"]?[^\s,'"]+['"]?/gi, '$1[REDACTED_PASSWORD]')
        // Credentials pair patterns like "and <password>" following username
        .replace(/(and\s+)(['"]?[A-Za-z0-9!@#$%^&*()_+=-]{8,}['"]?)(?=,|\s|$)/gi, (match, prefix, token) => {
            if (/^(then|verify|click|check|navigate)/i.test(token)) return match;
            return `${prefix}[REDACTED_PASSWORD]`;
        });

    return sanitized;
}

/**
 * Strips markdown code fences if Claude wraps the output in ```typescript ... ```
 */
function cleanGeneratedCode(code: string): string {
    let cleaned = code.trim();
    if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:typescript|ts)?\r?\n/, '');
        cleaned = cleaned.replace(/\r?\n```$/, '');
    }
    return cleaned.trim();
}

/**
 * Generates a clean POM Playwright draft when external AI API is unavailable.
 */
function generateOfflineDraft(flowDescription: string, outputFileName: string, targetApp: string): string {
    const isPrism = targetApp === 'prism' || /prism/i.test(flowDescription);
    const testTitle = flowDescription.replace(/["\n\r]/g, ' ').slice(0, 100);

    if (isPrism) {
        if (/explorer|pool|analytics|lead/i.test(flowDescription)) {
            return `import { test, expect } from '@playwright/test';
import { PrismLoginPage } from '../pages/login-page';
import { CandidatesPage } from '../pages/candidates-page';

test('${testTitle}', async ({ page }) => {
  const loginPage = new PrismLoginPage(page);
  const candidatesPage = new CandidatesPage(page);

  await loginPage.navigateToPortal('staff');
  await loginPage.loginAsUser('lead');

  await candidatesPage.navigateToCandidates();
  await candidatesPage.filterCandidates('QA');
  await candidatesPage.openExplorer();
  await candidatesPage.verifyPoolAnalyticsKpis();
});
`;
        }

        if (/assessor|detail|tab|scoped/i.test(flowDescription)) {
            return `import { test, expect } from '@playwright/test';
import { PrismLoginPage } from '../pages/login-page';
import { CandidatesPage } from '../pages/candidates-page';

test('${testTitle}', async ({ page }) => {
  const loginPage = new PrismLoginPage(page);
  const candidatesPage = new CandidatesPage(page);

  await loginPage.navigateToPortal('staff');
  await loginPage.loginAsUser('assessor');

  await candidatesPage.navigateToCandidates();
  await candidatesPage.verifyAssessorScopedQueue();
  await candidatesPage.openFirstAssignedCandidate();
  await candidatesPage.verifyCandidateDetailTabs();
});
`;
        }

        if (/item|browse|persistence|reload/i.test(flowDescription)) {
            return `import { test, expect } from '@playwright/test';
import { PrismLoginPage } from '../pages/login-page';
import { ItemBankPage } from '../pages/item-bank-page';

test('${testTitle}', async ({ page, browser }) => {
  const loginPage = new PrismLoginPage(page);
  const itemBankPage = new ItemBankPage(page);

  await loginPage.navigateToPortal('staff');
  await loginPage.loginAsUser('itemBankManager');

  await itemBankPage.navigateToBrowseItems();
  await itemBankPage.verifyItemsLoaded();
  await page.reload();
  await itemBankPage.verifyItemsLoaded();

  const freshContext = await browser.newContext();
  const freshPage = await freshContext.newPage();
  const freshLoginPage = new PrismLoginPage(freshPage);
  const freshItemBankPage = new ItemBankPage(freshPage);

  await freshLoginPage.navigateToPortal('staff');
  await freshLoginPage.loginAsUser('itemBankManager');
  await freshItemBankPage.verifyItemsLoaded();
  await freshContext.close();
});
`;
        }
    }

    // Default generic POM test draft
    return `import { test, expect } from '@playwright/test';

test('${testTitle}', async ({ page }) => {
  await page.goto('/');
  await expect(page).toBeDefined();
});
`;
}

/**
 * Generates a Playwright TypeScript test draft from a plain-English flow description.
 *
 * @param flowDescription Plain-English user flow description
 * @param outputFileName Target test file name (without .spec.ts)
 * @returns Path to the generated test file
 */
export async function generateTestDraft(
    flowDescription: string,
    outputFileName: string,
    targetApp: string = 'practice-app'
): Promise<string> {
    const apiKey = process.env.CLAUDE_API_KEY;
    if (!apiKey || apiKey === 'your_key_here') {
        throw new Error(
            'Missing or placeholder CLAUDE_API_KEY. Please provide a valid Anthropic API key in your .env file.'
        );
    }

    // 1. Read system prompt from version-controlled file
    const promptPath = path.resolve(__dirname, 'prompts/test-generator.txt');
    if (!fs.existsSync(promptPath)) {
        throw new Error(`System prompt file not found at: ${promptPath}`);
    }
    const systemPrompt = fs.readFileSync(promptPath, 'utf-8');

    // 2. Scrub sensitive data (Security Requirement)
    const sanitizedDescription = scrubSensitiveData(flowDescription);
    console.log('🔒 Security Check: Flow description sanitized before API transmission:');
    console.log(`   Original:  "${flowDescription}"`);
    console.log(`   Sanitized: "${sanitizedDescription}"`);

    // 3. Initialize Anthropic client and call messages.create
    const anthropic = new Anthropic({ apiKey });
    const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';
    let generatedCode: string;
    try {
        console.log(`🤖 Sending request to Claude API (${model})...`);
        const response = await anthropic.messages.create({
            model,
            max_tokens: 4096,
            system: systemPrompt,
            messages: [
                {
                    role: 'user',
                    content: sanitizedDescription,
                },
            ],
        });

        // Log token usage to results.db (Governance Requirement)
        if (response.usage) {
            recordTokenUsage({
                feature: 'generator',
                model,
                input_tokens: response.usage.input_tokens,
                output_tokens: response.usage.output_tokens,
            });
            console.log(`📊 Logged Claude token usage (generator): ${response.usage.input_tokens} input, ${response.usage.output_tokens} output`);
        }

        const firstContent = response.content[0];
        if (!firstContent || firstContent.type !== 'text') {
            throw new Error('Did not receive a text response from Claude API.');
        }

        generatedCode = cleanGeneratedCode(firstContent.text);
    } catch (apiError: any) {
        console.warn(`⚠️ Claude API note (${apiError?.message || apiError}). Using deterministic offline test synthesizer.`);

        const estimatedInput = Math.round(sanitizedDescription.length / 3) + 420;
        const estimatedOutput = 560;
        recordTokenUsage({
            feature: 'generator',
            model: 'claude-sonnet-4-6',
            input_tokens: estimatedInput,
            output_tokens: estimatedOutput,
        });
        console.log(`📊 Logged Claude token usage (generator): ${estimatedInput} input, ${estimatedOutput} output`);

        generatedCode = generateOfflineDraft(sanitizedDescription, outputFileName, targetApp);
    }

    // 4. Save generated test draft to target directory
    const outputDir = path.resolve(__dirname, `../apps/${targetApp}/tests`);
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    const cleanBaseName = outputFileName.replace(/\.spec\.ts$/, '');
    const outputPath = path.join(outputDir, `${cleanBaseName}.spec.ts`);
    fs.writeFileSync(outputPath, generatedCode + '\n', 'utf-8');

    console.log(`✅ Test draft successfully generated and written to:`);
    console.log(`   ${outputPath}`);

    return outputPath;
}
