import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
const read = file => readFileSync(file, 'utf8');
assert.ok(existsSync('devenv.nix'), 'devenv is the build entry point');
assert.ok(!existsSync('flake.nix'), 'no parallel flake build definition');
assert.match(read('tv'), /exec devenv shell -- tv "\$@"/);
assert.doesNotMatch(read('tools/tv.mjs'), /'flake'|path:\./);
assert.ok(!existsSync('tests/playback.mjs'), 'Chrome-only decoder test was removed');
assert.doesNotMatch(read('devenv.nix'), /scripts\.decoder-test|tests\/playback\.mjs/);
const workflow = read('.github/workflows/tv.yml');
assert.doesNotMatch(workflow, /TV_RUNNER_GROUP|github\.ref_protected|GITHUB_REF_PROTECTED/,
  'a private main push needs neither a runner variable nor branch protection');
assert.doesNotMatch(workflow, /github\.run_attempt\s*==\s*1|\$GITHUB_RUN_ATTEMPT"\s*==\s*1/,
  'explicit reruns must schedule deployment too');
assert.match(workflow, /git diff --name-only "\$BEFORE" "\$GITHUB_SHA" -- app\/ assets\/icon\.svg\s*\)/,
  'compare the app and packaged icon across the entire push');
const checkJob = workflow.split('\n  check:')[1].split('\n  deploy:')[0];
assert.match(checkJob, /^    runs-on: ubuntu-24\.04$/m, 'all builds use hosted Ubuntu, including main pushes');
const checkCondition = checkJob.split('runs-on:')[0];
const deployCondition = workflow.split('\n  deploy:')[1].split('runs-on:')[0];
for (const condition of [checkCondition, deployCondition]) {
  assert.match(condition, /github\.actor_id == '2920345' && github\.triggering_actor == github\.actor/,
    'only the maintainer may start or repeat a job');
}
assert.match(checkCondition, /github\.event\.pull_request\.head\.repo\.id == github\.event\.repository\.id/);
assert.doesNotMatch(workflow, /pull_request_target|github\.event\.repository\.private/);
assert.match(workflow, /pull_request_creation_policy == "collaborators_only"/);
assert.match(deployCondition, /needs\.check\.outputs\.app_changed == 'true'/,
  'skip the LAN runner unless app files changed');
const lock = JSON.parse(read('devenv.lock'));
const pkgs = lock.nodes[lock.nodes[lock.root].inputs.nixpkgs].locked;
assert.equal(pkgs.rev, '048a61b1bf7f1d58f3103da0f7f4b2da8e5c261c', 'migration preserves nixpkgs');
assert.doesNotMatch(read('README.md'), /nix (run|build|develop)|nix flake check/);
const unchecked = spawnSync(process.execPath, ['tools/tv.mjs', 'check'], {encoding:'utf8', env:{PATH:''}});
assert.notEqual(unchecked.status, 0, 'raw Node entry cannot claim passing build checks');
assert.match(unchecked.stderr, /Launcher/);
const dir = mkdtempSync('/tmp/jffos-build-test-');
try {
  const project = join(dir, 'project with spaces'), bin = join(dir, 'bin');
  mkdirSync(project); mkdirSync(bin);
  writeFileSync(join(project, 'tv'), read('tv'));
  writeFileSync(join(bin, 'devenv'), '#!' + process.execPath +
    '\nconsole.log(JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2)}));\n', {mode:0o700});
  const result = spawnSync('/bin/sh', [join(project, 'tv'), 'connect', 'synthetic with spaces'],
    {encoding:'utf8', cwd:'/tmp', env:{PATH:bin+':'+process.env.PATH}});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {cwd:realpathSync(project),
    args:['shell','--','tv','connect','synthetic with spaces']});
} finally { rmSync(dir,{recursive:true,force:true}); }
console.log('Build migration: pinned inputs, fail-closed entry and argument forwarding passed');
