const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { supabaseConfigured, insertReport, fetchRecentReports } = require('./reportsDb');

const DATA_DIR = path.join(__dirname, 'data');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.jsonl');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sessionIdFor(reporterSocketId, reportedSocketId) {
  if (!reporterSocketId || !reportedSocketId) return null;
  const ids = [reporterSocketId, reportedSocketId].sort();
  return `${ids[0]}:${ids[1]}`;
}

function buildRecord(input) {
  return {
    id: randomUUID(),
    reporterSocketId: input.reporterSocketId,
    reportedSocketId: input.reportedSocketId,
    category: input.category || input.reason || 'other',
    timestamp: input.timestamp || Date.now(),
    reporterProfile: input.reporterProfile || null,
    reportedProfile: input.reportedProfile || null,
    sessionId: input.sessionId || sessionIdFor(input.reporterSocketId, input.reportedSocketId),
    status: 'new',
  };
}

function saveReportJsonl(record) {
  ensureDataDir();
  fs.appendFileSync(REPORTS_FILE, `${JSON.stringify(record)}\n`, 'utf8');
  console.log('[Reports:JSONL] saved', record.id, record.category);
}

function readRecentReportsJsonl(limit = 50) {
  ensureDataDir();
  if (!fs.existsSync(REPORTS_FILE)) return [];

  return fs
    .readFileSync(REPORTS_FILE, 'utf8')
    .split('\n')
    .filter(Boolean)
    .slice(-limit)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .reverse();
}

/**
 * Primary: Supabase. Fallback: JSONL (ephemeral on Render). Always attempt email after save.
 */
async function saveReport(input) {
  const record = buildRecord(input);

  if (supabaseConfigured()) {
    try {
      const saved = await insertReport(record);
      await notifyReportEmail(saved || record);
      return saved || record;
    } catch (err) {
      console.error('[Reports:Supabase] insert failed, falling back to JSONL', err.message);
    }
  } else {
    console.warn('[Reports] SUPABASE_URL not set — using JSONL only (not durable on Render)');
  }

  saveReportJsonl(record);
  await notifyReportEmail(record);
  return record;
}

async function readRecentReports(limit = 50) {
  if (supabaseConfigured()) {
    try {
      const rows = await fetchRecentReports(limit);
      if (rows) return rows;
    } catch (err) {
      console.error('[Reports:Supabase] fetch failed, falling back to JSONL', err.message);
    }
  }
  return readRecentReportsJsonl(limit);
}

const { sendReportAlert, reportEmailConfig } = require('./reportEmail');

async function notifyReportEmail(record) {
  const config = reportEmailConfig();
  if (!config) return;
  const ok = await sendReportAlert(config, record.id, supabaseConfigured());
  if (!ok) console.warn('[Reports] alert delivery not confirmed');
}

function getReportBackendStatus() {
  return {
    supabase: supabaseConfigured(),
    email: Boolean(reportEmailConfig()),
    jsonlFallback: true,
  };
}

module.exports = {
  saveReport,
  readRecentReports,
  notifyReportEmail,
  sessionIdFor,
  getReportBackendStatus,
};
