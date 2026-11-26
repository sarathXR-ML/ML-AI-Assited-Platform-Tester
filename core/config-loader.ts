import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Ensure .env file from workspace root is loaded
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export interface UserProfile {
    username?: string;
    password?: string;
    otp?: string;
    role?: string;
    portal?: string;
    passwordEnv?: string;
    otpEnv?: string;
    [key: string]: any;
}

export interface AppConfig {
    appUrl?: string;
    baseUrl?: string;
    loginPath?: string;
    portals?: Record<string, string>;
    browsers?: string[];
    users?: Record<string, UserProfile>;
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

export interface ResolvedUserCredentials {
    username: string;
    password: string;
    otp?: string;
    role?: string;
    portal?: string;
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

    // Determine default fallback candidate passwords from environment variables:
    // Follows standard convention: <NORMALIZED_APP_NAME>_PASSWORD or <FIRST_WORD>_PASSWORD
    const normalizedApp = appName.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const firstWord = normalizedApp.split('_')[0];
    const candidateEnvVars = [
        `${normalizedApp}_PASSWORD`,
        `${firstWord}_PASSWORD`,
    ];

    const defaultResolvedPassword = candidateEnvVars
        .map((envVar) => process.env[envVar])
        .find((val) => val !== undefined && val !== '');

    // Dynamically resolve passwords and OTP codes per user entry under users
    if (config.users && typeof config.users === 'object') {
        for (const [, userObj] of Object.entries(config.users)) {
            if (userObj && typeof userObj === 'object') {
                // 1. Password resolution: user.passwordEnv -> fallback to default app password
                if (userObj.passwordEnv && process.env[userObj.passwordEnv]) {
                    userObj.password = process.env[userObj.passwordEnv];
                } else if (!userObj.password && defaultResolvedPassword) {
                    userObj.password = defaultResolvedPassword;
                }

                // 2. OTP/TOTP resolution: user.otpEnv (kept in memory only)
                if (userObj.otpEnv && process.env[userObj.otpEnv]) {
                    userObj.otp = process.env[userObj.otpEnv];
                }
            }
        }
    }

    // Backward-compatibility fallback for legacy single-user standardUser configs
    if (defaultResolvedPassword) {
        if (!config.users) config.users = {};
        if (!config.users.standardUser) config.users.standardUser = {};
        if (!config.users.standardUser.password) {
            config.users.standardUser.password = defaultResolvedPassword;
        }
    }

    return config;
}

/**
 * Retrieves the resolved credentials for a given user key from the configuration.
 *
 * @param config The application configuration loaded via loadAppConfig
 * @param userKey The key identifying the user profile (e.g. 'standardUser', 'staffUser', 'candidateUser', or 'testUser')
 * @returns ResolvedUserCredentials object with username, password, and optional otp, role, and portal
 */
export function getUserCredentials(config: AppConfig, userKey: string = 'standardUser'): ResolvedUserCredentials {
    // 1. Check in config.users
    const userProfile = config.users?.[userKey];
    if (userProfile) {
        return {
            username: userProfile.username ?? '',
            password: userProfile.password ?? '',
            otp: userProfile.otp,
            role: userProfile.role,
            portal: userProfile.portal,
        };
    }

    // 2. Check in legacy config.credentials (e.g. practice-app testUser)
    const credProfile = config.credentials?.[userKey];
    if (credProfile) {
        return {
            username: credProfile.username ?? '',
            password: credProfile.password ?? '',
            role: credProfile.role,
            portal: credProfile.portal,
        };
    }

    // 3. Fallback: if only 1 user exists in users map, return that
    if (config.users && Object.keys(config.users).length > 0) {
        const firstKey = Object.keys(config.users)[0];
        const firstUser = config.users[firstKey];
        return {
            username: firstUser.username ?? '',
            password: firstUser.password ?? '',
            otp: firstUser.otp,
            role: firstUser.role,
            portal: firstUser.portal,
        };
    }

    return {
        username: '',
        password: '',
    };
}

/**
 * Resolves the full URL for a specific portal or path.
 *
 * @param config The application configuration loaded via loadAppConfig
 * @param portalKey The key identifying the portal in config.portals (e.g. 'staff', 'candidate', 'admin') or undefined
 * @returns The resolved portal URL or base URL
 */
export function getPortalUrl(config: AppConfig, portalKey?: string): string {
    const base = config.baseUrl || config.appUrl || '';

    if (portalKey && config.portals?.[portalKey]) {
        const portalVal = config.portals[portalKey];
        // If portalVal is an absolute URL (starts with http:// or https://), return directly
        if (/^https?:\/\//i.test(portalVal)) {
            return portalVal;
        }
        // Otherwise, join with base URL
        const cleanBase = base.replace(/\/+$/, '');
        const cleanPath = portalVal.replace(/^\/+/, '');
        return cleanBase ? `${cleanBase}/${cleanPath}` : portalVal;
    }

    // If no portalKey or portal not found, check config.loginPath
    if (config.loginPath) {
        const cleanBase = base.replace(/\/+$/, '');
        const cleanPath = config.loginPath.replace(/^\/+/, '');
        return cleanBase ? `${cleanBase}/${cleanPath}` : config.loginPath;
    }

    return base;
}