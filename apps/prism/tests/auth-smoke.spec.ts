import { test, expect } from '@playwright/test';
import { PrismLoginPage } from '../pages/login-page';
import { NavigationPage } from '../pages/navigation-page';

test.describe('Prism Phase 1 Read-Only Auth & Role-Landing Smoke Suite', () => {
  test('1. Admin 2FA Login: admin signs in at /dashboard/login with password + TOTP and lands on Staff Home workbench with full navigation including Audit Log', async ({ page }) => {
    const loginPage = new PrismLoginPage(page);
    const navPage = new NavigationPage(page);

    await loginPage.navigateToPortal('staff');
    await expect(page).toHaveURL(/.*dashboard\/login/);
    await loginPage.verifyLoginFormVisible();

    await loginPage.loginAsUser('admin');
    await loginPage.verifyStaffDashboardVisible();
    await navPage.verifyAdminNavigation();
  });

  test('2. Item-Bank Manager Role Landing & RBAC Boundary: itemBankManager signs in at /dashboard/login with password + TOTP, lands on Browse Items, and has no Candidates navigation access', async ({ page }) => {
    const loginPage = new PrismLoginPage(page);
    const navPage = new NavigationPage(page);

    await loginPage.navigateToPortal('staff');
    await expect(page).toHaveURL(/.*dashboard\/login/);
    await loginPage.verifyLoginFormVisible();

    await loginPage.loginAsUser('itemBankManager');
    await navPage.verifyItemBankManagerNavigation();
  });

  test('3. Candidate OTP Login & Privacy Invariant: candidate1 signs in at /portal/login with password + OTP, lands on Candidate journey/status portal, and does not expose internal raw scores or CES values', async ({ page }) => {
    const loginPage = new PrismLoginPage(page);
    const navPage = new NavigationPage(page);

    await loginPage.navigateToPortal('candidate');
    await expect(page).toHaveURL(/.*portal\/login/);
    await loginPage.verifyLoginFormVisible();

    await loginPage.loginAsUser('candidate1');
    await loginPage.verifyCandidatePortalVisible();
    await navPage.verifyCandidatePrivacyInvariant();
  });
});
