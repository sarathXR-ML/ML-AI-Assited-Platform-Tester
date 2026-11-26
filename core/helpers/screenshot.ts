import { Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

export interface ScreenshotOptions {
    directory?: string;
    fullPage?: boolean;
}

/**
 * Reusable screenshot helper that saves a screenshot to the specified or default directory
 * and returns the relative path to the saved screenshot file.
 */
export async function captureScreenshot(
    page: Page,
    stepName: string,
    options?: ScreenshotOptions
): Promise<string> {
    const targetDir = options?.directory || path.resolve(process.cwd(), 'results-store/screenshots');
    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const sanitizedStep = stepName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${sanitizedStep}-${Date.now()}.png`;
    const fullPath = path.join(targetDir, fileName);

    await page.screenshot({
        path: fullPath,
        fullPage: options?.fullPage ?? false,
    });

    return path.relative(process.cwd(), fullPath);
}
