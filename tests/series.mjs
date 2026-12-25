import assert from 'node:assert/strict';
import vm from 'node:vm';
import {runSeries} from '../tools/series.mjs';
import {readFileSync} from 'node:fs';
import {checkRolloutWindow} from '../tools/github.mjs';

const manifest = 'app://test/manifest.webapp';
function fixture(options = {}) {
  const starts = [], logs = [], timers = new Map(), pending = [], requests = [];
  let page, video = null, player, media, buffer, clock = 0, serial = 0, cancel, checks = 0;
  const original = () => assert.fail('must use the armed player');
  let controls, transfers=0;
  function node(tag) {
    if(tag==='video')return video;
    return {style:{},setAttribute(){},focus(){},appendChild(n){n.parentNode=this;}};
  }
  const window = {
    JellyfinPlayer: original, TVControls() {},
    setTimeout(fn, ms) { timers.set(++serial, {fn, ms}); return serial; },
    clearTimeout(id) { timers.delete(id); },
    performance:options.noClock ? null : {now:()=>clock}, URL: {createObjectURL: () => 'blob:test', revokeObjectURL() {}}, Blob,
    Worker: class {
      postMessage(data, transfer) {
        transfers++;
        const value = structuredClone(data, {transfer});
        this.onmessage({data:options.workerError ? 0 : value.byteLength});
      }
      terminate() {}
    },
    MediaSource: class {
      static isTypeSupported() { return true; }
      constructor() { media = this; this.readyState = 'open'; }
      addEventListener(name, fn) { this[name] = fn; }
      removeEventListener(name) { delete this[name]; }
      addSourceBuffer() {
        return buffer = {addEventListener(name, fn) { this[name] = fn; }, appendBuffer() {}};
      }
    }
  };
  const root={};
  const doc = {hidden:!!options.hidden, querySelector: () => video,
    getElementById: name => name === 'root' ? root : name === 'content' ? page : page.children.find(c => c.id === name)};
  const context = vm.createContext({window, document:doc, location:{href:'app://test/client.html'}});
  vm.runInContext(readFileSync('app/controls.js','utf8'),context);
  controls=window.TVControls;
  if(options.foreign) window.TVControls=()=>{};
  const client = {user:{Id:'user'}, deviceId:'device', request(method,path,params,body,cb) {
    requests.push(path);
    if (!path.startsWith('/Sessions/') && method !== 'DELETE') pending.push(cb);
    return {abort() {}};
  }};
  function detail() {
    page = {className:'content detail', parentNode:root, children:[
      {tagName:'H1',textContent:options.title && starts.length ? 'Other' : 'Demo'}
    ]};
    function button(textContent,id,click) {
      page.children.push({tagName:'BUTTON', textContent, id, click, parentNode:page});
    }
    button('Fortsetzen','play',()=>assert.fail('never resume'));
    button('Von vorn','',()=>{
      page = null;
      video = {style:{},addEventListener(){},currentTime:0, readyState:3, videoWidth:1920, videoHeight:1080, paused:true,
        playbackRate:1, buffered:{length:1,start:()=>0,end:()=>190},
        play(){ this.paused=false; this.onplaying(); }, pause(){ this.paused=true; },
        removeAttribute(){},load(){}};
      const item = {MediaStreams:[{Type:'Video',Width:3840,Height:2160}],Id:options.changed && starts.length ? 'other' : 'synthetic-private'};
      player = window.TVControls(client,item,0,node('screen'),node,{height:2160,rate:1},{},(error,transition)=>{
        assert.ok(!transition);
        if(options.back) {
          assert.equal(video.style.visibility,undefined);
          assert.equal(video.muted,undefined);
        }
        video=null;detail();
      });
      starts.push(clock);
      player.open();
    });
    button(options.auto ? 'Auto' : 'Qualität: 4K · 2160p','quality');
    if(options.duplicate) button('Von vorn','',()=>assert.fail('duplicate'));
  }
  detail();
  async function call(actor, type, args) {
    if(type==='getAppActor')return {actor:{consoleActor:'console',memoryActor:options.global?'global':'private'}};
    if(type==='residentUnique'){
      assert.equal(actor,'private');
      if(options.lostMemory && starts.length && !video)throw Error('Zeitüberschreitung: residentUnique');
      return {value:video && options.peak ? 208*1048576 : (options.before ?? 40000000)};
    }
    assert.equal(type,'evaluateJS');assert.equal(actor,'console');
    const result=vm.runInContext(args.text,context);
    if(options.badClock && typeof result==='string') {
      const row=JSON.parse(result);
      row[options.badClock[0]]=options.badClock[1];
      return {result:JSON.stringify(row)};
    }
    if(options.cleanup && args.text.includes('.cleanup()'))return {result:false};
    if(options.stale && typeof result==='string')return {result:'["complete",180.1,1024,1920,1080,2,1]'};
    if(options.corrupt && typeof result==='string')return {result:'["synthetic-private",1,2,3,4]'};
    if(options.lost && video) {
      [...timers.values()].find(t=>t.ms===12000).fn();
      throw Error('disconnected');
    }
    return {result};
  }
  async function pause(ms) {
    clock+=ms; assert.ok(clock<500000);
    if(!video) {
      if(options.navigate)detail();
      return;
    }
    if(options.cancel || options.quit){cancel(options.quit?'quit':'');return;}
    if(options.slow && clock<31000)return;
    if(options.back && media?.sourceclose) {
      assert.equal(video.style.visibility,'visible');
      assert.equal(video.muted,true);
      assert.equal(video.currentTime,84.72);
      video.currentTime=0;
      media.sourceclose();media.sourceopen();
      return;
    }
    if(options.back && transfers===1) {
      assert.equal(video.style.visibility,'visible');
      assert.equal(video.muted,true);
      // The clock advances between events. Stop before the next host poll.
      if(video.currentTime===0) {
        video.currentTime=0.2;video.ontimeupdate();
      } else if(video.currentTime===0.2) {
        video.currentTime=0.8;
      } else {
        video.currentTime=1.1;video.seeking=true;buffer.error();
      }
      return;
    }
    if(options.full && !video.paused) { video.currentTime+=ms/1000; return; }
    if(pending.length){
      pending.shift()(null,{PlaySessionId:'session',MediaSources:[{Id:'abc',SupportsTranscoding:true,TranscodingSubProtocol:'hls'}]});
      pending.shift()(null,['#EXTM3U','#EXT-X-MAP:URI="hls1/main/-1.mp4"',...Array.from({length:60},(_,i)=>'#EXTINF:4,\nhls1/main/'+i+'.mp4'),'#EXT-X-ENDLIST'].join('\n'));
      media.sourceopen();
      for(let i=0;i<2;i++){
        pending.shift()(null,new ArrayBuffer(options.oversize ? 8*1048576+1 : 512));
        if(!video)return;
        buffer.updateend();
        if(!video)return;
      }
      assert.equal(window.JellyfinPlayer,original);
      assert.equal(window.TVControls,controls);
      if(options.budget && starts.length===2) {
        video.buffered.end=()=>video.currentTime+4;
        if(options.budget==='total')video.buffered.start=()=>Math.max(0,video.currentTime-12);
        // Keep all 8 MiB responses in the window, or retire played parts until the run cap.
        for(let part=1;part<=16 && video;part++){
          video.currentTime=part*4;
          video.ontimeupdate();
          pending.shift()(null,new ArrayBuffer(8*1048576));
          if(video)buffer.updateend();
        }
        assert.equal(video,null);
        return;
      }
      if(options.back){video.currentTime=84.72;video.ontimeupdate();}
      else if(options.stop)player.stop();
      else if(options.fault)buffer.error();
      else if(options.seek)player.key(39,'ArrowRight');
      else if(options.next)player.key(176,'MediaTrackNext');
      else if(options.deadline)[...timers.values()].find(t=>t.ms===210000).fn();
      else if(!options.full)video.currentTime = 180.1;
    }
  }
  function ask(){return new Promise(resolve=>{cancel=resolve;});}
  return {starts,logs,requests,timers,window,original,
    run:()=>runSeries(call,{apps:'apps',device:'device',memory:'global'},manifest,ask,s=>logs.push(s),pause,{seek:!!options.back,preflight(){
      if(++checks===2 && (options.rollout || options.slow))throw Error('rollout');
      if(options.replace)detail();
    }}),
    state:()=>({video,checks,transfers})};
}

