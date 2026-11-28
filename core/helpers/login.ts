import { Page } from '@playwright/test';

export interface LoginCredentials {
    username: string;
    password: string;
    otp?: string;
}

export interface LoginSelectors {
    usernameInput: string;
    passwordInput: string;
    loginButton?: string;
    submitButton?: string;
    otpSelector?: string;
    otpInput?: string;
    otpSubmitSelector?: string;
    otpSubmitButton?: string;
    [key: string]: string | undefined;
}

export interface OtpOptions {
    otpCode?: string;
    otpSelector?: string;
    otpSubmitSelector?: string;
}

/**
 * Generic login helper function driven purely by parameters.
 * Navigates to the specified URL, fills credentials, clicks login,
 * and executes an optional 2FA/OTP entry step when credentials and selectors are provided.
 * Uses Playwright's built-in auto-waiting (zero fixed sleep/waitForTimeout calls).
 */
export async function login(
    page: Page,
    url: string,
    credentials: LoginCredentials,
    selectors: LoginSelectors,
    otpOptions?: OtpOptions
): Promise<void> {
    await page.goto(url);
    await page.locator(selectors.usernameInput).fill(credentials.username);
    await page.locator(selectors.passwordInput).fill(credentials.password);
    const loginBtnSelector = selectors.loginButton || selectors.submitButton || 'button[type="submit"]';
    await page.locator(loginBtnSelector).click();

    // Optional multi-step authentication (2FA / OTP)
    const code = otpOptions?.otpCode || credentials.otp;
    const inputSelector = otpOptions?.otpSelector || selectors.otpSelector || selectors.otpInput;
    const submitSelector = otpOptions?.otpSubmitSelector || selectors.otpSubmitSelector || selectors.otpSubmitButton;

    if (code && inputSelector) {
        const otpLocator = page.locator(inputSelector);
        await otpLocator.waitFor({ state: 'visible' });
        await otpLocator.fill(code);

        if (submitSelector) {
            await page.locator(submitSelector).click();
        } else {
            await otpLocator.press('Enter');
        }
    }
}
