import { Page, expect } from '@playwright/test';
import { BasePage } from '../../../core/base-page';

export class NavigationPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /**
   * Verifies that a specific heading or workbench title is visible
   */
  async verifyHeadingVisible(headingText: string | RegExp): Promise<void> {
    const heading = this.page.getByRole('heading', { name: headingText }).first();
    await expect(heading).toBeVisible();
  }

  /**
   * Verifies that a specific sidebar navigation link is visible
   */
  async verifyLinkVisible(linkLabel: string | RegExp): Promise<void> {
    const link = this.page.getByRole('link', { name: linkLabel }).first();
    await expect(link).toBeVisible();
  }

  /**
   * Verifies that a specific sidebar navigation link is NOT present / visible
   */
  async verifyLinkNotVisible(linkLabel: string | RegExp): Promise<void> {
    const link = this.page.getByRole('link', { name: linkLabel });
    await expect(link).toHaveCount(0);
  }

  /**
   * Verifies Admin navigation suite including the Audit Log compliance ledger
   */
  async verifyAdminNavigation(): Promise<void> {
    // Admin has access to Home, Candidates, and Audit Log
    await this.verifyLinkVisible(/Home/i);
    await this.verifyLinkVisible(/Candidates/i);
    await this.verifyLinkVisible(/Audit Log/i);
  }

  /**
   * Verifies Item-Bank Manager RBAC boundaries:
   * Lands on Browse Items (/dashboard/items) and has ZERO Candidates access
   */
  async verifyItemBankManagerNavigation(): Promise<void> {
    // Lands on Browse Items or has Browse Items link visible
    await expect(this.page).toHaveURL(/.*dashboard\/items/);
    await this.verifyLinkVisible(/Browse Items/i);

    // RBAC Boundary: Candidate navigation must NOT exist
    await this.verifyLinkNotVisible(/Candidates/i);
    await this.verifyLinkNotVisible(/Explorer/i);
    await this.verifyLinkNotVisible(/Pool Analytics/i);
    await this.verifyLinkNotVisible(/Audit Log/i);
  }

  /**
   * Verifies Lead RBAC boundaries:
   * Can access Candidates, Content Review, and JD Frameworks, but is blocked from Audit Log
   */
  async verifyLeadNavigation(): Promise<void> {
    await this.verifyLinkVisible(/^Candidates$/i);
    await this.verifyLinkVisible(/Content Review/i);
    await this.verifyLinkVisible(/JD Frameworks/i);

    // Blocked from Audit Log (compliance ledger restricted to Admin)
    await this.verifyLinkNotVisible(/Audit Log/i);
  }

  /**
   * Verifies Senior Assessor RBAC boundaries:
   * Can access Candidates and Users, but not Browse Items or Audit Log
   */
  async verifySeniorAssessorNavigation(): Promise<void> {
    await this.verifyLinkVisible(/^Candidates$/i);
    await this.verifyLinkVisible(/^Users$/i);

    // Blocked from Browse Items and Audit Log
    await this.verifyLinkNotVisible(/Browse Items/i);
    await this.verifyLinkNotVisible(/Audit Log/i);
  }

  /**
   * Verifies candidate portal privacy invariant:
   * The rendered candidate view must NEVER expose internal raw scores, CES values,
   * or internal flag codes (e.g. "CES", "CRITICAL_FLAG", "FLAG_RAISED", "raw_score").
   */
  async verifyCandidatePrivacyInvariant(): Promise<void> {
    const pageText = await this.page.innerText('body');

    // Forbidden internal metrics & flag indicators in candidate portal
    const forbiddenPatterns = [
      /\bCES\s*[:=]\s*\d+/i,
      /\braw_score\b/i,
      /\binternal_score\b/i,
      /\bFLAG_[A-Z0-9_]+\b/,
      /\bCRITICAL_FLAG\b/i,
      /\bcontradiction_trap\b/i,
      /\btier3_gate\b/i
    ];

    for (const pattern of forbiddenPatterns) {
      expect(pageText).not.toMatch(pattern);
    }
  }
}
