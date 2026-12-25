import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { PassThrough } from 'node:stream';

const appId = '11111111-2222-4333-8444-555555555555';
const target = {TV_IP:'192.168.1.10', TV_APP_ID:appId};
function cli(...args) {
  return spawnSync(process.execPath, ['tools/tv.mjs', ...args], {encoding: 'utf8', env: {PATH: '', ...target}});
}

assert.match(cli('--help').stdout, /deploy --dry-run/);
assert.match(cli('--help').stdout, /debug series/);
assert.match(cli('--help').stdout, /debug seek/);
assert.notEqual(cli('debug','seek').status,0);
assert.notEqual(cli('debug','series').status,0,'series is interactive only');
assert.match(cli('--help').stdout, /\.\/tv debug stream/);
assert.match(cli('--help').stdout, /\.\/tv deploy/);
for (const args of [['deploy'], ['deploy','--dry-run'], ['connect'], ['debug','stream']]) {
  assert.match(cli(...args).stderr, /Terminal/);
}
for (const args of [['deploy','--yes'], ['debug'], ['debug stream'], ['debug','stream','--yes'],
  ['deploy','--dry-run','--yes'], ['status'], ['connect', '8.8.8.8'],
  ['connect', target.TV_IP, '--yes'], ['connect','192.168.1.11'], ['check', '--force'], ['preview', '1.2.3.4']]) {
  const result = cli(...args);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Aufruf/);
}
assert.match(cli('connect', target.TV_IP).stderr, /Terminal/);
assert.match(cli('rollout', '123').stderr, /Terminal/);
assert.match(cli('rollout', '123', '--yes').stderr, /Aufruf/);
assert.match(cli('verify', '123').stderr, /Launcher/);

Object.assign(process.env, target);
const { validateManifest } = await import('../tools/rollout.mjs');
const manifest = JSON.parse(readFileSync('app/manifest.webapp'));
assert.equal(validateManifest(manifest), manifest.version);
assert.ok(readFileSync('app/api.js','utf8').includes('Version="' + manifest.version + '"'),
  'Jellyfin client version must match the packaged release');
for (const patch of [{type:'privileged'}, {permissions:{storage:{}}}, {launch_path:'/index.html'},
  {version:'0.3'}, {version:'1.2.3-rc'}, {name:'System'}, {origin:'app://other'}]) {
  assert.throws(() => validateManifest({...manifest,...patch}));
}

const { transport } = await import('../tools/rdp.mjs');
function frame(packet) {
  const json = JSON.stringify(packet);
  return Buffer.from(Buffer.byteLength(json) + ':' + json);
}
function channel(timeout = 2000) {
  const input = new PassThrough(), output = new PassThrough();
  const link = transport(input, output, timeout);
  return {input, output, link};
}
{
  const {input,output,link} = channel();
  const greeting = frame({from:'root', applicationType:'operating-system'});
  input.write(greeting.subarray(0,1)); input.write(greeting.subarray(1));
  await link.ready;
  const response = link.call('root','listTabs');
  await assert.rejects(link.call('root','listTabs'), /bereits/);
  assert.deepEqual(output.read(),frame({to:'root',type:'listTabs'}));
  const packet = frame({from:'root',name:'Gerät'});
  const split = packet.indexOf(195)+1;
  input.write(Buffer.concat([frame({from:'root',type:'event'}),packet.subarray(0,split)]));
  input.write(packet.subarray(split));
  assert.equal((await response).name,'Gerät');
  const denied = link.call('apps','getApp');
  input.write(frame({from:'apps',error:'denied',message:'synthetic-sensitive'}));
  await assert.rejects(denied, e=>/getApp/.test(e.message) && !e.message.includes('sensitive'));
  input.end();
}
for (const bad of ['0:', '-1:', '10000001:', '1:{', '4:null', 'x'.repeat(12)]) {
  const {input,link} = channel();
  input.write(bad);
  await assert.rejects(link.ready);
}
{
  const {input,link} = channel();
  input.write(frame({from:'root'}));
  await link.ready;
  const waiting = link.call('app','getApp');
  input.end();
  await assert.rejects(waiting,/getrennt/);
  await assert.rejects(link.call('app','getApp'),/getrennt/);
}
await assert.rejects(channel(10).link.ready,/Zeit/);

