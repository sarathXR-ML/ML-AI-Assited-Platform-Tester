import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Ensure .env file from workspace root is loaded
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export interface AppConfig {
    appUrl?: string;
    baseUrl?: string;
    browsers?: string[];
    users?: {
        standardUser?: {
            username?: string;
            password?: string;
        };
        [key: string]: any;
    };
    credentials?: {
        testUser?: {
            username?: string;
            password?: string;
        };
        [key: string]: any;
    };
    selectors?: Record<string, string>;
    [key: string]: any;
}

/**
 * Recursively resolves environment variable placeholders in config objects.
 * Supports syntax: "${VAR_NAME}" or "env:VAR_NAME"
 */
function interpolateEnvValues(obj: unknown): unknown {
    if (typeof obj === 'string') {
        const match = obj.match(/^\$\{([^}]+)\}$/) || obj.match(/^env:(.+)$/);
        if (match) {
            const varName = match[1];
            return process.env[varName] !== undefined ? process.env[varName] : obj;
        }
        return obj.replace(/\$\{([^}]+)\}/g, (_, varName) => process.env[varName] ?? '');
    }
    if (Array.isArray(obj)) {
        return obj.map(interpolateEnvValues);
    }
    if (obj !== null && typeof obj === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(obj)) {
            result[key] = interpolateEnvValues(val);
        }
        return result;
    }
    return obj;
}

/**
 * Loads application configuration from apps/<appName>/config/<env>.json
 * and dynamically resolves sensitive environment variables into memory.
 * This function is strictly generic and contains zero app-specific logic.
 */
export function loadAppConfig(appName: string, env: string = 'staging'): any {
    const configPath = path.resolve(__dirname, `../apps/${appName}/config/${env}.json`);
    if (!fs.existsSync(configPath)) {
        throw new Error(`Configuration file not found for ${appName} in ${env} environment.`);
    }
    const rawConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const config = interpolateEnvValues(rawConfig) as AppConfig;

    // Ensure browsers array defaults to ["chromium"] if not specified
    if (!config.browsers || !Array.isArray(config.browsers) || config.browsers.length === 0) {
        config.browsers = ['chromium'];
    }

    // Dynamically inject user passwords from environment variables into memory
    // Follows standard convention: <APP_NAME>_PASSWORD or <APP_PREFIX>_PASSWORD
    // Examples:
    //   addie-arcade -> ADDIE_ARCADE_PASSWORD (fallback: ADDIE_PASSWORD)
    //   prism        -> PRISM_PASSWORD
    //   practice-app -> PRACTICE_APP_PASSWORD (fallback: PRACTICE_PASSWORD)
    const normalizedApp = appName.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const firstWord = normalizedApp.split('_')[0];
    const candidateEnvVars = [
        `${normalizedApp}_PASSWORD`,
        `${firstWord}_PASSWORD`,
    ];

    const resolvedPassword = candidateEnvVars
        .map((envVar) => process.env[envVar])
        .find((val) => val !== undefined && val !== '');

    if (resolvedPassword) {
        if (!config.users) config.users = {};
        if (!config.users.standardUser) config.users.standardUser = {};
        config.users.standardUser.password = resolvedPassword;
    }

    return config;
}