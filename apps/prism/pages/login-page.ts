import { Page, expect } from '@playwright/test';
import { BasePage } from '../../../core/base-page';
import { loadAppConfig, getUserCredentials, getPortalUrl } from '../../../core/config-loader';

export class PrismLoginPage extends BasePage {
  public config = loadAppConfig('prism', 'staging');

  constructor(page: Page) {
    super(page);
  }

  /**
   * Navigates to a specific portal ('staff' -> /dashboard/login, 'candidate' -> /portal/login)
   */
  async navigateToPortal(portalKey: 'staff' | 'candidate'): Promise<void> {
    const portalPath = getPortalUrl(this.config, portalKey);
    const fullUrl = portalPath.startsWith('http')
      ? portalPath
      : `${this.config.baseUrl}${portalPath}`;
    await this.navigate(fullUrl);
    await this.dismissCookieBanner();
  }

  /**
   * Dismisses cookie consent banner if present on staging
   */
  async dismissCookieBanner(): Promise<void> {
    try {
      const bannerBtn = this.page.locator(this.config.selectors.cookieAccept);
      if (await bannerBtn.isVisible({ timeout: 1500 })) {
        await bannerBtn.click();
      }
    } catch {
      // Banner not displayed or already dismissed
    }
  }

  /**
   * Verifies the core login form inputs and submit button are visible
   */
  async verifyLoginFormVisible(): Promise<void> {
    const sel = this.config.selectors;
    await expect(this.page.locator(sel.emailInput)).toBeVisible();
    await expect(this.page.locator(sel.passwordInput)).toBeVisible();
    await expect(this.page.locator(sel.submitButton)).toBeVisible();
  }

  /**
   * Performs multi-step login flow using generic core helper with optional 2FA/OTP support
   */
  async loginAsUser(userKey: string, options?: { trustDevice?: boolean }): Promise<void> {
    const creds = getUserCredentials(this.config, userKey);
    const sel = this.config.selectors;

    await this.dismissCookieBanner();

    const portalKey = creds.portal === 'candidate' ? 'candidate' : 'staff';
    const isCandidate = portalKey === 'candidate';
    const otpInputSelector = isCandidate ? sel.otpInput : sel.totpInput;
    const otpSubmitSelector = isCandidate ? sel.otpSubmitButton : sel.totpSubmitButton;

    // Use core BasePage.login with optional 2FA/OTP support
    await this.login(
      this.page.url(),
      {
        username: creds.username,
        password: creds.password,
        otp: creds.otp,
      },
      {
        usernameInput: sel.emailInput,
        passwordInput: sel.passwordInput,
        submitButton: sel.submitButton,
      },
      creds.otp ? {
        otpCode: creds.otp,
        otpSelector: otpInputSelector,
        otpSubmitSelector: otpSubmitSelector,
      } : undefined
    );

    // If trustDevice is specified and checkbox is present before submit
    if (options?.trustDevice && sel.trustDeviceCheckbox) {
      try {
        const checkbox = this.page.locator(sel.trustDeviceCheckbox);
        if (await checkbox.isVisible({ timeout: 1000 })) {
          await checkbox.check();
        }
      } catch {
        // Checkbox step skipped or not present
      }
    }
  }

  /**
   * Submits custom credentials to test validation behavior
   */
  async submitCredentials(email: string, pass: string): Promise<void> {
    const sel = this.config.selectors;
    await this.dismissCookieBanner();
    await this.page.locator(sel.emailInput).fill(email);
    await this.page.locator(sel.passwordInput).fill(pass);
    await this.page.locator(sel.submitButton).click();
  }

  /**
   * Submits 6-digit TOTP / OTP code on the second step
   */
  async submitOtp(code: string, trustDevice: boolean = false): Promise<void> {
    const sel = this.config.selectors;
    const otpLocator = this.page.locator(`${sel.totpInput}, ${sel.otpInput}`).first();
    await otpLocator.waitFor({ state: 'visible' });
    await otpLocator.fill(code);

    if (trustDevice && sel.trustDeviceCheckbox) {
      const checkbox = this.page.locator(sel.trustDeviceCheckbox);
      if (await checkbox.isVisible({ timeout: 1000 })) {
        await checkbox.check();
      }
    }

    const submitBtn = this.page.locator(sel.submitButton);
    await submitBtn.click();
  }

  /**
   * Verifies presence of validation or auth error message
   */
  async verifyErrorMessageVisible(): Promise<void> {
    const errorLocator = this.page.locator(this.config.selectors.alertError);
    await expect(errorLocator.first()).toBeVisible({ timeout: 5000 });
  }

  /**
   * Verifies Staff dashboard navigation
   */
  async verifyStaffDashboardVisible(): Promise<void> {
    await expect(this.page).toHaveURL(/.*dashboard/);
  }

  /**
   * Verifies Candidate portal navigation
   */
  async verifyCandidatePortalVisible(): Promise<void> {
    await expect(this.page).toHaveURL(/.*portal/);
  }
}
