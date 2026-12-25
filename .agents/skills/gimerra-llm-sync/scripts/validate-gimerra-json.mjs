#!/usr/bin/env node
import fs from 'node:fs';

const VALID_STATUS = new Set([
  'Not Started', 'Playing', 'On Hold', 'Completed',
  'Abandoned', 'Replay Later', 'N/A — Software',
]);
const VALID_RATING = new Set([
  'S — Best', 'A — Great', 'B — Good', 'C — Bad',
  'D — Trash', 'N/A — Software', 'N/A — Not Started',
]);
const VALID_PRIORITY = new Set([
  '', 'S — Must Play', 'A — Highly Interested', 'B — Worth Playing',
  'C — Low Priority', 'D — Optional', 'N/A — Software',
]);

const target = process.argv[2] || 'example-gimerra-data.json';
if (!fs.existsSync(target)) {
  console.error(`[GIMERRA-JSON] File not found: ${target}`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(target, 'utf8'));
const errors = [];

if (data.schemaVersion !== 1) errors.push('schemaVersion must be 1');
if (!data.settings?.currency) errors.push('settings.currency is required');
if (!Array.isArray(data.games)) errors.push('games must be an array');

const ids = new Set();
for (const [i, g] of (data.games || []).entries()) {
  const ctx = `games[${i}] (${g?.name || 'unnamed'})`;
  if (!g.id || ids.has(g.id)) errors.push(`${ctx}: missing or duplicate id`);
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
