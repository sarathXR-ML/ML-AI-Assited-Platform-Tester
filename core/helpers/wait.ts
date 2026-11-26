import { Page } from '@playwright/test';

/**
 * Reusable wait helpers for Playwright tests, ensuring no hardcoded sleep() calls.
 */

export interface WaitOptions {
    timeout?: number;
    state?: 'attached' | 'detached' | 'visible' | 'hidden';
}

/**
 * Waits for a specific selector to achieve the desired state.
 */
export async function waitForElement(
    page: Page,
    selector: string,
    options?: WaitOptions
): Promise<void> {
    await page.locator(selector).waitFor({
        state: options?.state ?? 'visible',
        timeout: options?.timeout,
    });
}

/**
 * Waits until the page navigates to a specific URL pattern.
 */
export async function waitForUrl(
    page: Page,
    urlOrRegex: string | RegExp,
    options?: { timeout?: number }
): Promise<void> {
    await page.waitForURL(urlOrRegex, { timeout: options?.timeout });
}

/**
 * Waits for network idle state (useful for single-page applications completing data fetch).
 */
export async function waitForNetworkIdle(
    page: Page,
    options?: { timeout?: number }
): Promise<void> {
    await page.waitForLoadState('networkidle', { timeout: options?.timeout });
}
