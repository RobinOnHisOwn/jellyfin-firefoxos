import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {init,fragment} from './fmp4.mjs';
const app=process.env.JELLYFIN_TEST_APP;
const source=readFileSync(app?app+'/player.js':new URL('../app/player.js',import.meta.url),'utf8');
function fixture(count=20){
  let now=0,id=0,media,buffer,end=0;
  const timers=new Map(),requests=[],finished=[],assignments=[];
  let time=0;
  const video={paused:true,seeking:false,ended:false,playbackRate:1,
    get currentTime(){return time;},set currentTime(value){assignments.push(value);time=value;},
    buffered:{length:1,start:()=>0,end:()=>end},
    play(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){},load(){}};
  const root={Blob,Worker:class{
    postMessage(data,transfer){this.onmessage({data:structuredClone(data,{transfer}).byteLength});}
    terminate(){}
  },setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id;},clearTimeout(id){timers.delete(id);},
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},MediaSource:class{
      static isTypeSupported(){return true;}
      constructor(){media=this;this.readyState='open';}
      addEventListener(name,fn){this[name]=fn;}
      removeEventListener(name,fn){if(this[name]===fn)delete this[name];}
      addSourceBuffer(){buffer={addEventListener(name,fn){this[name]=fn;},appendBuffer(){},remove(){}};return buffer;}
      endOfStream(){this.readyState='ended';}
    }};
  const client={user:{Id:'user'},deviceId:'device',request(method,path,params,body,cb){
    const request={method,path,cb,abort(){this.aborted=true;}};requests.push(request);return request;
  }};
  vm.runInNewContext(source,{window:root,Date:{now:()=>now},isFinite});
  const player=root.JellyfinPlayer(client,{Id:'abc'},48,video,{parentNode:{style:{}}},(...args)=>finished.push(args),{height:1080});
  function respond(data){requests.at(-1).cb(null,data);}
  player.open();
  respond({PlaySessionId:'session',MediaSources:[{Id:'abc',SupportsTranscoding:true,TranscodingSubProtocol:'hls'}]});
  respond(['#EXTM3U','#EXT-X-MAP:URI="hls1/main/-1.mp4"',...Array.from({length:count},(_,i)=>`#EXTINF:4,\nhls1/main/${i}.mp4`),'#EXT-X-ENDLIST'].join('\n'));
  media.sourceopen();respond(Uint8Array.from(init).buffer);buffer.updateend();
  for(let n=0;n<5;n++){end+=4;respond(Uint8Array.from(fragment(48+4*n)).buffer);buffer.updateend();}
  assert.deepEqual(assignments,[],'resume must not seek before first play');
  video.onplaying();assignments.length=0;
  return {player,video,buffer,finished,requests,assignments,timers,
    position(value){time=value-48;},
    tick(ms){const until=now+ms;for(;;){const next=[...timers].filter(([,t])=>t.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();}now=until;}};
}
// A resumed 68 s title ends at local 20 s. Only a fully loaded, stationary tail counts.
for(const state of ['paused','seeking','error','short','mismatch','moving','endedFlag','normal']){
  const f=fixture(17);
  f.video.duration=state==='mismatch'?20.2:20;
  f.position(state==='short'?67:67.88);
  if(state==='paused'||state==='seeking')f.video[state]=true;
  if(state==='error')f.video.error={code:3};
  if(state==='endedFlag')f.video.ended=f.video.paused=true;
  f.tick(2000);assert.equal(f.finished.length,0);
  if(state==='moving')f.position(67.92);
  f.tick(1000);
  if(state==='normal'||state==='endedFlag')assert.equal(f.finished[0]?.[1],true,'no ended event at a confirmed title end');
  else assert.equal(f.finished.length,0,state+' is not a confirmed title end');
  f.player.stop();
}
const tailFlicker=fixture(17);
tailFlicker.video.duration=20;
for(let i=0;i<50;i++){tailFlicker.position(i%2?67.84:67.88);tailFlicker.tick(1000);}
assert.match(tailFlicker.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/,'flickering frames are not EOF or progress');
// Move the local buffer head to 4 s: clock 19.978 ms before available data.
const gap=fixture();gap.video.buffered.start=()=>4;gap.position(51.980022);
gap.tick(4000);
assert.deepEqual(gap.assignments,[],'no silent seek across a gap');
assert.match(gap.finished[0]?.[0]||'',/Videopuffer/);
assert.equal(gap.timers.size,0,'stop clears progress polling');
for(const state of ['paused','seeking','ended']){
  const f=fixture();f.video.buffered.start=()=>4;f.position(51.980022);f.video[state]=true;f.tick(60000);
  assert.equal(f.assignments.length,0,state+' must never auto-seek');assert.equal(f.finished.length,0);f.player.stop();
}
for(const position of [48,48.5]){
  const f=fixture();f.position(position);f.tick(4000);
  assert.equal(f.assignments.length,0,'never skip a large hole or blindly nudge inside a buffered range');
  f.tick(46000);assert.match(f.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/,'detect eventless stalls');
  assert.equal(f.timers.size,0,'terminal stall cleans up timers');
}
// A long user pause is not a stall. Resume must not call play on that same source.
const paused=fixture();paused.position(56);
paused.player.key(179);paused.tick(60000);
assert.equal(paused.finished.length,0);
paused.player.key(179);
assert.equal(paused.player.ready(),false,'resume must retire the paused source immediately');
assert.equal(paused.player.position(),56);
paused.tick(45000);
assert.match(paused.finished[0]?.[0]||'',/Alte Quelle nicht geschlossen/);
assert.equal(paused.timers.size,0);
// The TV reported playback even when only two adjacent frames alternated.
const flicker=fixture();
for(let i=0;i<50;i++){flicker.position(i%2?48.04:48);flicker.tick(1000);}
assert.match(flicker.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/);
assert.deepEqual(flicker.assignments,[]);
const moving=fixture();for(let i=0;i<60;i++){moving.position(48.5+i*0.1);moving.tick(1000);}
assert.equal(moving.finished.length,0,'a progressing playback must not time out');moving.player.stop();
const appending=fixture();appending.video.buffered.start=()=>4;appending.position(51.980022);appending.buffer.updating=true;appending.tick(4000);
assert.equal(appending.assignments.length,0,'do not auto-seek during an append');appending.buffer.updating=false;appending.tick(2000);
assert.deepEqual(appending.assignments,[]);
assert.match(appending.finished[0]?.[0]||'',/Videopuffer/);
assert.equal(appending.timers.size,0);
console.log('Measured Panasonic buffer-gap and eventless-stall regressions passed');
