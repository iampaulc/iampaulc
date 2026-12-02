#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_URL = 'https://raw.githubusercontent.com/iampaulc/open-camera-firmware/main/README.md';
const README_PATH = path.resolve(process.cwd(), 'README.md');
const START_MARKER = '<!-- LUMIX_ARCHIVE_START -->';
const END_MARKER = '<!-- LUMIX_ARCHIVE_END -->';

const res = await fetch(SOURCE_URL);
if (!res.ok) throw new Error(`Failed to fetch ${SOURCE_URL}: HTTP ${res.status}`);
const src = await res.text();

// Parse Verified Camera Compatibility table rows
const verifiedSection = (src.split('## Verified Camera Compatibility')[1] || '').split(/\r?\n---\r?\n/)[0];
const verified = [];
for (const line of verifiedSection.split(/\r?\n/)) {
  if (!line.startsWith('| **')) continue;
  const cols = line.split('|').map(c => c.trim()).filter(Boolean);
  if (cols.length < 5) continue;
  const rawName = cols[0].replace(/\*\*/g, '').replace(/\*\(.*?\)\*/g, '').trim();
  const repoCol = cols.find(c => /\[[^\]]+-firmware-tools\]\(https?:\/\/[^\)]+\)/.test(c));
  if (!repoCol) continue;
  const repoMatch = repoCol.match(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/);
  if (!repoMatch) continue;
  verified.push({ name: rawName, repoName: repoMatch[1], url: repoMatch[2] });
}

// Parse Partial Support encMode=3 table rows
const partialSection = (src.split('### Partial Support')[1] || '').split(/\r?\n---\r?\n/)[0];
const partial = [];
for (const line of partialSection.split(/\r?\n/)) {
  if (!line.startsWith('| **')) continue;
  const cols = line.split('|').map(c => c.trim()).filter(Boolean);
  if (cols.length < 2) continue;
  const rawName = cols[0].replace(/\*\*/g, '').trim();
  partial.push(rawName);
}

if (verified.length === 0) {
  throw new Error('Parsed 0 verified models from lumix-upd-toolkit README — aborting.');
}

const groups = [
  { label: 'Micro Four Thirds (G / GF / GH / GX)', test: n => /^DMC-G(H|F|X|[0-9])/i.test(n), items: [] },
  { label: 'Travel Zoom (TZ / ZS)', test: n => /^DMC-(TZ|ZS)/i.test(n), items: [] },
  { label: 'Enthusiast &amp; Bridge (LX / FZ)', test: n => /^DMC-(LX|FZ)/i.test(n), items: [] },
  { label: 'Rugged (FT / TS)', test: n => /^DMC-(FT|TS)/i.test(n), items: [] },
  { label: 'Compact (FS / FX / ZX)', test: n => /^DMC-(FS|FX|ZX)/i.test(n), items: [] },
  { label: 'Leica (Rebadged Venus Engine)', test: n => /^Leica/i.test(n), items: [] },
  { label: 'Fujifilm (.DAT / Method-4 LZSS &amp; LENGTH=)', test: (n, u) => u.includes('fujifilm-'), items: [] },
  { label: 'Other / Rebadged', test: () => true, items: [] },
];

for (const m of verified) {
  const g = groups.find(gr => gr.test(m.name, m.url));
  g.items.push(`[${m.name}](${m.url})`);
}

const rows = groups
  .filter(g => g.items.length > 0)
  .map(g => `  | **${g.label}** | ${g.items.join(' · ')} |`);

if (partial.length > 0) {
  rows.push(`  | **Partial \`encMode=3\` *(Read-only, No CFW)*** | ${partial.join(' · ')} |`);
}

const summarySuffix = partial.length > 0
  ? `${verified.length} verified models (+ ${partial.length} partial \`encMode=3\`) &amp; full Ghidra C decompilations`
  : `${verified.length} verified models &amp; full Ghidra C decompilations`;

const block = [
  START_MARKER,
  '<details>',
  `  <summary><strong>Open Camera Firmware Reverse-Engineering Archive</strong> — ${summarySuffix}</summary>`,
  '  <br />',
  '',
  '  | Series | Models &amp; Repositories |',
  '  | :--- | :--- |',
  ...rows,
  '',
  '</details>',
  END_MARKER,
].join('\n');

const current = fs.readFileSync(README_PATH, 'utf8');
const startIdx = current.indexOf(START_MARKER);
const endIdx = current.indexOf(END_MARKER);
if (startIdx === -1 || endIdx === -1) {
  throw new Error('Could not find LUMIX_ARCHIVE markers in README.md');
}

const updated = current.slice(0, startIdx) + block + current.slice(endIdx + END_MARKER.length);
if (updated !== current) {
  fs.writeFileSync(README_PATH, updated, 'utf8');
  console.log(`Updated README.md with ${verified.length} verified models and ${partial.length} partial models.`);
} else {
  console.log(`README.md already up to date (${verified.length} verified, ${partial.length} partial).`);
}
