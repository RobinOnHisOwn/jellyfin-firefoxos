import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const app=process.env.JELLYFIN_TEST_APP;
const source=readFileSync(app?app+'/player.js':new URL('../app/player.js',import.meta.url),'utf8');
function fixture(){
  let now=0,id=0,media,buffer,end=48;
  const timers=new Map(),requests=[],finished=[],assignments=[];
  let time=0;
  const video={paused:true,seeking:false,ended:false,playbackRate:1,
    get currentTime(){return time;},set currentTime(value){assignments.push(value);time=value;},
    buffered:{length:1,start:()=>48,end:()=>end},
    play(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){},load(){}};
  const root={setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id;},clearTimeout(id){timers.delete(id);},
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},MediaSource:class{
      static isTypeSupported(){return true;}
      constructor(){media=this;this.readyState='open';}
      addEventListener(name,fn){this[name]=fn;}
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
  respond(['#EXTM3U','#EXT-X-MAP:URI="hls1/main/-1.mp4"',...Array.from({length:20},(_,i)=>`#EXTINF:4,\nhls1/main/${i}.mp4`),'#EXT-X-ENDLIST'].join('\n'));
  media.sourceopen();respond(new ArrayBuffer(16));buffer.updateend();
  for(let n=0;n<5;n++){end+=4;respond(new ArrayBuffer(16));buffer.updateend();}
  video.onplaying();assignments.length=0;
  return {player,video,buffer,finished,requests,assignments,timers,
    position(value){time=value;},
    tick(ms){const until=now+ms;for(;;){const next=[...timers].filter(([,t])=>t.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();}now=until;}};
}
// Exact TV sample: no waiting/error event, playing clock 19.978 ms before available data.
const gap=fixture();gap.position(47.980022);const before=gap.requests.length;
gap.tick(4000);
assert.ok(gap.video.currentTime>48&&gap.video.currentTime<48.1,'recover the measured 20ms buffer gap without a waiting event');
assert.equal(gap.requests.length,before,'gap repair reuses buffered data, not a new server session');
assert.equal(gap.finished.length,0);gap.player.stop();assert.equal(gap.timers.size,0,'stop clears progress polling');
for(const state of ['paused','seeking','ended']){
  const f=fixture();f.position(47.980022);f.video[state]=true;f.tick(60000);
  assert.equal(f.assignments.length,0,state+' must never auto-seek');assert.equal(f.finished.length,0);f.player.stop();
}
for(const position of [47,48.5]){
  const f=fixture();f.position(position);f.tick(4000);
  assert.equal(f.assignments.length,0,'never skip a large hole or blindly nudge inside a buffered range');
  f.tick(46000);assert.match(f.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/,'detect eventless stalls');
  assert.equal(f.timers.size,0,'terminal stall cleans up timers');
}
const moving=fixture();for(let i=0;i<60;i++){moving.position(48.5+i*0.1);moving.tick(1000);}
assert.equal(moving.finished.length,0,'a progressing playback must not time out');moving.player.stop();
const appending=fixture();appending.position(47.980022);appending.buffer.updating=true;appending.tick(4000);
assert.equal(appending.assignments.length,0,'do not auto-seek during an append');appending.buffer.updating=false;appending.tick(2000);
assert.equal(appending.assignments.length,1);appending.player.stop();
const refusing=fixture();
Object.defineProperty(refusing.video,'currentTime',{get:()=>47.980022,set:value=>refusing.assignments.push(value)});
refusing.tick(10000);assert.equal(refusing.assignments.length,2,'bound correction attempts at the same gap');
assert.match(refusing.finished[0]?.[0]||'',/Pufferlücke/);assert.equal(refusing.timers.size,0);
console.log('Measured Panasonic buffer-gap and eventless-stall regressions passed');
