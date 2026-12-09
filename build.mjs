// Assemble client.js from authored fragments and verify the artifact contract.
// Usage: node build.mjs   (node from the DSH runtime or any Node >= 20)
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = new URL('./src/client/', import.meta.url);
const OUT = new URL('./client.js', import.meta.url);
const ORDER = [
  '00-head.js',
  '10-style.js',
  '20-ui.js',
  '30-store.js',
  '40-dashboard.js',
  '50-products.js',
  '60-releases.js',
  '70-channels.js',
  '80-candidates.js',
  '90-tail.js',
];

const missing = [];
const chunks = ORDER.map((name) => {
  try {
    return readFileSync(new URL(name, DIR), 'utf8').replace(/\s+$/, '') + '\n';
  } catch {
    missing.push(name);
    return '';
  }
});

if (missing.length > 0) {
  console.error('[build] missing fragments: ' + missing.join(', '));
  process.exit(1);
}

const output = chunks.join('\n');
writeFileSync(OUT, output, 'utf8');
const bytes = statSync(OUT).size;

// 1) Required artifact markers.
const REQUIRED = [
  ['module loader', 'window.__ModuleLoader__.load'],
  ['package id', "id: 'dsh-ai-product-workbench'"],
  ['factory require', 'factory(require)'],
  ['react via host', "require('react')"],
  ['locale registration', 'ctx.locale.register'],
  ['main panel key', "key: 'ai-product-workbench'"],
  ['sidebar panellist', "name: 'sidebar.panellist'"],
  ['sidebar panel id', "id: 'ai-product-workbench'"],
  ['hero options', "name: 'conversation.hero.options'"],
  ['layout selectPanel', 'ctx.layout.selectPanel'],
  ['write header constant', "WRITE_HEADER = 'x-ai-product-workbench'"],
  ['write header usage', "headers[WRITE_HEADER] = '1'"],
  ['state endpoint', "awApi('/state')"],
  ['publish endpoint', "'/publish'"],
  ['retry endpoint', "/retry'"],
  ['unpublish endpoint', "/unpublish'"],
  ['sync endpoint', "/sync'"],
  ['suggestions endpoint', "'/suggestions'"],
  ['dashboard view', 'AwDashboardView'],
  ['products view', 'AwProductsView'],
  ['releases view', 'AwReleasesView'],
  ['channels view', 'AwChannelsView'],
  ['candidates view', 'AwCandidatesView'],
  ['reduced motion', 'prefers-reduced-motion'],
  ['dialog semantics', "role: 'dialog'"],
];

const absent = REQUIRED.filter((entry) => output.indexOf(entry[1]) === -1);
if (absent.length > 0) {
  console.error('[build] artifact is missing required markers:');
  for (const entry of absent) console.error('  - ' + entry[0] + '  (expected: ' + entry[1] + ')');
  process.exit(1);
}

// 2) Forbidden patterns: no imports, iframes, CDN, or extra package requires.
const FORBIDDEN = [
  ['ES import statement', /^\s*import\s+/m],
  ['iframes', /<iframe/i],
  ['CDN reference', /https?:\/\/[^'"\s]*(?:cdn\.|unpkg\.|jsdelivr\.)/i],
  ['document.write', /document\.write\s*\(/],
];

const violations = FORBIDDEN.filter((entry) => entry[1].test(output));
if (violations.length > 0) {
  console.error('[build] artifact contains forbidden patterns:');
  for (const entry of violations) console.error('  - ' + entry[0]);
  process.exit(1);
}

const requires = [...output.matchAll(/require\((['"])([^'"]+)\1\)/g)].map((match) => match[2]);
const disallowed = [...new Set(requires)].filter((id) => id !== 'react');
if (disallowed.length > 0) {
  console.error('[build] only require("react") is allowed, found: ' + disallowed.join(', '));
  process.exit(1);
}

// 3) Syntax check with the running Node binary.
// stdio: 'inherit' keeps the check usable inside the DSH sandbox (piped stdio
// is blocked there), while still surfacing syntax errors to the console.
const check = spawnSync(process.execPath, ['--check', fileURLToPath(OUT)], {
  stdio: 'inherit',
});
if (check.error) {
  console.error('[build] could not run node --check: ' + check.error.message);
  process.exit(1);
}
if (check.status !== 0) {
  console.error('[build] node --check failed (see error above)');
  process.exit(1);
}

const lines = output.split('\n').length - 1;
console.log('[build] client.js ' + bytes + ' bytes · ' + lines + ' lines · ' + ORDER.length + ' fragments');
console.log('[build] markers ok (' + REQUIRED.length + ' required) · require("react") only · node --check passed');
