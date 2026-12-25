import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const dir = mkdtempSync('/tmp/jffos-main-');
try {
  const sha='a'.repeat(40), repo='RobinOnHisOwn/jellyfin-firefoxos';
  const manifest=JSON.parse(readFileSync('app/manifest.webapp'));
  writeFileSync(join(dir,'manifest.webapp'),JSON.stringify(manifest));
  execFileSync('zip',['-q','application.zip','manifest.webapp'],{cwd:dir});
  const file=join(dir,'application.zip');
  const digest=createHash('sha256').update(readFileSync(file)).digest('hex');
  const preload=join(dir,'preload.cjs');
  writeFileSync(preload,`
    const cp=require('node:child_process'), net=require('node:net');
    const original=cp.execFileSync;
    cp.execFileSync=(cmd,args,opts)=>{
      if(cmd==='gh' && args.at(-1)==='repos/${repo}') return JSON.stringify({
        full_name:'${repo}',private:process.env.TEST_PUBLIC !== 'true',
        pull_request_creation_policy:process.env.TEST_POLICY
      });
      if(cmd==='gh') return JSON.stringify({protected:false,commit:{sha:'${sha}'}});
      return original(cmd,args,opts);
    };
    net.createConnection=()=>{throw Error('fixture-connection-only');};
    require('node:module').syncBuiltinESMExports();
  `);
  const env = {
    PATH:process.env.PATH, GH_TOKEN:'synthetic', TV_ZIP:file, TV_SHA256:digest,
    TV_VERSION:manifest.version, GITHUB_ACTIONS:'true', RUNNER_ENVIRONMENT:'self-hosted',
    TV_IP:'192.168.1.10', TV_APP_ID:'11111111-2222-4333-8444-555555555555',
    GITHUB_ACTOR_ID:'2920345', GITHUB_ACTOR:'rrittste', GITHUB_TRIGGERING_ACTOR:'rrittste',
    GITHUB_EVENT_NAME:'push', GITHUB_REF:'refs/heads/main', GITHUB_REF_PROTECTED:'false', RUNNER_NAME:'github-runner',
    GITHUB_RUN_ATTEMPT:'1', GITHUB_SHA:sha, GITHUB_REPOSITORY:repo,
    GITHUB_WORKFLOW_REF:repo+'/.github/workflows/tv.yml@refs/heads/main'
  };
  function run(patch) {
    return spawnSync(process.execPath,['--require',preload,'tools/deploy-main.mjs'],
      {env:{...env,...patch},encoding:'utf8'});
  }
  assert.match(run({}).stderr,/fixture-connection-only/, 'valid package reaches only the fake socket');
  assert.match(run({TEST_PUBLIC:'true', TEST_POLICY:'collaborators_only'}).stderr,/fixture-connection-only/);
  for (const attempt of ['2','3']) {
    assert.match(run({GITHUB_RUN_ATTEMPT:attempt}).stderr,/fixture-connection-only/,
      'explicit rerun reaches the fake socket with the same checked ZIP');
  }
  for(const patch of [
    {TEST_PUBLIC:'true'}, {TEST_PUBLIC:'true',TEST_POLICY:'all'},
    {GITHUB_ACTOR_ID:'123'}, {GITHUB_TRIGGERING_ACTOR:'other'}, {TV_IP:''}, {TV_IP:'8.8.8.8'}, {TV_APP_ID:''}, {TV_APP_ID:'bad-id'},
    {TV_SHA256:'0'.repeat(64)}, {TV_VERSION:'9.0.0'}, {GH_TOKEN:''},
    {GITHUB_RUN_ATTEMPT:'0'}, {GITHUB_REF:'refs/heads/feature'},
    {RUNNER_NAME:'other'}, {RUNNER_ENVIRONMENT:'github-hosted'}
  ]) {
    const result=run(patch);
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/Rollout gestoppt/);
    assert.doesNotMatch(result.stderr,/fixture-connection-only/,'rejected before connecting');
  }
  console.log('Automatic main entry: environment, ZIP digest and manifest checked before any socket');
} finally { rmSync(dir,{recursive:true,force:true}); }
