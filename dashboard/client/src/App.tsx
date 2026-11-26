import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Clock,
  Layers,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  Search,
  ExternalLink,
  Bot,
  Image as ImageIcon,
  Video as VideoIcon,
  Maximize2,
  X,
  Coins,
  Cpu,
  BarChart3,
  Activity,
  Zap,
  Gauge,
  Users
} from 'lucide-react';

interface TestRun {
  id: number;
  app_name: string;
  test_name: string;
  status: 'pass' | 'fail';
  duration_ms?: number;
  error_message?: string | null;
  screenshot_path?: string | null;
  video_path?: string | null;
  screenshot_url?: string | null;
  video_url?: string | null;
  run_timestamp?: string;
  ai_summary?: string | null;
  healing_suggestion?: string | null;
}

interface LoadTestRun {
  id: number;
  app_name: string;
  flow_name: string;
  virtual_users: number;
  avg_response_ms: number;
  p95_response_ms: number;
  error_rate: number;
  status: string;
  timestamp: string;
}

interface TokenUsageSummary {
  by_feature: Array<{
    feature: string;
    model: string;
    call_count: number;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  }>;
  totals: {
    total_calls: number;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
}

export function App() {
  const [activeTab, setActiveTab] = useState<'e2e' | 'load'>('e2e');
  const [runs, setRuns] = useState<TestRun[]>([]);
  const [loadRuns, setLoadRuns] = useState<LoadTestRun[]>([]);
  const [tokenSummary, setTokenSummary] = useState<TokenUsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [triaging, setTriaging] = useState(false);
  const [selectedApp, setSelectedApp] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [runsRes, tokensRes, loadRes] = await Promise.all([
        fetch('/api/runs'),
        fetch('/api/tokens'),
        fetch('/api/load-tests'),
      ]);

      if (runsRes.ok) {
        const data = await runsRes.json();
        setRuns(data);
      }
      if (tokensRes.ok) {
        const tokensData = await tokensRes.json();
        setTokenSummary(tokensData);
      }
      if (loadRes.ok) {
        const loadData = await loadRes.json();
        setLoadRuns(loadData);
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const triggerTriage = async () => {
    try {
      setTriaging(true);
      const res = await fetch('/api/triage', { method: 'POST' });
      if (res.ok) {
        await fetchDashboardData();
      }
    } catch (err) {
      console.error('Error running triage:', err);
    } finally {
      setTriaging(false);
    }
  };

  // E2E Metrics
  const totalRuns = runs.length;
  const passedRuns = runs.filter((r) => r.status === 'pass').length;
  const failedRuns = runs.filter((r) => r.status === 'fail').length;
  const passRate = totalRuns > 0 ? Math.round((passedRuns / totalRuns) * 100) : 0;
  const triagedRuns = runs.filter((r) => r.ai_summary).length;

  const appNames = Array.from(new Set(runs.map((r) => r.app_name)));

  // Filtered E2E runs
  const filteredRuns = runs.filter((run) => {
    const matchesApp = selectedApp === 'all' || run.app_name === selectedApp;
    const matchesSearch =
      run.test_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      run.app_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (run.error_message && run.error_message.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (run.ai_summary && run.ai_summary.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesApp && matchesSearch;
  });

  // Load Test Metrics
  const latestLoadRun = loadRuns.length > 0 ? loadRuns[0] : null;
  const avgLoadLatency = loadRuns.length > 0
    ? Math.round(loadRuns.reduce((acc, r) => acc + r.avg_response_ms, 0) / loadRuns.length)
    : 0;

  // Helper to ensure valid browser artifact URL
  const getArtifactUrl = (url?: string | null, rawPath?: string | null): string | null => {
    if (url) return url;
    if (!rawPath) return null;
    const clean = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (clean.startsWith('test-results/')) {
      return '/artifacts/' + clean.substring('test-results/'.length);
    }
    if (clean.startsWith('results-store/')) {
      return '/' + clean;
    }
    return '/artifacts/' + clean;
  };

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '32px 24px' }}>
      {/* Top Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 28,
          paddingBottom: 24,
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #6366f1 0%, #38bdf8 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 24px rgba(99, 102, 241, 0.3)',
            }}
          >
            <Bot size={28} color="#ffffff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-main)' }}>
                Mediant Labs
              </h1>
              <span
                id="header-platform-badge"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: 20,
                  background: 'rgba(99, 102, 241, 0.18)',
                  color: 'var(--accent-cyan)',
                  border: '1px solid rgba(99, 102, 241, 0.35)',
                }}
              >
                AI Test Platform
              </span>

              {/* Claude Token Usage Compact Summary */}
              {tokenSummary && tokenSummary.totals && tokenSummary.totals.total_tokens > 0 && (
                <div
                  id="token-usage-header-badge"
                  title={`Claude API Token Usage:\nInput: ${tokenSummary.totals.input_tokens.toLocaleString()}\nOutput: ${tokenSummary.totals.output_tokens.toLocaleString()}\nCalls: ${tokenSummary.totals.total_calls}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: 20,
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34d399',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                  }}
                >
                  <Coins size={13} />
                  <span>
                    Tokens: {tokenSummary.totals.total_tokens.toLocaleString()}{' '}
                    <span style={{ opacity: 0.85, fontSize: 11, fontWeight: 600 }}>
                      ({tokenSummary.totals.input_tokens} In / {tokenSummary.totals.output_tokens} Out)
                    </span>
                  </span>
                </div>
              )}
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
              Intelligent Test Orchestration, Automated Triage, Media Evidence & k6 Load Testing
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button
            id="refresh-runs-btn"
            onClick={fetchDashboardData}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 16px',
              borderRadius: 8,
              background: 'rgba(255, 255, 255, 0.06)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-subtle)',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
              transition: 'all 0.2s',
            }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          {activeTab === 'e2e' && (
            <button
              id="run-triage-btn"
              onClick={triggerTriage}
              disabled={triaging}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 18px',
                borderRadius: 8,
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                color: '#ffffff',
                border: 'none',
                cursor: triaging ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                fontSize: 14,
                boxShadow: '0 4px 16px rgba(99, 102, 241, 0.35)',
                transition: 'all 0.2s',
              }}
            >
              <Sparkles size={16} />
              {triaging ? 'Triaging with Claude...' : 'Run AI Triage'}
            </button>
          )}
        </div>
      </header>

      {/* Top-Level Navigation Toggle Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          marginBottom: 28,
          borderBottom: '1px solid var(--border-subtle)',
          paddingBottom: 16,
        }}
      >
        <button
          id="tab-toggle-e2e"
          onClick={() => setActiveTab('e2e')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            borderRadius: 8,
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            transition: 'all 0.2s',
            border: activeTab === 'e2e' ? '1px solid var(--accent-indigo)' : '1px solid transparent',
            background: activeTab === 'e2e' ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255, 255, 255, 0.03)',
            color: activeTab === 'e2e' ? 'var(--accent-cyan)' : 'var(--text-muted)',
          }}
        >
          <Layers size={17} />
          <span>E2E Test Runs</span>
          <span
            style={{
              fontSize: 12,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.1)',
              color: 'var(--text-main)',
            }}
          >
            {runs.length}
          </span>
        </button>

        <button
          id="tab-toggle-load"
          onClick={() => setActiveTab('load')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            borderRadius: 8,
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            transition: 'all 0.2s',
            border: activeTab === 'load' ? '1px solid var(--accent-indigo)' : '1px solid transparent',
            background: activeTab === 'load' ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255, 255, 255, 0.03)',
            color: activeTab === 'load' ? 'var(--accent-cyan)' : 'var(--text-muted)',
          }}
        >
          <Gauge size={17} />
          <span>Load Tests (k6)</span>
          <span
            style={{
              fontSize: 12,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.1)',
              color: 'var(--text-main)',
            }}
          >
            {loadRuns.length}
          </span>
        </button>
      </div>

      {/* VIEW 1: E2E TEST RUNS */}
      {activeTab === 'e2e' && (
        <>
          {/* KPI Metric Cards */}
          <section
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16,
              marginBottom: 32,
            }}
          >
            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  TOTAL RUNS
                </span>
                <Layers size={18} color="var(--accent-cyan)" />
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8, color: 'var(--text-main)' }}>{totalRuns}</div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                Recorded in results.db
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  PASS RATE
                </span>
                <CheckCircle2 size={18} color="var(--status-pass)" />
              </div>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 800,
                  marginTop: 8,
                  color: passRate >= 80 ? 'var(--status-pass)' : passRate >= 50 ? '#fbbf24' : 'var(--status-fail)',
                }}
              >
                {passRate}%
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                {passedRuns} passed / {failedRuns} failed
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  FAILURES
                </span>
                <XCircle size={18} color="var(--status-fail)" />
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8, color: failedRuns > 0 ? 'var(--status-fail)' : 'var(--text-main)' }}>
                {failedRuns}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                Targeted for AI triage & media capture
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  AI TRIAGED
                </span>
                <Sparkles size={18} color="var(--accent-purple)" />
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8, color: 'var(--accent-purple)' }}>
                {triagedRuns}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                Classified via Claude API
              </div>
            </div>
          </section>

          {/* Filter and Search Bar */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16,
              marginBottom: 20,
            }}
          >
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="filter-app-all"
                onClick={() => setSelectedApp('all')}
                style={{
                  padding: '8px 16px',
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: selectedApp === 'all' ? '1px solid var(--accent-indigo)' : '1px solid var(--border-subtle)',
                  background: selectedApp === 'all' ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                  color: selectedApp === 'all' ? 'var(--accent-cyan)' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span>All Applications</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.08)',
                    color: 'var(--text-main)',
                  }}
                >
                  {passedRuns}P / {failedRuns}F
                </span>
              </button>

              {appNames.map((app) => {
                const appRuns = runs.filter((r) => r.app_name === app);
                const appPass = appRuns.filter((r) => r.status === 'pass').length;
                const appFail = appRuns.filter((r) => r.status === 'fail').length;
                const isSelected = selectedApp === app;

                return (
                  <button
                    key={app}
                    id={`filter-app-${app}`}
                    onClick={() => setSelectedApp(app)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 6,
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: isSelected ? '1px solid var(--accent-indigo)' : '1px solid var(--border-subtle)',
                      background: isSelected ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                      color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span>{app}</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 10,
                        background: appFail > 0 ? 'var(--status-fail-bg)' : 'var(--status-pass-bg)',
                        color: appFail > 0 ? 'var(--status-fail)' : 'var(--status-pass)',
                        border: `1px solid ${appFail > 0 ? 'var(--status-fail-border)' : 'var(--status-pass-border)'}`,
                      }}
                    >
                      {appPass}P / {appFail}F
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'relative', width: 280 }}>
              <Search
                size={16}
                color="var(--text-dim)"
                style={{ position: 'absolute', left: 12, top: 12 }}
              />
              <input
                id="search-input"
                type="text"
                placeholder="Search runs, errors, triage..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px 10px 36px',
                  borderRadius: 8,
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
            </div>
          </div>

          {/* Main Runs Table */}
          <div
            style={{
              background: 'var(--bg-card)',
              backdropFilter: 'blur(12px)',
              borderRadius: 12,
              border: '1px solid var(--border-subtle)',
              overflow: 'hidden',
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'rgba(255, 255, 255, 0.03)',
                  }}
                >
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em', width: 40 }}></th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>STATUS</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>APP</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>TEST NAME</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>DURATION</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>AI TRIAGE</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>TIMESTAMP</th>
                </tr>
              </thead>
              <tbody>
                {filteredRuns.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-dim)' }}>
                      No test runs found matching the filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredRuns.map((run) => {
                    const isExpanded = expandedRow === run.id;
                    const isRealBug = run.ai_summary && /REAL BUG/i.test(run.ai_summary);
                    const isTestProblem = run.ai_summary && /TEST PROBLEM/i.test(run.ai_summary);

                    const screenshotUrl = getArtifactUrl(run.screenshot_url, run.screenshot_path);
                    const videoUrl = getArtifactUrl(run.video_url, run.video_path);

                    return (
                      <React.Fragment key={run.id}>
                        <tr
                          id={`run-row-${run.id}`}
                          onClick={() => setExpandedRow(isExpanded ? null : run.id)}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            cursor: 'pointer',
                            background: isExpanded ? 'rgba(255, 255, 255, 0.04)' : 'transparent',
                            transition: 'background 0.15s',
                          }}
                        >
                          <td style={{ padding: '16px 20px', color: 'var(--text-dim)' }}>
                            {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </td>
                          <td style={{ padding: '16px 20px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '4px 10px',
                                borderRadius: 20,
                                fontSize: 12,
                                fontWeight: 700,
                                background: run.status === 'pass' ? 'var(--status-pass-bg)' : 'var(--status-fail-bg)',
                                color: run.status === 'pass' ? 'var(--status-pass)' : 'var(--status-fail)',
                                border: `1px solid ${run.status === 'pass' ? 'var(--status-pass-border)' : 'var(--status-fail-border)'}`,
                              }}
                            >
                              {run.status === 'pass' ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                              {run.status === 'pass' ? 'PASSED' : 'FAILED'}
                            </span>
                          </td>
                          <td style={{ padding: '16px 20px' }}>
                            <span
                              style={{
                                fontSize: 12,
                                fontFamily: 'JetBrains Mono',
                                padding: '3px 8px',
                                borderRadius: 6,
                                background: 'rgba(255, 255, 255, 0.08)',
                                color: 'var(--accent-cyan)',
                                fontWeight: 600,
                              }}
                            >
                              {run.app_name}
                            </span>
                          </td>
                          <td style={{ padding: '16px 20px', fontWeight: 600, color: 'var(--text-main)' }}>
                            {run.test_name}
                          </td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-muted)', fontSize: 13 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={13} color="var(--text-dim)" />
                              {run.duration_ms ? `${(run.duration_ms / 1000).toFixed(2)}s` : '—'}
                            </span>
                          </td>
                          <td style={{ padding: '16px 20px' }}>
                            {run.ai_summary ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  padding: '3px 8px',
                                  borderRadius: 6,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  background: isRealBug
                                    ? 'rgba(239, 68, 68, 0.15)'
                                    : isTestProblem
                                    ? 'rgba(245, 158, 11, 0.15)'
                                    : 'rgba(99, 102, 241, 0.15)',
                                  color: isRealBug ? '#f87171' : isTestProblem ? '#fbbf24' : 'var(--accent-cyan)',
                                  border: `1px solid ${
                                    isRealBug
                                      ? 'rgba(239, 68, 68, 0.3)'
                                      : isTestProblem
                                      ? 'rgba(245, 158, 11, 0.3)'
                                      : 'rgba(99, 102, 241, 0.3)'
                                  }`,
                                }}
                              >
                                <Sparkles size={12} />
                                {isRealBug ? 'REAL BUG' : isTestProblem ? 'TEST PROBLEM' : 'TRIAGED'}
                              </span>
                            ) : run.status === 'fail' ? (
                              <span style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 500 }}>Pending Triage</span>
                            ) : (
                              <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-dim)', fontSize: 12, fontWeight: 500 }}>
                            {run.run_timestamp || '—'}
                          </td>
                        </tr>

                        {/* Expanded Detail Panel */}
                        {isExpanded && (
                          <tr>
                            <td
                              colSpan={7}
                              style={{
                                padding: '24px 28px',
                                background: 'rgba(0, 0, 0, 0.45)',
                                borderBottom: '1px solid var(--border-subtle)',
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                                {/* Failure Stack / Error Details */}
                                {run.error_message && (
                                  <div
                                    style={{
                                      background: 'rgba(244, 63, 94, 0.05)',
                                      border: '1px solid rgba(244, 63, 94, 0.25)',
                                      borderRadius: 8,
                                      padding: 16,
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        color: 'var(--status-fail)',
                                        fontWeight: 700,
                                        fontSize: 13,
                                        marginBottom: 8,
                                      }}
                                    >
                                      <AlertTriangle size={16} />
                                      <span>Failure Stack / Error Message:</span>
                                    </div>
                                    <pre
                                      style={{
                                        fontSize: 12,
                                        color: '#fca5a5',
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-all',
                                        maxHeight: 180,
                                        overflowY: 'auto',
                                      }}
                                    >
                                      {run.error_message}
                                    </pre>
                                  </div>
                                )}

                                {/* Claude AI Failure Triage & Selector Healing Analysis */}
                                {run.ai_summary && (
                                  <div
                                    style={{
                                      background: 'rgba(99, 102, 241, 0.08)',
                                      border: '1px solid rgba(99, 102, 241, 0.3)',
                                      borderRadius: 8,
                                      padding: 18,
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        marginBottom: 10,
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <Sparkles size={16} color="var(--accent-cyan)" />
                                        <span style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: 14 }}>
                                          Claude AI Failure Triage
                                        </span>
                                      </div>
                                    </div>
                                    <p style={{ fontSize: 13, color: 'var(--text-main)', lineHeight: 1.6 }}>
                                      {run.ai_summary}
                                    </p>

                                    {/* Selector Healing Suggestion with Governance Disclaimer */}
                                    {run.healing_suggestion && (
                                      <div
                                        style={{
                                          marginTop: 14,
                                          padding: 14,
                                          borderRadius: 8,
                                          background: 'rgba(245, 158, 11, 0.08)',
                                          border: '1px solid rgba(245, 158, 11, 0.3)',
                                        }}
                                      >
                                        <div
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            fontSize: 12,
                                            fontWeight: 800,
                                            color: '#fbbf24',
                                            marginBottom: 6,
                                          }}
                                        >
                                          <ShieldAlert size={15} />
                                          <span>SELECTOR HEALING (HUMAN APPROVAL REQUIRED):</span>
                                        </div>
                                        <div
                                          style={{
                                            fontFamily: 'JetBrains Mono',
                                            fontSize: 12,
                                            color: '#fef3c7',
                                            background: 'rgba(0, 0, 0, 0.5)',
                                            padding: '8px 12px',
                                            borderRadius: 6,
                                          }}
                                        >
                                          {run.healing_suggestion}
                                        </div>
                                        <p
                                          style={{
                                            fontSize: 11,
                                            color: 'var(--text-dim)',
                                            marginTop: 6,
                                            fontStyle: 'italic',
                                          }}
                                        >
                                          * Governance Note: Self-healing suggestions must be reviewed and committed manually. The test platform strictly prohibits auto-committing fixes to codebase.
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Visual Artifacts: Failure Screenshot & HTML5 Video Player */}
                                {(screenshotUrl || videoUrl) && (
                                  <div
                                    style={{
                                      background: 'rgba(255, 255, 255, 0.02)',
                                      border: '1px solid var(--border-subtle)',
                                      borderRadius: 10,
                                      padding: 18,
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        fontSize: 13,
                                        fontWeight: 700,
                                        color: 'var(--text-main)',
                                        marginBottom: 16,
                                        paddingBottom: 10,
                                        borderBottom: '1px solid var(--border-subtle)',
                                      }}
                                    >
                                      <ImageIcon size={16} color="var(--accent-cyan)" />
                                      <span>Captured Media Artifacts (Failure Evidence):</span>
                                    </div>

                                    <div
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                                        gap: 20,
                                        alignItems: 'start',
                                      }}
                                    >
                                      {/* Screenshot Container with Click-to-Zoom */}
                                      {screenshotUrl && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                          <div
                                            style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'space-between',
                                            }}
                                          >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                                              <ImageIcon size={14} color="var(--accent-cyan)" />
                                              <span>Failure Screenshot</span>
                                            </div>
                                            <a
                                              href={screenshotUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                fontSize: 11,
                                                color: 'var(--accent-cyan)',
                                                textDecoration: 'none',
                                              }}
                                            >
                                              Open in tab <ExternalLink size={12} />
                                            </a>
                                          </div>

                                          <div
                                            onClick={() => setZoomedImage(screenshotUrl)}
                                            style={{
                                              position: 'relative',
                                              cursor: 'zoom-in',
                                              borderRadius: 8,
                                              overflow: 'hidden',
                                              border: '1px solid var(--border-subtle)',
                                              background: '#000',
                                              transition: 'transform 0.2s, border-color 0.2s',
                                            }}
                                          >
                                            <img
                                              src={screenshotUrl}
                                              alt={`Screenshot for ${run.test_name}`}
                                              style={{
                                                display: 'block',
                                                width: '100%',
                                                maxHeight: 280,
                                                objectFit: 'contain',
                                                background: '#0a0a0a',
                                              }}
                                            />
                                            <div
                                              style={{
                                                position: 'absolute',
                                                bottom: 8,
                                                right: 8,
                                                background: 'rgba(0, 0, 0, 0.75)',
                                                color: '#fff',
                                                padding: '4px 8px',
                                                borderRadius: 4,
                                                fontSize: 11,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                backdropFilter: 'blur(4px)',
                                              }}
                                            >
                                              <Maximize2 size={12} /> Click to Zoom
                                            </div>
                                          </div>
                                        </div>
                                      )}

                                      {/* Video Player Container */}
                                      {videoUrl && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                          <div
                                            style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'space-between',
                                            }}
                                          >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                                              <VideoIcon size={14} color="#f43f5e" />
                                              <span>Playwright Video Recording (.webm)</span>
                                            </div>
                                            <a
                                              href={videoUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                fontSize: 11,
                                                color: 'var(--accent-cyan)',
                                                textDecoration: 'none',
                                              }}
                                            >
                                              Download / Tab <ExternalLink size={12} />
                                            </a>
                                          </div>

                                          <div
                                            style={{
                                              borderRadius: 8,
                                              overflow: 'hidden',
                                              border: '1px solid var(--border-subtle)',
                                              background: '#000',
                                            }}
                                          >
                                            <video
                                              controls
                                              preload="metadata"
                                              style={{
                                                display: 'block',
                                                width: '100%',
                                                maxHeight: 280,
                                                background: '#0a0a0a',
                                              }}
                                            >
                                              <source src={videoUrl} type="video/webm" />
                                              Your browser does not support HTML5 video playback.
                                            </video>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* Raw File Paths footer */}
                                <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-dim)', flexWrap: 'wrap', fontWeight: 500 }}>
                                  {run.screenshot_path && (
                                    <span>
                                      📸 Stored Screenshot:{' '}
                                      <code style={{ color: 'var(--accent-cyan)' }}>{run.screenshot_path}</code>
                                    </span>
                                  )}
                                  {run.video_path && (
                                    <span>
                                      🎥 Stored Video:{' '}
                                      <code style={{ color: 'var(--accent-cyan)' }}>{run.video_path}</code>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* VIEW 2: LOAD TESTS (k6) */}
      {activeTab === 'load' && (
        <>
          {/* Load Tests KPI Summary Cards */}
          <section
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16,
              marginBottom: 32,
            }}
          >
            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  LOAD TEST RUNS
                </span>
                <Gauge size={18} color="var(--accent-cyan)" />
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8, color: 'var(--text-main)' }}>
                {loadRuns.length}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                Persisted in load_test_runs
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  PEAK VIRTUAL USERS
                </span>
                <Users size={18} color="#a855f7" />
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8, color: '#a855f7' }}>
                {latestLoadRun ? latestLoadRun.virtual_users : 0}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                Latest concurrency level
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  AVG RESPONSE TIME
                </span>
                <Zap size={18} color="#38bdf8" />
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8, color: '#38bdf8' }}>
                {latestLoadRun ? `${latestLoadRun.avg_response_ms} ms` : '—'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                Historical avg: {avgLoadLatency} ms
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  p95 LATENCY
                </span>
                <Clock size={18} color={latestLoadRun && latestLoadRun.p95_response_ms < 1500 ? 'var(--status-pass)' : 'var(--status-fail)'} />
              </div>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 800,
                  marginTop: 8,
                  color: latestLoadRun && latestLoadRun.p95_response_ms < 1500 ? 'var(--status-pass)' : 'var(--status-fail)',
                }}
              >
                {latestLoadRun ? `${latestLoadRun.p95_response_ms} ms` : '—'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                SLA Threshold: &lt; 1,500 ms
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                backdropFilter: 'blur(12px)',
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em' }}>
                  ERROR RATE
                </span>
                <Activity size={18} color={latestLoadRun && latestLoadRun.error_rate < 5 ? 'var(--status-pass)' : 'var(--status-fail)'} />
              </div>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 800,
                  marginTop: 8,
                  color: latestLoadRun && latestLoadRun.error_rate < 5 ? 'var(--status-pass)' : 'var(--status-fail)',
                }}
              >
                {latestLoadRun ? `${latestLoadRun.error_rate}%` : '—'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, fontWeight: 500 }}>
                SLA Threshold: &lt; 5.0%
              </div>
            </div>
          </section>

          {/* Load Test Run History Table */}
          <div
            style={{
              background: 'var(--bg-card)',
              backdropFilter: 'blur(12px)',
              borderRadius: 12,
              border: '1px solid var(--border-subtle)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '16px 24px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'rgba(255, 255, 255, 0.02)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Gauge size={16} color="var(--accent-cyan)" />
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-main)' }}>
                  k6 High-Concurrency Execution History
                </span>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 500 }}>
                Run with: <code style={{ color: 'var(--accent-cyan)' }}>npm run load:addie</code> or <code style={{ color: 'var(--accent-cyan)' }}>npm run load:verify</code>
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'rgba(255, 255, 255, 0.03)',
                  }}
                >
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>STATUS</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>APP</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>FLOW NAME</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>VUs</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>AVG LATENCY</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>p95 LATENCY</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>ERROR RATE</th>
                  <th style={{ padding: '16px 20px', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>TIMESTAMP</th>
                </tr>
              </thead>
              <tbody>
                {loadRuns.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-dim)' }}>
                      No k6 load test runs found. Run <code style={{ color: 'var(--accent-cyan)' }}>npm run load:verify</code> to ingest a test run.
                    </td>
                  </tr>
                ) : (
                  loadRuns.map((r) => {
                    const isPassed = r.status.toUpperCase() === 'PASS';
                    return (
                      <tr
                        key={r.id}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          transition: 'background 0.15s',
                        }}
                      >
                        <td style={{ padding: '16px 20px' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 10px',
                              borderRadius: 20,
                              fontSize: 12,
                              fontWeight: 700,
                              background: isPassed ? 'var(--status-pass-bg)' : 'var(--status-fail-bg)',
                              color: isPassed ? 'var(--status-pass)' : 'var(--status-fail)',
                              border: `1px solid ${isPassed ? 'var(--status-pass-border)' : 'var(--status-fail-border)'}`,
                            }}
                          >
                            {isPassed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                            {r.status.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: '16px 20px' }}>
                          <span
                            style={{
                              fontSize: 12,
                              fontFamily: 'JetBrains Mono',
                              padding: '3px 8px',
                              borderRadius: 6,
                              background: 'rgba(255, 255, 255, 0.08)',
                              color: 'var(--accent-cyan)',
                              fontWeight: 600,
                            }}
                          >
                            {r.app_name}
                          </span>
                        </td>
                        <td style={{ padding: '16px 20px', fontFamily: 'JetBrains Mono', fontSize: 13, color: 'var(--text-main)', fontWeight: 600 }}>
                          {r.flow_name}
                        </td>
                        <td style={{ padding: '16px 20px', fontWeight: 700, color: 'var(--text-main)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Users size={14} color="var(--text-dim)" />
                            {r.virtual_users}
                          </span>
                        </td>
                        <td style={{ padding: '16px 20px', color: 'var(--text-muted)', fontSize: 13, fontWeight: 600 }}>
                          {r.avg_response_ms} ms
                        </td>
                        <td style={{ padding: '16px 20px', fontSize: 13, fontWeight: 700, color: r.p95_response_ms < 1500 ? 'var(--status-pass)' : 'var(--status-fail)' }}>
                          {r.p95_response_ms} ms
                        </td>
                        <td style={{ padding: '16px 20px', fontSize: 13, fontWeight: 700, color: r.error_rate < 5 ? 'var(--status-pass)' : 'var(--status-fail)' }}>
                          {r.error_rate}%
                        </td>
                        <td style={{ padding: '16px 20px', color: 'var(--text-dim)', fontSize: 12, fontWeight: 500 }}>
                          {r.timestamp}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Lightbox Modal for Zoomed Screenshot */}
      {zoomedImage && (
        <div
          onClick={() => setZoomedImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(8px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            cursor: 'zoom-out',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: '92vw',
              maxHeight: '92vh',
              borderRadius: 12,
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              background: '#000',
            }}
          >
            <button
              onClick={() => setZoomedImage(null)}
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'rgba(0, 0, 0, 0.7)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                zIndex: 10,
              }}
            >
              <X size={20} />
            </button>
            <img
              src={zoomedImage}
              alt="Zoomed Failure Screenshot"
              style={{
                display: 'block',
                maxWidth: '90vw',
                maxHeight: '85vh',
                objectFit: 'contain',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
