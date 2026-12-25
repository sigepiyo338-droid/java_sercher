import fs from 'node:fs';
import path from 'node:path';

const type = process.argv[2] || 'patch';
const summary = process.argv[3] || '機能改善・不具合修正';

if (!['major', 'minor', 'patch'].includes(type)) {
  console.error('Usage: node scripts/bump-version.mjs [major|minor|patch] [summary]');
  process.exit(1);
}

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const changelogPath = path.join(root, 'CHANGELOG.md');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const [major, minor, patch] = pkg.version.split('.').map(Number);

const nextVersion =
  type === 'major'
    ? `${major + 1}.0.0`
    : type === 'minor'
      ? `${major}.${minor + 1}.0`
      : `${major}.${minor}.${patch + 1}`;

pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

const today = new Date().toISOString().slice(0, 10);
const entry = `\n## [${nextVersion}] - ${today}\n\n### Changed\n- ${summary}\n`;

if (fs.existsSync(changelogPath)) {
  const existing = fs.readFileSync(changelogPath, 'utf8');
  const marker = '<!-- NEXT_VERSION -->';
  if (existing.includes(marker)) {
    fs.writeFileSync(changelogPath, existing.replace(marker, `${marker}${entry}`), 'utf8');
  } else {
    fs.writeFileSync(changelogPath, existing + entry, 'utf8');
  }
}

console.log(`Version bumped: ${major}.${minor}.${patch} -> ${nextVersion}`);
