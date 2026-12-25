import assert from 'node:assert/strict';
import { verifyRun, checkMainPush } from '../tools/github.mjs';

const sha = 'a'.repeat(40);
const repo = 'RobinOnHisOwn/jellyfin-firefoxos';
const pkg = {version:'0.5.0', digest:'b'.repeat(64), bytes:Buffer.from('fixture')};
const run = {
  id:123, path:'.github/workflows/tv.yml', status:'completed', conclusion:'success',
  event:'workflow_dispatch', head_branch:'main', head_sha:sha, run_attempt:2,
  actor:{id:2920345}, triggering_actor:{id:2920345},
  head_repository:{full_name:repo}, repository:{full_name:repo, private:true}
};
const artifact = {name:'jellyfin-tv-0.5.0-2.zip', size_in_bytes:7, digest:'sha256:'+pkg.digest, expired:false};
function fixture(changes={}, artifacts=[artifact], head=sha) {
  return path => {
    if (path === 'actions/runs/123') return {...run,...changes};
    if (path === 'branches/main') return {commit:{sha:head}};
    assert.equal(path,'actions/runs/123/artifacts?name=jellyfin-tv-0.5.0-2.zip');
    return {total_count:artifacts.length, artifacts};
  };
}
assert.equal(verifyRun('123',pkg,fixture()),sha);
assert.equal(verifyRun('123',pkg,fixture({event:'push',repository:{full_name:repo,private:false}})),sha);
const env = {
  GITHUB_ACTIONS:'true', GITHUB_EVENT_NAME:'push', GITHUB_REPOSITORY:repo,
  GITHUB_ACTOR_ID:'2920345', GITHUB_ACTOR:'rrittste', GITHUB_TRIGGERING_ACTOR:'rrittste',
  GITHUB_WORKFLOW_REF:repo+'/.github/workflows/tv.yml@refs/heads/main',
  GITHUB_REF:'refs/heads/main', GITHUB_RUN_ATTEMPT:'1',
  GITHUB_SHA:sha, RUNNER_ENVIRONMENT:'self-hosted', RUNNER_NAME:'github-runner'
};
const main = {protected:false,commit:{sha}};
function pushFixture(branch=main, repository=run.repository) {
  return path => path === '' ? repository : branch;
}
const restricted = {full_name:repo,private:false,pull_request_creation_policy:'collaborators_only'};
checkMainPush(env,pushFixture(main,restricted));
for (const repository of [{}, {...run.repository,private:false}, {...restricted,pull_request_creation_policy:'all'},
  {full_name:'fork/repo',private:true}]) {
  assert.throws(()=>checkMainPush(env,pushFixture(main,repository)), /Rollout/);
}
checkMainPush({...env,GITHUB_REF_PROTECTED:'false'},pushFixture());
checkMainPush(env,pushFixture({...main,protected:true}));
for (const attempt of ['2','3','12']) {
  checkMainPush({...env,GITHUB_RUN_ATTEMPT:attempt},pushFixture());
  assert.throws(()=>checkMainPush({...env,GITHUB_RUN_ATTEMPT:attempt},
    pushFixture({commit:{sha:'c'.repeat(40)}})), /main/);
}
for (const attempt of ['', '0', '-1', '1.5', '2x']) {
  assert.throws(()=>checkMainPush({...env,GITHUB_RUN_ATTEMPT:attempt},()=>main), /main/);
}
for (const key of Object.keys(env)) {
  assert.throws(()=>checkMainPush({...env,[key]:'wrong'},()=>main), /main/);
}
for (const branch of [{}, {protected:true,commit:{sha:'c'.repeat(40)}}]) {
  assert.throws(()=>checkMainPush(env,pushFixture(branch)), /main/);
}
for (const id of ['','0','-1','1/../../branches/main','123?x','123\n']) {
  assert.throws(()=>verifyRun(id,pkg,()=>assert.fail('unexpected API call')), /Run-ID/);
}
for (const patch of [
  {event:'pull_request'}, {event:'workflow_run'}, {head_branch:'feature'}, {status:'in_progress'},
  {conclusion:'failure'}, {path:'other.yml'}, {head_repository:{full_name:'fork/repo'}},
  {actor:{id:123}}, {triggering_actor:{id:123}}, {repository:{full_name:'fork/repo'}},
  {id:456}, {run_attempt:0}, {head_sha:'invalid'}
]) assert.throws(()=>verifyRun('123',pkg,fixture(patch)), /Rollout/);
assert.throws(()=>verifyRun('123',pkg,fixture({},[artifact],'c'.repeat(40))), /main/);
for (const entries of [[],[artifact,artifact], ...[
  {expired:true}, {name:'jellyfin-tv-0.5.0-1.zip'}, {digest:null},
  {digest:'sha256:'+'0'.repeat(64)}, {size_in_bytes:8}
].map(change=>[{...artifact,...change}])]) {
  assert.throws(()=>verifyRun('123',pkg,fixture({},entries)), /Artefakt/);
}
console.log('GitHub rollout: run, repository, main, attempt, size and digest checks passed');
