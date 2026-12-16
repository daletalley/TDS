/* Runs every app's checks, rules first and then the browser: node tests/app-checks.cjs [app ...] */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const apps = process.argv.slice(2).length ? process.argv.slice(2) : ['inventory', 'list-cleaner', 'spaces', 'cookbook', 'cookbook-library'];
let failed = 0;
for (const app of apps) {
  for (const [kind, args] of [['rules', ['--test', `${app}-domain.mjs`]], ['browser', [`${app}.cjs`]]]) {
    const run = spawnSync(process.execPath, args, { cwd: path.join(__dirname, 'apps'), encoding: 'utf8' });
    if (run.status === 0) console.log(`PASS ${app} ${kind}`);
    else { failed++; console.log(`FAIL ${app} ${kind}\n${(run.stdout + run.stderr).trim().split('\n').slice(-25).join('\n')}`); }
  }
}
process.exitCode = failed ? 1 : 0;
