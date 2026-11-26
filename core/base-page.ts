import { Page } from '@playwright/test';
import { login, LoginCredentials, LoginSelectors, OtpOptions } from './helpers/login';
import { waitForElement, waitForUrl, waitForNetworkIdle, WaitOptions } from './helpers/wait';
import { captureScreenshot, ScreenshotOptions } from './helpers/screenshot';

/**
 * BasePage provides reusable navigation, waiting, screenshot, and login helpers
 * across all applications. It strictly contains zero app-specific code.
 */
export class BasePage {
    readonly page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    async navigate(url: string): Promise<void> {
        await this.page.goto(url);
    }

    async waitForElement(selector: string, options?: WaitOptions): Promise<void> {
        await waitForElement(this.page, selector, options);
    }

    async waitForUrl(urlOrRegex: string | RegExp, options?: { timeout?: number }): Promise<void> {
        await waitForUrl(this.page, urlOrRegex, options);
    }

    async waitForNetworkIdle(options?: { timeout?: number }): Promise<void> {
        await waitForNetworkIdle(this.page, options);
    }

    async captureScreenshot(stepName: string, options?: ScreenshotOptions): Promise<string> {
        return await captureScreenshot(this.page, stepName, options);
    }

    async login(
        url: string,
        credentials: LoginCredentials,
        selectors: LoginSelectors,
        otpOptions?: OtpOptions
    ): Promise<void> {
        await login(this.page, url, credentials, selectors, otpOptions);
    }
}