import { Page, expect } from '@playwright/test';
import { BasePage } from '../../../core/base-page';
import { loadAppConfig } from '../../../core/config-loader';

export class ItemBankPage extends BasePage {
  private config = loadAppConfig('prism', 'staging');

  constructor(page: Page) {
    super(page);
  }

  /**
   * Navigates directly to Browse Items (/dashboard/items)
   */
  async navigateToBrowseItems(): Promise<void> {
    await this.navigate(`${this.config.baseUrl}/dashboard/items`);
    await expect(this.page).toHaveURL(/.*dashboard\/items/);
  }

  /**
   * Verifies the Browse Items table and controls are loaded
   */
  async verifyItemsTableVisible(): Promise<void> {
    const heading = this.page.getByRole('heading', { name: /Browse Items/i }).first();
    await expect(heading).toBeVisible();

    const tableRows = this.page.locator('table tbody tr');
    await expect(tableRows.first()).toBeVisible();
  }

  /**
   * Reads the current matching items count displayed on the page
   */
  async getItemCountSummary(): Promise<string> {
    const summaryText = this.page.getByText(/items match/i).first();
    await expect(summaryText).toBeVisible();
    return (await summaryText.innerText()).trim();
  }

  /**
   * Creates a draft test item via staging API using the authenticated session context.
   * Returns the created item's UUID for subsequent verification and cleanup.
   */
  async createTestItem(externalCode: string, stem: string): Promise<{ id: string; code: string }> {
    const response = await this.page.request.post(`${this.config.baseUrl}/api/items`, {
      headers: {
        'Content-Type': 'application/json',
        Origin: this.config.baseUrl,
        Referer: `${this.config.baseUrl}/dashboard/items`,
      },
      data: {
        external_code: externalCode,
        section: 'S1',
        stem: stem,
        difficulty: 'medium',
        status: 'draft',
      },
    });

    expect(response.status()).toBe(201);
    const data = await response.json();
    return { id: data.id, code: data.external_code };
  }

  /**
   * Verifies item existence via authenticated GET endpoint
   */
  async verifyItemPersisted(itemId: string): Promise<void> {
    const response = await this.page.request.get(`${this.config.baseUrl}/api/items/${itemId}`, {
      headers: {
        Origin: this.config.baseUrl,
        Referer: `${this.config.baseUrl}/dashboard/items`,
      },
    });
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.id).toBe(itemId);
  }

  /**
   * Cleans up (retires) a test item so staging remains completely clean
   */
  async retireTestItem(itemId: string): Promise<void> {
    const response = await this.page.request.post(`${this.config.baseUrl}/api/items/${itemId}/retire`, {
      headers: {
        Origin: this.config.baseUrl,
        Referer: `${this.config.baseUrl}/dashboard/items`,
      },
    });
    // 204 No Content indicates successful deprecation/retirement
    expect(response.status()).toBe(204);
  }
}
