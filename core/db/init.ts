import Database from 'better-sqlite3';
import * as path from 'path';
import * as fs from 'fs';

export const DB_PATH = path.resolve(__dirname, '../../results.db');

export interface TestRunRecord {
    id?: number;
    app_name: string;
    test_name: string;
    status: 'pass' | 'fail';
    duration_ms?: number;
    error_message?: string | null;
    screenshot_path?: string | null;
    video_path?: string | null;
    run_timestamp?: string;
    ai_summary?: string | null;
    healing_suggestion?: string | null;
}

export interface TokenUsageRecord {
    id?: number;
    feature: 'generator' | 'triage';
    model: string;
    input_tokens: number;
    output_tokens: number;
    timestamp?: string;
}

export interface LoadTestRunRecord {
    id?: number;
    app_name: string;
    flow_name: string;
    virtual_users: number;
    avg_response_ms: number;
    p95_response_ms: number;
    error_rate: number;
    status: string;
    timestamp?: string;
}

/**
 * Initializes and returns the SQLite database instance for test results.
 * Creates test_runs, token_usage, and load_test_runs tables.
 */
export function initDb(dbPath: string = DB_PATH): Database.Database {
    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
    }

    const db = new Database(dbPath);

    // Enable WAL mode for performance and concurrent readers
    db.pragma('journal_mode = WAL');

    // Create test_runs table with all required fields
    db.exec(`
        CREATE TABLE IF NOT EXISTS test_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            app_name TEXT NOT NULL,
            test_name TEXT NOT NULL,
            status TEXT NOT NULL,
            duration_ms INTEGER,
            error_message TEXT,
            screenshot_path TEXT,
            video_path TEXT,
            run_timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            ai_summary TEXT,
            healing_suggestion TEXT
        );
    `);

    // Ensure columns exist in case test_runs table already existed with an older schema
    const testRunsColumns = db.pragma('table_info(test_runs)') as Array<{ name: string }>;
    const testRunsColumnNames = new Set(testRunsColumns.map(col => col.name));

    if (!testRunsColumnNames.has('ai_summary')) {
        db.exec('ALTER TABLE test_runs ADD COLUMN ai_summary TEXT;');
    }

    if (!testRunsColumnNames.has('healing_suggestion')) {
        db.exec('ALTER TABLE test_runs ADD COLUMN healing_suggestion TEXT;');
    }

    // Create token_usage table for Claude API governance & cost tracking
    db.exec(`
        CREATE TABLE IF NOT EXISTS token_usage (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            feature TEXT NOT NULL CHECK(feature IN ('generator', 'triage')),
            model TEXT NOT NULL,
            input_tokens INTEGER NOT NULL,
            output_tokens INTEGER NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Create load_test_runs table for Week 3 k6 load testing results
    db.exec(`
        CREATE TABLE IF NOT EXISTS load_test_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            app_name TEXT NOT NULL,
            flow_name TEXT NOT NULL,
            virtual_users INTEGER NOT NULL,
            avg_response_ms REAL NOT NULL,
            p95_response_ms REAL NOT NULL,
            error_rate REAL NOT NULL,
            status TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);

    return db;
}

/**
 * Convenience helper to insert a test run record into results.db
 */
export function recordTestRun(record: TestRunRecord, dbInstance?: Database.Database): number {
    const db = dbInstance || initDb();
    const stmt = db.prepare(`
        INSERT INTO test_runs (
            app_name,
            test_name,
            status,
            duration_ms,
            error_message,
            screenshot_path,
            video_path,
            ai_summary,
            healing_suggestion
        ) VALUES (
            @app_name,
            @test_name,
            @status,
            @duration_ms,
            @error_message,
            @screenshot_path,
            @video_path,
            @ai_summary,
            @healing_suggestion
        )
    `);

    const result = stmt.run({
        app_name: record.app_name,
        test_name: record.test_name,
        status: record.status,
        duration_ms: record.duration_ms ?? null,
        error_message: record.error_message ?? null,
        screenshot_path: record.screenshot_path ?? null,
        video_path: record.video_path ?? null,
        ai_summary: record.ai_summary ?? null,
        healing_suggestion: record.healing_suggestion ?? null,
    });

    return Number(result.lastInsertRowid);
}

/**
 * Convenience helper to insert token usage records into results.db
 */
export function recordTokenUsage(record: TokenUsageRecord, dbInstance?: Database.Database): number {
    const db = dbInstance || initDb();
    const stmt = db.prepare(`
        INSERT INTO token_usage (
            feature,
            model,
            input_tokens,
            output_tokens
        ) VALUES (
            @feature,
            @model,
            @input_tokens,
            @output_tokens
        )
    `);

    const result = stmt.run({
        feature: record.feature,
        model: record.model,
        input_tokens: record.input_tokens,
        output_tokens: record.output_tokens,
    });

    return Number(result.lastInsertRowid);
}

/**
 * Convenience helper to insert k6 load test results into results.db
 */
export function recordLoadTestRun(record: LoadTestRunRecord, dbInstance?: Database.Database): number {
    const db = dbInstance || initDb();
    const stmt = db.prepare(`
        INSERT INTO load_test_runs (
            app_name,
            flow_name,
            virtual_users,
            avg_response_ms,
            p95_response_ms,
            error_rate,
            status
        ) VALUES (
            @app_name,
            @flow_name,
            @virtual_users,
            @avg_response_ms,
            @p95_response_ms,
            @error_rate,
            @status
        )
    `);

    const result = stmt.run({
        app_name: record.app_name,
        flow_name: record.flow_name,
        virtual_users: record.virtual_users,
        avg_response_ms: record.avg_response_ms,
        p95_response_ms: record.p95_response_ms,
        error_rate: record.error_rate,
        status: record.status,
    });

    return Number(result.lastInsertRowid);
}

// When executed directly, initialize the database schema
if (require.main === module) {
    console.log(`📦 Initializing SQLite results database at: ${DB_PATH}`);
    initDb();
    console.log('✅ Schema initialized with test_runs, token_usage, and load_test_runs tables.');
}