const f = fixture({full:true});
await f.run();
assert.equal(f.starts.length,2);
assert.deepEqual(f.starts,[0,200500]);
assert.equal(f.state().checks,14);
assert.equal(f.logs.filter(line=>line.includes(' · complete · ')).length,2);
assert.equal(f.state().transfers,1);
assert.equal(f.state().video,null);
assert.equal(f.requests.filter(p=>p.endsWith('/Stopped')).length,2);
assert.equal(f.window.JellyfinPlayer,f.original);
assert.equal(f.timers.size,0);
assert.ok(f.logs.at(-1).includes('bereinigt'));
const backward=fixture({back:true});
await assert.rejects(backward.run(),/sourcebuffer/);
assert.equal(backward.starts.length,1);
assert.equal(backward.state().transfers,1);
assert.equal(backward.timers.size,0);
assert.equal(backward.window.jellyfinSeries,undefined);
assert.ok(backward.logs.some(l=>l.includes('Rücksprung')&&l.includes('84.72')));
assert.ok(backward.logs.some(l=>l.includes('lokal 84720 ms') && l.includes('timeupdate #1 bei 84720 ms')));
assert.ok(backward.logs.some(l=>l.includes('Basis 72000 ms') && l.includes('lokal 0 ms') && l.includes('timeupdate —')));
assert.ok(backward.logs.some(l=>l.includes('Ziel 74720 ms') && l.includes('lokal 800 ms') &&
  l.includes('timeupdate #1 bei 200 ms vor 500 ms')));
