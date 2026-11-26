const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 4000;
const DB_PATH = path.resolve(__dirname, '../results.db');

app.use(cors());
app.use(express.json());

// Open connection to SQLite results store
function getDb() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Database not found at ${DB_PATH}. Please run tests or initialize database first.`);
  }
  return new Database(DB_PATH);
}

/**
 * Normalizes relative file paths to browser-accessible artifact URLs
 */
function normalizeArtifactUrl(filePath) {
  if (!filePath) return null;
  const clean = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.startsWith('test-results/')) {
    return '/artifacts/' + clean.substring('test-results/'.length);
  }
  if (clean.startsWith('artifacts/')) {
    return '/' + clean;
  }
  if (clean.startsWith('results-store/')) {
    return '/' + clean;
  }
  return '/artifacts/' + clean;
}

// Serve static artifacts (screenshots/videos) mapped to Playwright test-results
const testResultsDir = path.resolve(__dirname, '../test-results');
if (!fs.existsSync(testResultsDir)) {
  fs.mkdirSync(testResultsDir, { recursive: true });
}
app.use('/artifacts', express.static(testResultsDir));
app.use('/test-results', express.static(testResultsDir));

// Serve screenshots from results-store
const resultsStoreDir = path.resolve(__dirname, '../results-store');
if (!fs.existsSync(resultsStoreDir)) {
  fs.mkdirSync(resultsStoreDir, { recursive: true });
}
app.use('/results-store', express.static(resultsStoreDir));

/**
 * GET /api/runs - Serves full test run history with normalized artifact URLs
 */
app.get('/api/runs', (req, res) => {
  try {
    const db = getDb();
    const runs = db.prepare('SELECT * FROM test_runs ORDER BY id DESC').all();
    const enriched = runs.map((run) => ({
      ...run,
      screenshot_url: normalizeArtifactUrl(run.screenshot_path),
      video_url: normalizeArtifactUrl(run.video_path),
    }));
    res.json(enriched);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/stats/apps - Per-app summary statistics
 */
app.get('/api/stats/apps', (req, res) => {
  try {
    const db = getDb();
    const stats = db.prepare(`
      SELECT 
        app_name,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pass' THEN 1 ELSE 0 END) as passed,
        SUM(CASE WHEN status = 'fail' THEN 1 ELSE 0 END) as failed,
        ROUND(CAST(SUM(CASE WHEN status = 'pass' THEN 1 ELSE 0 END) AS FLOAT) * 100.0 / COUNT(*), 1) as pass_rate
      FROM test_runs
      GROUP BY app_name
      ORDER BY app_name ASC
    `).all();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/tokens - Claude token usage grouped by feature
 */
app.get('/api/tokens', (req, res) => {
  try {
    const db = getDb();
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='token_usage'").get();
    if (!tableExists) {
      return res.json({
        by_feature: [],
        totals: { total_calls: 0, input_tokens: 0, output_tokens: 0, total_tokens: 0 },
      });
    }

    const byFeature = db.prepare(`
      SELECT 
        feature,
        model,
        COUNT(*) as call_count,
        SUM(input_tokens) as input_tokens,
        SUM(output_tokens) as output_tokens,
        SUM(input_tokens + output_tokens) as total_tokens
      FROM token_usage
      GROUP BY feature
      ORDER BY feature ASC
    `).all();

    const totals = db.prepare(`
      SELECT 
        COUNT(*) as total_calls,
        COALESCE(SUM(input_tokens), 0) as input_tokens,
        COALESCE(SUM(output_tokens), 0) as output_tokens,
        COALESCE(SUM(input_tokens + output_tokens), 0) as total_tokens
      FROM token_usage
    `).get();

    res.json({
      by_feature: byFeature,
      totals,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/load-tests - Serves k6 load test run history
 */
app.get('/api/load-tests', (req, res) => {
  try {
    const db = getDb();
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='load_test_runs'").get();
    if (!tableExists) {
      return res.json([]);
    }
    const runs = db.prepare('SELECT * FROM load_test_runs ORDER BY id DESC').all();
    res.json(runs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/triage - Triggers the AI triage script on demand
 */
app.post('/api/triage', (req, res) => {
  const triageScript = path.resolve(__dirname, '../ai/triage.ts');
  exec(`npx ts-node "${triageScript}"`, { cwd: path.resolve(__dirname, '..') }, (err, stdout, stderr) => {
    if (err) {
      console.error('Triage execution failed:', stderr);
      return res.status(500).json({ error: stderr || err.message });
    }
    console.log(stdout);
    res.json({ success: true, message: 'AI triage completed successfully', output: stdout });
  });
});

// Serve production React client if built
const clientDist = path.resolve(__dirname, 'client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const server = app.listen(PORT, () => {
  console.log(`🚀 Dashboard server running on http://localhost:${PORT}`);
  console.log(`📊 Connected to results database: ${DB_PATH}`);
});

module.exports = { app, server };
