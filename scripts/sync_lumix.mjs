#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_URL = 'https://raw.githubusercontent.com/iampaulc/open-camera-firmware/main/models.json';
const README_PATH = path.resolve(process.cwd(), 'README.md');
const SVG_PATHS = [
  path.resolve(process.cwd(), 'assets/repo-lumix-dark.svg'),
  path.resolve(process.cwd(), 'assets/repo-lumix-light.svg'),
];
const START_MARKER = '<!-- LUMIX_ARCHIVE_START -->';
const END_MARKER = '<!-- LUMIX_ARCHIVE_END -->';

const res = await fetch(SOURCE_URL);
if (!res.ok) throw new Error(`Failed to fetch ${SOURCE_URL}: HTTP ${res.status}`);
const data = await res.json();

const models = Array.isArray(data.models) ? data.models : [];
if (models.length === 0) {
  throw new Error('Parsed 0 models from models.json — aborting.');
}

const owner = data.githubOwner || 'iampaulc';
const repoUrl = (slug) => `https://github.com/${owner}/${slug}`;
const formatItem = (m) => (m.repo ? `[${m.model}](${repoUrl(m.repo)})` : m.model);

const cfwFull = models.filter((m) => m.support === 'CFW-FULL');
const plaintext = models.filter((m) => m.support === 'PLAINTEXT');
const readOnly = models.filter((m) => m.support === 'READ-ONLY');

const groups = [
  { label: 'Lumix Micro Four Thirds (G / GF / GH / GX / GM)', test: (m) => m.brand === 'lumix' && m.group === 'mft', items: [] },
  { label: 'Lumix Travel Zoom (TZ / ZS)', test: (m) => m.brand === 'lumix' && m.group === 'travel', items: [] },
  { label: 'Lumix Enthusiast &amp; Bridge (LX / FZ)', test: (m) => m.brand === 'lumix' && m.group === 'enthusiast', items: [] },
  { label: 'Lumix Rugged (FT / TS)', test: (m) => m.brand === 'lumix' && m.group === 'rugged', items: [] },
  { label: 'Lumix Compact (FS / FX / FH / FP / LS / S / ZX)', test: (m) => m.brand === 'lumix' && m.group === 'compact', items: [] },
  { label: 'Leica (Panasonic-OEM UPD)', test: (m) => m.brand === 'leica', items: [] },
  { label: 'Fujifilm (.DAT / Method-4 LZSS &amp; LENGTH=)', test: (m) => m.brand === 'fujifilm', items: [] },
  { label: 'Nikon (XOR + nkpack)', test: (m) => m.brand === 'nikon', items: [] },
  { label: 'Other / Rebadged', test: () => true, items: [] },
];

for (const m of [...cfwFull, ...plaintext]) {
  const g = groups.find((gr) => gr.test(m));
  g.items.push(formatItem(m));
}

const rows = groups
  .filter((g) => g.items.length > 0)
  .map((g) => `  | **${g.label}** | ${g.items.join(' · ')} |`);

if (readOnly.length > 0) {
  rows.push(`  | **Partial \`encMode=3\` *(Read-only, No CFW)*** | ${readOnly.map(formatItem).join(' · ')} |`);
}

const breakdown = [`${cfwFull.length} CFW-FULL`, `${readOnly.length} Read-Only`];
if (plaintext.length > 0) breakdown.push(`${plaintext.length} Plaintext`);

const block = [
  START_MARKER,
  '<details>',
  `  <summary><strong>Open Camera Firmware Reverse-Engineering Archive</strong> — ${models.length} models (${breakdown.join(', ')}) &amp; Ghidra C decompilations</summary>`,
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

const updatedReadme = current.slice(0, startIdx) + block + current.slice(endIdx + END_MARKER.length);
if (updatedReadme !== current) {
  fs.writeFileSync(README_PATH, updatedReadme, 'utf8');
  console.log(`Updated README.md: ${models.length} models (${breakdown.join(', ')}).`);
} else {
  console.log(`README.md already up to date (${models.length} models).`);
}

for (const svgPath of SVG_PATHS) {
  if (!fs.existsSync(svgPath)) continue;
  const svg = fs.readFileSync(svgPath, 'utf8');
  const nextSvg = svg
    .replace(/JavaScript · \d+ models/, `JavaScript · ${models.length} models`)
    .replace(/firmwares \([^)]+\)\./, `firmwares (${models.length} models · ${cfwFull.length} CFW).`);
  if (nextSvg !== svg) {
    fs.writeFileSync(svgPath, nextSvg, 'utf8');
    console.log(`Updated ${path.basename(svgPath)}.`);
  } else {
    console.log(`${path.basename(svgPath)} already up to date.`);
  }
}