assert.ok(backward.logs.some(l=>l.includes('sourcebuffer') && l.includes('lokal 1100 ms') &&
  l.includes('readyState 3 Pause Suche') && l.includes('timeupdate #1 bei 200 ms vor 1000 ms (Player nicht bereit)')));
assert.ok(!f.logs.some(l=>l.includes('timeupdate')));
const seekCap=1408*1048576;
await assert.rejects(fixture({back:true,badClock:[2,seekCap]}).run(),/sourcebuffer/);
for(const badClock of [[2,seekCap+1],[13,'synthetic-private'],[14,5],[15,2],[20,1],[21,1],[22,1],[0,'limit-total'],[0,'limit']]) {
  const t=fixture({back:true,badClock});
  await assert.rejects(t.run(),/Ungültige Testmessung/);
  assert.equal(t.timers.size,0);
  assert.ok(!t.logs.some(l=>l.includes('synthetic-private')));
}
const lostMemory=fixture({lostMemory:true,cleanup:true});
await assert.rejects(lostMemory.run(),/Zeitüberschreitung: residentUnique/);
assert.ok(lostMemory.logs.includes('Bereinigung nicht bestätigt.'));
assert.ok(lostMemory.logs.some(l=>l.includes('Referenz · complete · 180.10 s · ohne Speichermessung')));
assert.equal(lostMemory.starts.length,1);
assert.equal(lostMemory.timers.size,0);
const unconfirmed=fixture({cleanup:true});
await assert.rejects(unconfirmed.run(),/Bereinigung nicht bestätigt/);
const quit=fixture({quit:true});
assert.equal(await quit.run(),'quit');
assert.equal(quit.timers.size,0);
assert.equal(quit.starts.length,1);
assert.ok(!f.logs.join('').includes('synthetic-private'));
console.log('PASS two guarded starts from zero on one transport');
for(const options of [{auto:true},{hidden:true},{duplicate:true},{before:0},{before:80*1048576},{foreign:true},{global:true},{back:true,noClock:true}]){
  const t=fixture(options);
  await assert.rejects(t.run());
  assert.equal(t.starts.length,0);
  assert.equal(t.timers.size,0);
}
for(const option of ['navigate','changed','rollout','corrupt','peak','lost','stop','fault','cancel','deadline','seek','next','title','stale','replace','slow','oversize','workerError']){
  const t=fixture({[option]:true});
  if(option==='cancel')await t.run();
  else await assert.rejects(t.run(),e=>!e.message.includes('synthetic-private'),option);
  assert.equal(t.requests.filter(p=>p.endsWith('/PlaybackInfo')).length, option==='replace'?0:option==='workerError'?2:1,option);
  if(option==='slow')assert.ok(t.starts.length===1 && t.state().checks===2);
  assert.equal(t.state().video,null,option);
  assert.equal(t.timers.size,0,option);
  assert.equal(t.window.JellyfinPlayer,t.original,option);
  assert.equal(t.window.jellyfinSeries,undefined,option);
  assert.ok(!t.logs.join('').includes('synthetic-private'));
  if(option==='workerError')assert.ok(t.logs.some(l=>l.includes('Worker · worker-failure ·')));
  if(option==='oversize')assert.ok(t.logs.some(l=>l.includes('Referenz · limit-part ·')));
  if(option==='fault')assert.ok(t.logs.some(l=>l.includes('sourcebuffer')));
}
const windowStop=fixture({budget:'window'});
await assert.rejects(windowStop.run(),/limit-window/);
assert.equal(windowStop.state().transfers,13);
assert.equal(windowStop.timers.size,0);
const totalStop=fixture({budget:'total'});
await assert.rejects(totalStop.run(),/limit-total/);
assert.equal(totalStop.state().transfers,16);
assert.ok(totalStop.logs.some(l=>l.includes('limit-total') && l.includes('125830144 Bytes') &&
  l.includes('8388608 Bytes abgelehnt') && l.includes('8387584 Bytes übrig')));
assert.equal(totalStop.timers.size,0);
const paths=[];
await checkRolloutWindow(path=>{paths.push(path);return {total_count:0};});
for(const status of ['requested','waiting','pending','queued','in_progress']){
  assert.ok(paths.some(p=>p.includes('branch=main&status='+status+'&')));
  await assert.rejects(()=>checkRolloutWindow(p=>({total_count:p.includes('status='+status+'&')?1:0})));
}
await assert.rejects(()=>checkRolloutWindow(()=>({})));
console.log('PASS series guards, cancellation, rollout, lease and cleanup');
