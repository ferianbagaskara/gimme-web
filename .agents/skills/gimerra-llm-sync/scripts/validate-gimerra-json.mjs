#!/usr/bin/env node
import fs from 'node:fs';

const MAX_BYTES = 10 * 1024 * 1024;
const VALID_STATUS = new Set([
  'Not Started', 'Playing', 'On Hold', 'Completed',
  'Abandoned', 'Replay Later', 'N/A — Software',
]);
const VALID_RATING = new Set([
  'S — Best', 'A — Great', 'B — Good', 'C — Bad',
  'D — Trash', 'N/A — Software', 'N/A — Not Started',
]);
const VALID_PRIORITY = new Set([
  '', 'P1 — Must Play', 'P2 — High', 'P3 — Medium',
  'P4 — Low', 'P5 — Optional', 'N/A — Software',
]);

function assertNoDuplicateKeys(rawText) {
  const len = rawText.length;
  let pos = 0;

  function skipWs() {
    while (pos < len) {
      const c = rawText.charCodeAt(pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) pos += 1;
      else break;
    }
  }

  function parseString() {
    const start = pos;
    pos += 1;
    while (pos < len) {
      const c = rawText.charCodeAt(pos);
      if (c === 34) {
        pos += 1;
        return JSON.parse(rawText.slice(start, pos));
      }
      if (c === 92) {
        pos += rawText.charCodeAt(pos + 1) === 117 ? 6 : 2;
        continue;
      }
      pos += 1;
    }
    throw new SyntaxError('Unterminated string');
  }

  function scanValue(path) {
    skipWs();
    const c = rawText.charCodeAt(pos);
    if (c === 123) {
      pos += 1;
      skipWs();
      if (rawText.charCodeAt(pos) === 125) {
        pos += 1;
        return;
      }
      const seen = new Set();
      while (pos < len) {
        skipWs();
        const key = parseString();
        if (seen.has(key)) throw new SyntaxError(`Duplicate JSON key "${key}" at ${path}`);
        seen.add(key);
        skipWs();
        pos += 1; // ':'
        scanValue(`${path}.${key}`);
        skipWs();
        const sep = rawText.charCodeAt(pos);
        pos += 1;
        if (sep === 125) return;
      }
      return;
    }
    if (c === 91) {
      pos += 1;
      skipWs();
      if (rawText.charCodeAt(pos) === 93) {
        pos += 1;
        return;
      }
      let idx = 0;
      while (pos < len) {
        scanValue(`${path}[${idx}]`);
        idx += 1;
        skipWs();
        const sep = rawText.charCodeAt(pos);
        pos += 1;
        if (sep === 93) return;
      }
      return;
    }
    if (c === 34) {
      parseString();
      return;
    }
    while (pos < len) {
      const ch = rawText.charCodeAt(pos);
      if (ch === 44 || ch === 125 || ch === 93 || ch === 32 || ch === 9 || ch === 10 || ch === 13) break;
      pos += 1;
    }
  }

  scanValue('$');
}

const target = process.argv[2] || 'example-gimerra-data.json';
if (!fs.existsSync(target)) {
  console.error(`[GIMERRA-JSON] File not found: ${target}`);
  process.exit(1);
}

const rawText = fs.readFileSync(target, 'utf8');
if (Buffer.byteLength(rawText, 'utf8') > MAX_BYTES) {
  console.error('[GIMERRA-JSON] Validation failed: file exceeds 10 MiB limit.');
  process.exit(1);
}

let data;
try {
  data = JSON.parse(rawText);
  assertNoDuplicateKeys(rawText);
} catch (err) {
  console.error(`[GIMERRA-JSON] Invalid JSON: ${err.message}`);
  process.exit(1);
}

const errors = [];

if (data.schemaVersion !== 1) errors.push('schemaVersion must be 1');
if (data.datasetId !== undefined && (typeof data.datasetId !== 'string' || !data.datasetId.trim() || data.datasetId.length > 128)) {
  errors.push('datasetId must be a non-empty string (max 128 chars) when present');
}
if (data.revision !== undefined && (typeof data.revision !== 'number' || !Number.isSafeInteger(data.revision) || data.revision < 0)) {
  errors.push('revision must be a non-negative integer when present');
}
if (!data.settings?.currency) errors.push('settings.currency is required');
if (!Array.isArray(data.games)) errors.push('games must be an array');

const ids = new Set();
for (const [i, g] of (data.games || []).entries()) {
  const ctx = `games[${i}] (${g?.name || 'unnamed'})`;
  if (!g.id || typeof g.id !== 'string' || ids.has(g.id)) errors.push(`${ctx}: missing or duplicate id`);
  ids.add(g.id);
  if (!g.name || typeof g.name !== 'string') errors.push(`${ctx}: invalid name`);
  if (!VALID_STATUS.has(g.backlogStatus)) errors.push(`${ctx}: invalid backlogStatus "${g.backlogStatus}"`);
  if (!VALID_RATING.has(g.myRating)) errors.push(`${ctx}: invalid myRating "${g.myRating}"`);
  if (!VALID_PRIORITY.has(g.playPriority)) errors.push(`${ctx}: invalid playPriority "${g.playPriority}"`);
  if (typeof g.boughtPrice !== 'number' || Number.isNaN(g.boughtPrice) || g.boughtPrice < 0) {
    errors.push(`${ctx}: boughtPrice must be a non-negative number`);
  }
  if (!Array.isArray(g.category)) errors.push(`${ctx}: category must be an array`);
  if (g.backlogStatus === 'N/A — Software') {
    if (g.myRating !== 'N/A — Software' || g.playPriority !== 'N/A — Software') {
      errors.push(`${ctx}: N/A — Software must sync myRating and playPriority`);
    }
  }
}

if (errors.length > 0) {
  console.error('[GIMERRA-JSON] Validation failed:');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`[GIMERRA-JSON] Valid! Checked ${data.games.length} entries in ${target}.`);
