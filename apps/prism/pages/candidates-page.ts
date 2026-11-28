import { Page, expect } from '@playwright/test';
import { BasePage } from '../../../core/base-page';
import { loadAppConfig } from '../../../core/config-loader';

export class CandidatesPage extends BasePage {
  private config = loadAppConfig('prism', 'staging');

  constructor(page: Page) {
    super(page);
  }

  /**
   * Navigates directly to the Candidates page in the dashboard
   */
  async navigateToCandidates(): Promise<void> {
    await this.navigate(`${this.config.baseUrl}/dashboard/candidates`);
    await expect(this.page).toHaveURL(/.*dashboard\/candidates/);
  }

  /**
   * Verifies the candidates roster table and container are visible
   */
  async verifyCandidatesRosterLoaded(): Promise<void> {
    const heading = this.page.getByRole('heading', { name: /(All Candidates|My Candidates)/i }).first();
    await expect(heading).toBeVisible();
    const rows = this.page.locator('table tbody tr');
    await expect(rows.first()).toBeVisible();
  }

  /**
   * Verifies the assessor's assigned candidates queue
   */
  async verifyAssessorScopedQueue(expectedMinimum: number = 1): Promise<void> {
    const heading = this.page.getByRole('heading', { name: /My Candidates/i }).first();
    await expect(heading).toBeVisible();

    const subtitle = this.page.getByText(/candidates assigned to you/i).first();
    await expect(subtitle).toBeVisible();

    const rows = this.page.locator('table tbody tr');
    const count = await rows.count();
    expect(count).toBeGreaterThanOrEqual(expectedMinimum);
  }

  /**
   * Filters candidate roster by clicking a status or filter button
   */
  async filterByStatus(statusName: string): Promise<void> {
    const statusBtn = this.page.getByRole('button', { name: new RegExp(statusName, 'i') }).first();
    if (await statusBtn.isVisible()) {
      await statusBtn.click();
    }
  }

  /**
   * Opens the first candidate detail view by clicking the table row
   */
  async openFirstCandidateDetail(): Promise<void> {
    const firstRow = this.page.locator('table tbody tr').first();
    await expect(firstRow).toBeVisible();
    await firstRow.click();
    await expect(this.page).toHaveURL(/.*dashboard\/candidates\/[a-f0-9-]+/);
  }

  /**
   * Verifies Candidate Detail tabs (Profile, Scoring, Responses) render cleanly
   */
  async verifyCandidateDetailTabs(): Promise<void> {
    const profileTab = this.page.getByRole('tab', { name: /Profile/i }).first();
    const scoringTab = this.page.getByRole('tab', { name: /Scoring/i }).first();
    const responsesTab = this.page.getByRole('tab', { name: /Responses/i }).first();

    await expect(profileTab).toBeVisible();
    await expect(scoringTab).toBeVisible();
    await expect(responsesTab).toBeVisible();

    // Verify switching tabs functions without console or page crash
    await scoringTab.click();
    await expect(this.page).toHaveURL(/.*dashboard\/candidates\/[a-f0-9-]+/);

    await responsesTab.click();
    await expect(this.page).toHaveURL(/.*dashboard\/candidates\/[a-f0-9-]+/);

    await profileTab.click();
    await expect(this.page.getByRole('heading', { name: /Candidate Information|Extracted Profile/i }).first()).toBeVisible();
  }

  /**
   * Navigates to the Candidate Pool Explorer
   */
  async openExplorer(): Promise<void> {
    const explorerLink = this.page.getByRole('link', { name: /^Explorer$/i }).first();
    if (await explorerLink.isVisible()) {
      await explorerLink.click();
    } else {
      await this.navigate(`${this.config.baseUrl}/dashboard/explorer`);
    }
    await expect(this.page).toHaveURL(/.*dashboard\/explorer/);
  }

  /**
   * Verifies Explorer pre-assessment candidate pool interface
   */
  async verifyExplorerLoaded(): Promise<void> {
    const poolHeading = this.page.getByRole('heading', { name: /Candidate Pool/i }).first();
    await expect(poolHeading).toBeVisible();
  }

  /**
   * Navigates to Pool Analytics
   */
  async openPoolAnalytics(): Promise<void> {
    const poolLink = this.page.getByRole('link', { name: /^Pool Analytics$/i }).first();
    if (await poolLink.isVisible()) {
      await poolLink.click();
    } else {
      await this.navigate(`${this.config.baseUrl}/dashboard/pool-analytics`);
    }
    await expect(this.page).toHaveURL(/.*dashboard\/pool-analytics/);
  }

  /**
   * Verifies Pool Analytics KPI cards and distribution charts render cleanly
   */
  async verifyPoolAnalyticsKpis(): Promise<void> {
    const heading = this.page.getByRole('heading', { name: /Candidate Pool Composition/i }).first();
    await expect(heading).toBeVisible();

    // Verify key KPI labels exist on page
    await expect(this.page.getByText(/POOL SIZE/i).first()).toBeVisible();
    await expect(this.page.getByText(/PARSED PROFILES/i).first()).toBeVisible();
  }
}
