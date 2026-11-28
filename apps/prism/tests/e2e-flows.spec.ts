import { test, expect } from '@playwright/test';
import { PrismLoginPage } from '../pages/login-page';
import { NavigationPage } from '../pages/navigation-page';
import { CandidatesPage } from '../pages/candidates-page';
import { ItemBankPage } from '../pages/item-bank-page';
import { CandidatePortalPage } from '../pages/candidate-portal-page';
import { loadAppConfig } from '../../../core/config-loader';

test.describe('Prism Phase 2 Full E2E Suite: Multi-Role Flows, Persistence & Data Rights', () => {
  const config = loadAppConfig('prism', 'staging');

  test('4. Cross-Role RBAC & Segregation-of-Duties Matrix: Lead, Senior Assessor & Assessor boundaries', async ({ browser }) => {
    // 4.1 Lead: Can access Candidates, Content Review, and JD Frameworks, blocked from Audit Log
    const leadCtx = await browser.newContext();
    const leadPage = await leadCtx.newPage();
    const leadLogin = new PrismLoginPage(leadPage);
    const leadNav = new NavigationPage(leadPage);
    await leadLogin.navigateToPortal('staff');
    await leadLogin.loginAsUser('lead');
    await leadNav.verifyLeadNavigation();
    await leadCtx.close();

    // 4.2 Senior Assessor: Can access Candidates and Users, blocked from Browse Items and Audit Log
    const saCtx = await browser.newContext();
    const saPage = await saCtx.newPage();
    const saLogin = new PrismLoginPage(saPage);
    const saNav = new NavigationPage(saPage);
    await saLogin.navigateToPortal('staff');
    await saLogin.loginAsUser('seniorAssessor');
    await saNav.verifySeniorAssessorNavigation();
    await saCtx.close();

    // 4.3 Assessor RBAC: Scoped queue accessible (200), global candidates forbidden (403)
    const aCtx = await browser.newContext();
    const aPage = await aCtx.newPage();
    const aLogin = new PrismLoginPage(aPage);
    await aLogin.navigateToPortal('staff');
    await aLogin.loginAsUser('assessor');

    const globalRes = await aPage.request.get(`${config.baseUrl}/api/candidates`, {
      headers: { Origin: config.baseUrl, Referer: `${config.baseUrl}/dashboard/` },
    });
    expect(globalRes.status()).toBe(403);

    const scopedRes = await aPage.request.get(`${config.baseUrl}/api/candidates/mine`, {
      headers: { Origin: config.baseUrl, Referer: `${config.baseUrl}/dashboard/` },
    });
    expect(scopedRes.status()).toBe(200);
    const assignedData = await scopedRes.json();
    expect(Array.isArray(assignedData)).toBe(true);
    expect(assignedData.length).toBeGreaterThan(0);
    await aCtx.close();
  });

  test('5. Assessor Scoped Queue & Candidate Detail Tabs: assigned queue, profile, scoring, and responses', async ({ page }) => {
    const loginPage = new PrismLoginPage(page);
    const candidatesPage = new CandidatesPage(page);

    await loginPage.navigateToPortal('staff');
    await loginPage.loginAsUser('assessor');

    await candidatesPage.navigateToCandidates();
    await candidatesPage.verifyAssessorScopedQueue(1);

    await candidatesPage.openFirstCandidateDetail();
    await candidatesPage.verifyCandidateDetailTabs();
  });

  test('6. Candidates Filtering, Explorer & Pool Analytics (Lead): roster filter, pool explorer and KPI analytics', async ({ page }) => {
    const loginPage = new PrismLoginPage(page);
    const candidatesPage = new CandidatesPage(page);

    await loginPage.navigateToPortal('staff');
    await loginPage.loginAsUser('lead');

    await candidatesPage.navigateToCandidates();
    await candidatesPage.verifyCandidatesRosterLoaded();
    await candidatesPage.filterByStatus('Sourced');

    await candidatesPage.openExplorer();
    await candidatesPage.verifyExplorerLoaded();

    await candidatesPage.openPoolAnalytics();
    await candidatesPage.verifyPoolAnalyticsKpis();
  });

  test('7. Reload & New-Session Persistence Check: Create -> Reload -> Fresh Session -> Teardown Cleanup', async ({ page, browser }) => {
    const loginPage = new PrismLoginPage(page);
    const itemBankPage = new ItemBankPage(page);

    await loginPage.navigateToPortal('staff');
    await loginPage.loginAsUser('itemBankManager');

    await itemBankPage.navigateToBrowseItems();
    await itemBankPage.verifyItemsTableVisible();

    const timestampCode = `QA-PERSIST-${Date.now()}`;
    const testItem = await itemBankPage.createTestItem(
      timestampCode,
      `Automated persistence verification item ${timestampCode}`
    );

    try {
      // Assertion A: Record persists across full page reload
      await page.reload();
      await itemBankPage.verifyItemPersisted(testItem.id);
      await itemBankPage.verifyItemsTableVisible();

      // Assertion B: Record persists across brand-new browser session context
      const freshContext = await browser.newContext();
      const freshPage = await freshContext.newPage();
      const freshLoginPage = new PrismLoginPage(freshPage);
      const freshItemBankPage = new ItemBankPage(freshPage);

      await freshLoginPage.navigateToPortal('staff');
      await freshLoginPage.loginAsUser('itemBankManager');
      await freshItemBankPage.navigateToBrowseItems();
      await freshItemBankPage.verifyItemPersisted(testItem.id);

      await freshContext.close();
    } finally {
      // Staging Cleanup: Retire temporary test item
      await itemBankPage.retireTestItem(testItem.id);
    }
  });

  test('8. Candidate Data-Rights & Profile Surface: Data rights, erasure-eligibility controls & profile prompt', async ({ page }) => {
    const loginPage = new PrismLoginPage(page);
    const candidatePortal = new CandidatePortalPage(page);

    await loginPage.navigateToPortal('candidate');
    await loginPage.loginAsUser('candidate1');

    await candidatePortal.verifyJourneyStatus();
    await candidatePortal.verifyProfileCompletionPrompt();

    await candidatePortal.navigateToDataRights();
    await candidatePortal.verifyDataRightsControls();
    await candidatePortal.verifyCandidatePrivacyInvariant();
  });
});