const { runSession, deployMain } = await import('../tools/rollout.mjs');
const manifestURL = 'app://' + appId + '/manifest.webapp';
const pkg = {version:'0.10.0',bytes:Buffer.from(Array.from({length:33001},(_,i)=>i%256))};
function simulate(options={}) {
  const calls = [], chunks = [], logs = [], writes = [];
  let running = options.running ?? true, version = options.version || '0.9.9', reads = 0;
  let checks = 0;
  async function call(actor, type, args={}) {
    calls.push(type);
    if (!['listTabs','getDescription','getApp','listRunningApps'].includes(type)) writes.push(type);
    if (type === options.fail) throw Error('TV-Fehler');
    if (type === 'listTabs') {
      assert.equal(actor,'root');
      return {deviceActor:'device',webappsActor:'apps'};
    }
    if (type === 'getDescription') {
      assert.equal(actor,'device');
      return {value:{geckoversion:'34.0',useragent:'FreeBSD Viera',...options.device}};
    }
    if (type === 'getAppActor') {
      assert.equal(actor,'apps');
      assert.deepEqual(args,{manifestURL});
      return {actor:{url:'about:blank', consoleActor:'appConsole'}};
    }
    if (type === 'evaluateJS') {
      assert.equal(actor,'appConsole');
      return options.reply ?? {result:runInNewContext(args.text, {
        location:{href:options.url ?? 'app://' + appId + '/client.html'},
        document:{querySelector(selector) {
          assert.equal(selector,'video');
          return options.videos.shift();
        }}
      })};
    }
    if (['chunk','done','remove'].includes(type)) assert.equal(actor,'upload');
    else assert.equal(actor,'apps');
    if (['getApp','close','launch'].includes(type)) assert.deepEqual(args,{manifestURL});
    switch (type) {
      case 'getApp':
        if (++reads === options.changeAt) version = '0.9.8';
        return {app:{id:appId,manifestURL,kind:'packaged',sideloaded:true,removable:true,
          installState:'installed',manifest:{...manifest,version},...options.app}};
      case 'listRunningApps': return {apps:running ? [manifestURL] : []};
      case 'uploadPackage': assert.deepEqual(args,{bulk:false}); return {actor:'upload'};
      case 'chunk':
        assert.ok(args.chunk.length<=16384);
        chunks.push(Buffer.from(args.chunk,'latin1'));
        return {written:options.short ? 0 : args.chunk.length};
      case 'done': case 'remove': return {};
      case 'close': if (!options.stuck) running=false; return {};
      case 'install':
        assert.equal(running,false);
        assert.deepEqual(args,{appId,upload:'upload'});
        if (!options.stale) version=pkg.version;
        return {appId};
      case 'launch': running=!options.noLaunch; return {};
      default: assert.fail('unexpected call: '+type);
    }
  }
  async function run(...lines) {
    let enter;
    await runSession(call, async prompt=>{
      logs.push(prompt);
      if (prompt === '' && options.videos) return new Promise(resolve=>{enter=resolve;});
      return lines.shift() ?? 'quit';
    },()=>{checks++;return pkg;},line=>logs.push(line),async ms=>{
      if (enter) {
        assert.equal(ms,1000);
        if (!options.videos.length) enter('');
        await new Promise(resolve=>setImmediate(resolve));
      }
    },options.once);
  }
  const auto = (checkHead = () => {}) => deployMain(call, pkg, line=>logs.push(line), async()=>{}, checkHead);
  return {run,auto,calls,writes,logs,chunks,checks:()=>checks};
}
const video = {
  currentTime:12.5, videoWidth:1920, videoHeight:1080, readyState:3, networkState:2,
  mozDecodedFrames:311, getVideoPlaybackQuality:()=>({droppedVideoFrames:2}),
  src:'https://synthetic-sensitive', buffered:{length:2,start:i=>[10,30][i],end:i=>[15,50][i]}
};
const refused = simulate({version:'0.6.7'});
await refused.run('debug series','nein','debug seek','nein','status','quit');
assert.ok(refused.logs.some(l=>l.includes('1.800') && l.includes('1.980 s / 1.408 MiB') && l.includes('Vorlauf sichtbar und stumm')));
assert.ok(refused.logs.some(l=>l.includes('START')));
assert.equal(refused.writes.length,0);
// The current release must reach actor inspection; the simulator has no memory actor.
const seriesTV = simulate({version:manifest.version});
await assert.rejects(seriesTV.run('debug series','START'),/App-Diagnose nicht verfügbar/);
assert.deepEqual(seriesTV.writes,['getAppActor']);
const direct = simulate({once:'debug stream',videos:[video]});
await direct.run();
assert.deepEqual(direct.writes,['getAppActor','evaluateJS']);
assert.equal(direct.checks(),0);
assert.ok(!direct.logs.includes('tv> '));
const dry = simulate({once:'deploy --dry-run'});
await dry.run();
assert.equal(dry.checks(),1);
assert.deepEqual(dry.writes,[]);
assert.ok(!dry.logs.includes('tv> '));
const cancel = simulate({once:'deploy'});
await assert.rejects(cancel.run('nein'),/Abgebrochen/);
assert.deepEqual(cancel.writes,[]);
const once = simulate({once:'deploy'});
await once.run('UPDATE 0.10.0');
assert.equal(once.writes.at(-1),'launch');
assert.ok(!once.logs.includes('tv> '));
const shared = simulate({videos:[video]});
await shared.run('status','deploy --dry-run','deploy','UPDATE 0.10.0','debug stream','status','quit');
assert.deepEqual(shared.writes.slice(-3),['launch','getAppActor','evaluateJS']);
assert.equal(shared.calls.at(-1),'listRunningApps');
const debug = simulate({videos:[null,video,{...video,currentTime:20,paused:true,error:{code:3},
  mozDecodedFrames:undefined,getVideoPlaybackQuality:undefined}]});
