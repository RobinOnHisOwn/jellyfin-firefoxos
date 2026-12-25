import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const repo = 'RobinOnHisOwn/jellyfin-firefoxos';
const maintainerId = 2920345;

function github(path) {
  try {
    return JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', 'repos/' + repo + (path ? '/' + path : '')],
      {encoding:'utf8', timeout:20000, stdio:['ignore','pipe','pipe']}));
  } catch {
    throw Error('GitHub-Abfrage fehlgeschlagen. Run-ID, gh-Anmeldung und Leserechte prüfen.');
  }
}

async function activeRuns(path) {
  try {
    const {stdout} = await promisify(execFile)('gh',
      ['api', '--hostname', 'github.com', 'repos/' + repo + '/' + path], {timeout:5000});
    return JSON.parse(stdout);
  } catch {
    throw Error('Rolloutfenster nicht prüfbar.');
  }
}

// Never block the playback observer for five sequential GitHub timeouts.
export async function checkRolloutWindow(get = activeRuns) {
  await Promise.all(['requested','waiting','pending','queued','in_progress'].map(async status => {
    const runs = await get('actions/runs?branch=main&status=' + status + '&per_page=1');
    if (runs?.total_count !== 0) throw Error('Kein freies main-Rolloutfenster.');
  }));
}

export function checkMainPush(env, get = github) {
  if (env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'self-hosted' ||
      env.GITHUB_REPOSITORY !== repo || env.GITHUB_EVENT_NAME !== 'push' ||
      env.GITHUB_ACTOR_ID !== String(maintainerId) || !env.GITHUB_ACTOR || env.GITHUB_TRIGGERING_ACTOR !== env.GITHUB_ACTOR ||
      env.GITHUB_WORKFLOW_REF !== repo + '/.github/workflows/tv.yml@refs/heads/main' ||
      env.GITHUB_REF !== 'refs/heads/main' || env.RUNNER_NAME !== 'github-runner' ||
      !/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ATTEMPT) || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA)) {
    throw Error('Nur ein main-Push-Lauf auf github-runner darf automatisch installieren.');
  }
  // A rerun can carry an event from before a visibility change.
  const current = get('');
  if (current?.full_name !== repo || !(current.private === true ||
      (current.private === false && current.pull_request_creation_policy === 'collaborators_only'))) {
    throw Error('Rollout nur aus dem Original-Repository mit eingeschränktem PR-Zugriff.');
  }
  const main = get('branches/main');
  if (main.commit?.sha !== env.GITHUB_SHA) {
    throw Error('Kein aktueller main-Stand. Rollout gestoppt.');
  }
}

// Compare GitHub's raw artifact digest; never extract or execute a downloaded archive.
export function verifyRun(id, pkg, get = github) {
  if (!/^[1-9][0-9]{0,15}$/.test(id)) throw Error('Ungültige GitHub-Run-ID.');
  const path = 'actions/runs/' + id;
  const run = get(path);
  if (String(run.id) !== id || run.repository?.full_name !== repo ||
      run.actor?.id !== maintainerId || run.triggering_actor?.id !== maintainerId ||
      run.head_repository?.full_name !== repo || run.path !== '.github/workflows/tv.yml' ||
      !['workflow_dispatch','push'].includes(run.event) || run.head_branch !== 'main' ||
      run.status !== 'completed' || run.conclusion !== 'success' ||
      !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1 || !/^[a-f0-9]{40}$/.test(run.head_sha)) {
    throw Error('Kein erfolgreicher Rollout-Lauf des Maintainers im Original-Repository.');
  }
  if (get('branches/main').commit?.sha !== run.head_sha) throw Error('Der Lauf ist nicht mehr auf dem aktuellen main-Stand.');
  const name = 'jellyfin-tv-' + pkg.version + '-' + run.run_attempt + '.zip';
  const {total_count, artifacts} = get(path + '/artifacts?name=' + name);
  const artifact = artifacts?.[0];
  if (total_count !== 1 || artifacts?.length !== 1 || artifact?.name !== name || artifact.expired !== false ||
      artifact.size_in_bytes !== pkg.bytes.length || artifact.digest !== 'sha256:' + pkg.digest) {
    throw Error('GitHub-Artefakt fehlt, ist abgelaufen oder entspricht nicht exakt dem lokalen ZIP.');
  }
  return run.head_sha;
}
