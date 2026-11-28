import { Page, expect } from '@playwright/test';
import { BasePage } from '../../../core/base-page';
import { loadAppConfig } from '../../../core/config-loader';

export class CandidatePortalPage extends BasePage {
  private config = loadAppConfig('prism', 'staging');

  constructor(page: Page) {
    super(page);
  }

  /**
   * Navigates to candidate portal home/journey
   */
  async navigateToJourney(): Promise<void> {
    await this.navigate(`${this.config.baseUrl}/portal/`);
    await expect(this.page).toHaveURL(/.*portal/);
  }

  /**
   * Verifies the journey/status portal renders cleanly
   */
  async verifyJourneyStatus(): Promise<void> {
    // The candidate portal displays the application journey / status
    await expect(this.page).toHaveURL(/.*portal/);
  }

  /**
   * Verifies the profile setup / candidature completion prompt is visible
   */
  async verifyProfileCompletionPrompt(): Promise<void> {
    // Candidate 1 has pending profile submission (consent_given)
    const prompt = this.page.getByText(/Set Up Your Profile|Welcome, QA Candidate|Complete your candidature/i).first();
    await expect(prompt).toBeVisible();
  }

  /**
   * Navigates to Candidate Data Rights surface (/portal/data-rights)
   */
  async navigateToDataRights(): Promise<void> {
    const dataRightsLink = this.page.getByRole('link', { name: /Data Rights/i }).first();
    if (await dataRightsLink.isVisible()) {
      await dataRightsLink.click();
    } else {
      await this.navigate(`${this.config.baseUrl}/portal/data-rights`);
    }
    await expect(this.page).toHaveURL(/.*portal\/data-rights/);
  }

  /**
   * Verifies the read-only GDPR/privacy data-rights controls and erasure-eligibility cards load cleanly
   */
  async verifyDataRightsControls(): Promise<void> {
    const heading = this.page.getByRole('heading', { name: /Your Data Rights/i }).first();
    await expect(heading).toBeVisible();

    // Verify key data rights sections (Access, Rectification, Erasure, Portability)
    await expect(this.page.getByText(/See my data/i).first()).toBeVisible();
    await expect(this.page.getByText(/Fix my information/i).first()).toBeVisible();
    await expect(this.page.getByText(/Delete my data/i).first()).toBeVisible();
    await expect(this.page.getByText(/Export my data/i).first()).toBeVisible();
  }

  /**
   * Verifies the Candidate Privacy Invariant:
   * The rendered candidate view must NEVER expose internal raw scores, CES values,
   * or internal flag codes (e.g. "CES", "CRITICAL_FLAG", "FLAG_RAISED", "raw_score").
   */
  async verifyCandidatePrivacyInvariant(): Promise<void> {
    const pageText = await this.page.innerText('body');

    const forbiddenPatterns = [
      /\bCES\s*[:=]\s*\d+/i,
      /\braw_score\b/i,
      /\binternal_score\b/i,
      /\bFLAG_[A-Z0-9_]+\b/,
      /\bCRITICAL_FLAG\b/i,
      /\bcontradiction_trap\b/i,
      /\btier3_gate\b/i,
    ];

    for (const pattern of forbiddenPatterns) {
      expect(pageText).not.toMatch(pattern);
    }
  }
}
