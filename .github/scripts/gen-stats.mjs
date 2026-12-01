import fs from 'node:fs';
import path from 'node:path';

const token = process.env.GITHUB_TOKEN;
const user = process.env.GITHUB_OWNER || 'iampaulc';
const outDir = process.env.OUT_DIR || 'dist';

if (!token) {
  console.error('GITHUB_TOKEN is required');
  process.exit(1);
}

const query = `
query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'iampaulc-profile-stats',
  },
  body: JSON.stringify({ query, variables: { login: user } }),
});

const json = await res.json();
if (json.errors) {
  console.error(json.errors);
  process.exit(1);
}

const u = json.data.user;
const repos = u.repositories.nodes;
const totalStars = repos.reduce((s, r) => s + r.stargazerCount, 0);
const totalCommits =
  u.contributionsCollection.totalCommitContributions +
  u.contributionsCollection.restrictedContributionsCount;
const totalPRs = u.contributionsCollection.totalPullRequestContributions;
const totalRepos = u.repositories.totalCount;

const langMap = new Map();
for (const r of repos) {
  for (const edge of r.languages.edges) {
    const prev = langMap.get(edge.node.name) || { size: 0, color: edge.node.color || '#3B82F6' };
    prev.size += edge.size;
    langMap.set(edge.node.name, prev);
  }
}

const sortedLangs = [...langMap.entries()]
  .sort((a, b) => b[1].size - a[1].size)
  .slice(0, 6);
const totalLangSize = sortedLangs.reduce((s, [, v]) => s + v.size, 0) || 1;

function makeStatsSvg(theme) {
  const isDark = theme === 'dark';
  const title = isDark ? '#F0F6FC' : '#1F2328';
  const label = isDark ? '#8B949E' : '#57606A';
  const val = isDark ? '#E6EDF3' : '#1F2328';
  const accent = isDark ? '#3B82F6' : '#2563EB';
  const line = isDark ? '#21262D' : '#E5E9EF';

  const rows = [
    ['Total Stars', totalStars],
    ['Commits (this year)', totalCommits],
    ['Pull Requests', totalPRs],
    ['Public & Private Repos', totalRepos],
    ['Followers', u.followers.totalCount],
  ];

  const rowsSvg = rows
    .map(
      ([k, v], i) => `
    <text x="16" y="${58 + i * 24}" class="sans" font-size="13" fill="${label}">${k}</text>
    <text x="364" y="${58 + i * 24}" text-anchor="end" class="mono" font-size="13" font-weight="600" fill="${val}">${v}</text>`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 175" width="380" height="175" role="img" aria-label="GitHub Stats">
  <defs>
    <style>
      .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; }
      .mono { font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace; }
    </style>
  </defs>
  <rect x="0" y="0" width="380" height="2.5" rx="1.25" fill="${accent}"/>
  <text x="16" y="26" class="sans" font-size="15" font-weight="600" fill="${title}">GitHub Stats</text>
  <line x1="16" y1="36" x2="364" y2="36" stroke="${line}" stroke-width="1"/>
  ${rowsSvg}
</svg>`;
}

function makeLangsSvg(theme) {
  const isDark = theme === 'dark';
  const title = isDark ? '#F0F6FC' : '#1F2328';
  const label = isDark ? '#C9D1D9' : '#24292F';
  const muted = isDark ? '#8B949E' : '#57606A';
  const accent = isDark ? '#3B82F6' : '#2563EB';
  const line = isDark ? '#21262D' : '#E5E9EF';

  let barX = 16;
  const barW = 348;
  const barSegs = sortedLangs
    .map(([name, info]) => {
      const w = Math.max(4, (info.size / totalLangSize) * barW);
      const seg = `<rect x="${barX.toFixed(1)}" y="48" width="${w.toFixed(1)}" height="8" rx="2" fill="${info.color}"/>`;
      barX += w;
      return seg;
    })
    .join('');

  const itemsSvg = sortedLangs
    .map(([name, info], i) => {
      const col = i % 2 === 0 ? 16 : 200;
      const row = Math.floor(i / 2);
      const y = 84 + row * 28;
      const pct = ((info.size / totalLangSize) * 100).toFixed(1);
      return `
    <circle cx="${col + 5}" cy="${y - 4}" r="4.5" fill="${info.color}"/>
    <text x="${col + 16}" y="${y}" class="sans" font-size="12.5" fill="${label}">${name} <tspan fill="${muted}" class="mono" font-size="11">${pct}%</tspan></text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 175" width="380" height="175" role="img" aria-label="Top Languages">
  <defs>
    <style>
      .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; }
      .mono { font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace; }
    </style>
  </defs>
  <rect x="0" y="0" width="380" height="2.5" rx="1.25" fill="${accent}"/>
  <text x="16" y="26" class="sans" font-size="15" font-weight="600" fill="${title}">Top Languages</text>
  <line x1="16" y1="36" x2="364" y2="36" stroke="${line}" stroke-width="1"/>
  ${barSegs}
  ${itemsSvg}
</svg>`;
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'stats-dark.svg'), makeStatsSvg('dark'));
fs.writeFileSync(path.join(outDir, 'stats-light.svg'), makeStatsSvg('light'));
fs.writeFileSync(path.join(outDir, 'langs-dark.svg'), makeLangsSvg('dark'));
fs.writeFileSync(path.join(outDir, 'langs-light.svg'), makeLangsSvg('light'));
console.log('Generated stats & langs SVGs in', outDir);