await debug.run('debug stream','status','quit');
assert.deepEqual(debug.writes,['getAppActor','evaluateJS','evaluateJS','evaluateJS']);
assert.equal(debug.checks(),0);
assert.equal(debug.calls.at(-1),'listRunningApps');
const output = debug.logs.join('\n');
assert.match(output,/Kein Video/);
assert.match(output,/12\.5 s.*Puffer 2\.5 s.*1920×1080.*ready=3.*network=2/);
assert.match(output,/Pause.*20\.0 s.*Puffer 0\.0 s.*Fehler=3/);
assert.match(output,/\d\d:\d\d:\d\dZ .*Bereich 10\.0–15\.0.*decoded=311 dropped=2/);
assert.match(output,/Bereich 30\.0–50\.0.*decoded=- dropped=-/);
assert.doesNotMatch(output,/sensitive/);
const timing = {boundary:72,ended:false,lastMs:72000,switchMs:74500,firstMs:null};
const handoffs = simulate({videos:[
  {...video,jellyfinTransition:timing},
  {...video,jellyfinTransition:{...timing,firstMs:74900}},
  {...video,jellyfinTransition:{boundary:116,ended:true,lastMs:119500,switchMs:119500,firstMs:119875}}
]});
await handoffs.run('debug stream','quit');
const transitions = handoffs.logs.join('\n');
assert.match(transitions,/Wechsel 72 s \(Stillstand\) · davor 2500 ms · danach offen/);
assert.match(transitions,/Wechsel 72 s \(Stillstand\) · davor 2500 ms · danach 400 ms/);
assert.match(transitions,/Wechsel 116 s \(ended\) · davor 0 ms · danach 375 ms/);
assert.doesNotMatch(transitions,/sensitive/);
const quitDebug = simulate({reply:{result:'idle'}});
await quitDebug.run('debug stream','quit','deploy');
assert.equal(quitDebug.checks(),0);
assert.deepEqual(quitDebug.writes,['getAppActor','evaluateJS']);
const idle = simulate({running:false});
await idle.run('debug stream','quit');
assert.deepEqual(idle.writes,[]);
for (const options of [{url:'about:blank'}, {reply:{result:'synthetic-sensitive'}},
  {reply:{result:'[0,0,0,0,0,0,0,0,0,0,0,0,"synthetic-sensitive"]'}},
  {reply:{exception:{},exceptionMessage:'synthetic-sensitive'}}]) {
  const tv = simulate(options);
  await assert.rejects(tv.run('debug stream'),/Diagnose/);
  assert.doesNotMatch(tv.logs.join(' '),/sensitive/);
}
const automatic = simulate();
await automatic.auto();
assert.deepEqual(automatic.writes,['uploadPackage','chunk','chunk','chunk','done','close','install','launch']);
assert.deepEqual(Buffer.concat(automatic.chunks),pkg.bytes);
const current = simulate({version:pkg.version});
await current.auto();
assert.deepEqual(current.writes,[]);
for (const options of [{version:'1.0.0'},{device:{useragent:'other'}},{changeAt:2}]) {
  const tv = simulate(options);
  await assert.rejects(tv.auto());
  assert.deepEqual(tv.writes,[]);
}
const stale = simulate();
await assert.rejects(stale.auto(()=>{throw Error('stale main');}),/stale main/);
assert.deepEqual(stale.writes,[]);
const superseded = simulate();
let headChecks = 0;
await assert.rejects(superseded.auto(()=>{if (++headChecks === 2) throw Error('stale main');}),/stale main/);
assert.equal(superseded.writes.at(-1),'remove');
assert.ok(!superseded.writes.includes('close') && !superseded.writes.includes('install'));
const readOnly=simulate();
await readOnly.run('status','help','deploy --yes','deploy --dry-run','deploy','nein','quit');
assert.deepEqual(readOnly.writes,[]);
assert.equal(readOnly.checks(),2);
assert.match(readOnly.logs.join(' '),/0\.9\.9.*0\.10\.0/);
const success=simulate();
await success.run('deploy','UPDATE 0.10.0','quit');
assert.deepEqual(success.writes,['uploadPackage','chunk','chunk','chunk','done','close','install','launch']);
assert.deepEqual(Buffer.concat(success.chunks),pkg.bytes);
assert.match(success.logs.join(' '),/0\.10\.0 läuft/);
const stopped=simulate({running:false});
await stopped.run('deploy','UPDATE 0.10.0');
assert.ok(!stopped.calls.includes('close'));
for (const options of [{app:{id:'other'}},{app:{manifestURL:'other'}},{app:{removable:false}},
  {app:{sideloaded:false}},{app:{kind:'hosted'}},{app:{installState:'pending'}},
  {device:{useragent:'desktop'}},{device:{geckoversion:'45.0'}},
  {version:'0.10.0'},{version:'1.0.0'},{changeAt:2}]) {
  const tv=simulate(options);
  await assert.rejects(tv.run('deploy','UPDATE 0.10.0'));
  assert.deepEqual(tv.writes,[]);
}
for (const options of [{short:true},{changeAt:3},{stuck:true},{fail:'install'},{stale:true},{noLaunch:true}]) {
  const tv=simulate(options);
  await assert.rejects(tv.run('deploy','UPDATE 0.10.0'));
  assert.ok(!tv.logs.join(' ').includes('0.10.0 läuft'));
  assert.ok(tv.calls.length<50);
  if (options.short || options.changeAt || options.stuck) {
    assert.ok(!tv.writes.includes('install'));
    assert.equal(tv.writes.at(-1),'remove');
  } else assert.equal(tv.writes.filter(x=>x==='install').length,1);
  if (options.short || options.changeAt) assert.ok(!tv.writes.includes('close'));
  if (!options.noLaunch) assert.ok(!tv.writes.includes('launch'));
}
console.log('Rollout CLI: transport, target, debug stream, dry run, upload, update and failure checks passed');
