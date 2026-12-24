#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve(process.cwd(), 'src');
const BANNED_PATTERNS = [
  { name: 'Backdrop blur / glassmorphism', regex: /backdrop-blur/g },
  { name: 'Heavy drop shadow', regex: /\bshadow-(md|lg|xl|2xl)\b/g },
  { name: 'Background gradient', regex: /\bbg-gradient-/g },
  { name: 'Raw UI emoji', regex: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu },
  { name: 'White text on bright pill', regex: /(bg-coral|bg-tier-s|bg-tier-a|bg-tier-b|#FF8A4C|#FDE047|#34D399|#38BDF8)[^"']*text-white/g },
];

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(tsx?|css)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

const files = walk(SRC_DIR);
let violations = 0;

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    for (const rule of BANNED_PATTERNS) {
      if (rule.regex.test(line)) {
        violations++;
        const rel = path.relative(process.cwd(), file);
        console.error(`[UI-UNSLOP] ${rel}:${idx + 1} — ${rule.name}`);
      }
      rule.regex.lastIndex = 0;
    }
  });
}

if (violations > 0) {
  console.error(`\nFailed with ${violations} anti-slop violation(s).`);
  process.exit(1);
}
console.log(`[UI-UNSLOP] Clean! Scanned ${files.length} file(s) with 0 violations.`);
