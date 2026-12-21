import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const app=process.env.JELLYFIN_TEST_APP;
const source=readFileSync(app?app+'/player.js':new URL('../app/player.js',import.meta.url),'utf8');
const MiB=1024*1024,limit=32*MiB;
function fixture({height=2160,size=4*MiB,paused=false}={}){
  const requests=[],finished=[],medias=[],revoked=[],active=new Set(),timers=new Map(),rejects=[];
  let ranges=[],timer=0,time=0,autoMetadata=true;
  const video={readyState:1,get currentTime(){return time;},set currentTime(value){if(this.readyState===0)throw Object.assign(new Error('metadata unavailable'),{name:'InvalidStateError'});time=value;},paused:true,seeking:false,ended:false,playbackRate:1.25,defaultPlaybackRate:1.25,muted:true,
    get buffered(){return {length:ranges.length,start:i=>ranges[i][0],end:i=>ranges[i][1]};},
    play(){this.paused=false;this.onplaying();return {catch(fn){rejects.push(fn);}};},
    pause(){this.paused=true;this.onpause?.();},removeAttribute(){delete this.src;},
    load(){time=0;this.readyState=0;ranges=[];this.playbackRate=this.defaultPlaybackRate;this.ontimeupdate?.();}
  };
  const root={setTimeout(fn,ms){timers.set(++timer,{fn,ms});return timer;},clearTimeout(i){timers.delete(i);},
    URL:{createObjectURL(){const url='blob:'+medias.length;active.add(url);assert.equal(active.size,1,'release old URL before attaching a new source');return url;},revokeObjectURL(url){active.delete(url);revoked.push(url);}},
    MediaSource:class{
      static isTypeSupported(){return true;}
      constructor(){medias.push(this);this.readyState='closed';}
      addEventListener(name,fn){this[name]=fn;}
      addSourceBuffer(){
        return this.buffer={bytes:0,removals:[],updating:false,
          addEventListener(name,fn){this[name]=fn;},
          appendBuffer(data){this.bytes+=data.byteLength;this.updating=true;if(data.segment>=0){const from=data.segment*4,to=from+4;ranges=ranges.length?[[Math.min(ranges[0][0],from),to]]:[[from,to]];}},
          // Model the measured Panasonic range loss, not a normative MSE implementation.
          remove(a,b){this.removals.push([a,b]);ranges=[];this.updating=true;}
        };
      }
      endOfStream(){this.readyState='ended';}
    }};
  const client={user:{Id:'user'},deviceId:'device',request(method,path,params,body,cb){
    const r={method,path,params:{...params},body,cb,done:false,abort(){this.aborted=true;this.cb({message:'aborted'});}};requests.push(r);return r;
  }};
  vm.runInNewContext(source,{window:root,Date:{now:()=>20000},isFinite});
  const player=root.JellyfinPlayer(client,{Id:'abc'},0,video,{parentNode:{style:{}}},(...args)=>finished.push(args),{height,paused,audio:2,subtitle:3,sourceId:'src'});
  player.open();requests.at(-1).done=true;requests.at(-1).cb(null,{PlaySessionId:'session',MediaSources:[{Id:'src',SupportsTranscoding:true,TranscodingSubProtocol:'hls',MediaStreams:[{Type:'Audio',Index:2},{Type:'Subtitle',Index:3}]}]});
  requests.at(-1).done=true;requests.at(-1).cb(null,['#EXTM3U','#EXT-X-MAP:URI="hls1/main/-1.mp4"',...Array.from({length:300},(_,i)=>`#EXTINF:4,\nhls1/main/${i}.mp4`),'#EXT-X-ENDLIST'].join('\n'));
  function pending(){return requests.find(r=>r.method==='GET'&&!r.done&&!r.aborted);}
  function respond(bytes){const r=pending();assert.ok(r,'pending media request');r.done=true;const part=Number(/(-?\d+)\.mp4$/.exec(r.path)[1]);const data=new ArrayBuffer(bytes??(part<0?1024:size));data.segment=part;r.cb(null,data);}
  function metadata(){video.readyState=1;video.onloadedmetadata?.();}
  function settle(){for(let i=0;i<100;i++){
    const media=medias.at(-1);if(finished.length)return;
    if(media.readyState==='closed'){media.readyState='open';media.sourceopen();continue;}
    if(autoMetadata&&video.readyState===0){metadata();continue;}
    if(media.buffer?.updating){media.buffer.updating=false;media.buffer.updateend();continue;}
    if(pending()){respond();continue;}return;
  }throw Error('pump did not settle');}
  function advance(time){video.currentTime=time;video.ontimeupdate();settle();}
  return {root,video,player,requests,finished,medias,revoked,active,timers,rejects,pending,respond,settle,advance,metadata,delayMetadata(){autoMetadata=false;}};
}
const failures=[];
function test(name,run){try{run();console.log('PASS '+name);}catch(e){failures.push(e);console.error('FAIL '+name+': '+e.message);}}
test('measured cleanup trigger never deletes unplayed Panasonic data',()=>{
  const f=fixture({size:128*1024});f.settle();f.advance(8.880022);f.advance(12.840022);
  assert.equal(f.medias[0].buffer.removals.length,0,'no partial SourceBuffer.remove');
  assert.equal(f.video.buffered.start(0),0);f.advance(21.040022);assert.equal(f.finished.length,0);f.player.stop();
});
for(const height of [2160,1080])test(`long ${height}p playback rotates bounded sources without another server session`,()=>{
  const f=fixture({height});f.settle();
  for(let t=4;t<300;t+=4){f.advance(t+0.2);assert.equal(f.video.currentTime,t+0.2,'restore exact current position');}
  assert.ok(f.medias.length>3,'recycle rather than accumulate unbounded media');
  assert.ok(f.medias.every(m=>m.buffer.bytes<=limit),'32 MiB append ceiling per MediaSource');
  assert.equal(f.finished.length,0);assert.equal(f.requests.filter(r=>r.path.includes('PlaybackInfo')).length,1);
  assert.equal(f.requests.filter(r=>r.path.endsWith('main.m3u8')).length,1);
  assert.equal(f.requests.filter(r=>r.method==='DELETE').length,0);
  const mediaRequests=f.requests.filter(r=>r.path.endsWith('.mp4'));
  assert.ok(mediaRequests.every(r=>r.params.mediaSourceId==='src'&&r.params.playSessionId==='session'&&r.params.audioStreamIndex===2&&r.params.subtitleStreamIndex===3));
  assert.equal(f.video.playbackRate,1.25);assert.equal(f.video.muted,true);assert.equal(f.player.height,height);
  assert.ok(f.requests.filter(r=>r.path.startsWith('/Sessions/Playing')).every(r=>!r.body.IsPaused),'a rolling reset is not an owner pause');
  f.player.stop();assert.equal(f.revoked.length,f.medias.length);assert.equal(f.active.size,0);assert.equal(f.timers.size,0);assert.equal(f.finished.length,1);
});
function rotate(f){f.settle();for(let t=4;t<100&&f.medias.length===1;t+=4)f.advance(t+0.2);assert.equal(f.medias.length,2,'reach first reset');}
test('paused reset preserves pause, position and ignores stale decoder events',()=>{
  const f=fixture();f.settle();f.video.pause();rotate(f);const time=f.video.currentTime;
  assert.equal(f.video.paused,true);assert.ok(time>0);const count=f.requests.length;
  f.medias[0].sourceopen();f.medias[0].buffer.updateend();f.medias[0].buffer.error();
  for(const reject of f.rejects)reject();
  assert.equal(f.finished.length,0);assert.equal(f.requests.length,count);
  assert.equal(f.video.currentTime,time);f.player.stop();
});
test('late play promise rejection from a detached source is ignored',()=>{
  const f=fixture();f.settle();const oldReject=f.rejects[0];
  for(let t=4;t<100&&f.medias.length===1;t+=4){f.video.currentTime=t+0.2;f.video.ontimeupdate();while(f.pending()){f.respond();if(f.medias.length>1)break;const b=f.medias.at(-1).buffer;if(b.updating){b.updating=false;b.updateend();}}}
  assert.equal(f.medias.length,2);oldReject();assert.equal(f.finished.length,0);f.settle();f.player.stop();
});
test('stop while reset is attaching reports saved position and cleans once',()=>{
  const f=fixture();f.settle();let saved;
  for(let t=4;t<100&&f.medias.length===1;t+=4){saved=t+0.2;f.video.currentTime=saved;f.video.ontimeupdate();while(f.pending()){f.respond();if(f.medias.length>1)break;const b=f.medias.at(-1).buffer;if(b.updating){b.updating=false;b.updateend();}}}
  assert.equal(f.medias.length,2);assert.equal(f.player.ready(),false);f.player.stop();f.player.stop();
  const stopped=f.requests.filter(r=>r.path==='/Sessions/Playing/Stopped');assert.equal(stopped.length,1);assert.equal(stopped[0].body.PositionTicks,Math.round(saved*10000000));
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);f.medias[1].sourceopen();assert.equal(f.finished.length,1);
});
test('oversize fragment aborts before append instead of restarting repeatedly',()=>{
  const f=fixture();const media=f.medias.at(-1);media.readyState='open';media.sourceopen();f.respond(1024);media.buffer.updating=false;media.buffer.updateend();
  f.respond(limit+1);assert.match(f.finished[0]?.[0]||'',/Pufferlimit/);assert.ok(media.buffer.bytes<=limit);assert.equal(f.medias.length,1);assert.equal(f.active.size,0);
});
test('oversize transfer is aborted during download',()=>{
  const f=fixture();const media=f.medias.at(-1);media.readyState='open';media.sourceopen();const r=f.pending();assert.equal(typeof r.onprogress,'function');r.onprogress({loaded:limit+1});
  assert.equal(r.aborted,true);assert.match(f.finished[0]?.[0]||'',/Pufferlimit/);assert.equal(f.timers.size,0);
});
test('failed MediaSource recreation still stops the original encoding session',()=>{
  const f=fixture();f.settle();f.root.MediaSource=class {constructor(){throw Error('allocation failed');}};
  for(let t=4;t<100&&!f.finished.length;t+=4)f.advance(t+0.2);
  assert.match(f.finished[0]?.[0]||'',/MediaSource/);assert.equal(f.requests.filter(r=>r.method==='DELETE').length,1);
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
for(const paused of [false,true])test(`Auto fallback during reset retains owner pause=${paused}`,()=>{
  const f=fixture({height:'auto'});f.settle();if(paused)f.video.pause();
  const Original=f.root.MediaSource;f.root.MediaSource=class extends Original {addSourceBuffer(){throw Error('buffer allocation failed');}};
  for(let t=4;t<100&&!f.finished.length;t+=4)f.advance(t+0.2);
  assert.equal(f.finished[0]?.[2]?.height,1080);assert.equal(f.finished[0][2].paused,paused);
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
for(const paused of [false,true])test(`unopened reset source has a watchdog with owner pause=${paused}`,()=>{
  const f=fixture();f.settle();if(paused)f.video.pause();
  for(let t=4;t<100&&f.medias.length===1;t+=4){f.video.currentTime=t+0.2;f.video.ontimeupdate();while(f.pending()){f.respond();if(f.medias.length>1)break;const b=f.medias.at(-1).buffer;if(b.updating){b.updating=false;b.updateend();}}}
  assert.equal(f.medias.length,2);assert.equal(f.player.ready(),false);
  const watchdog=[...f.timers.values()].find(t=>t.ms===45000);assert.ok(watchdog,'watchdog must cover attachment, including the temporary detach pause');
  watchdog.fn();assert.match(f.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/);assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
test('no-progress budget exhaustion fails once rather than looping sources',()=>{
  const f=fixture({size:17*MiB});f.settle();assert.match(f.finished[0]?.[0]||'',/Pufferlimit/);assert.equal(f.medias.length,1);
});
function waitForResetMetadata(f){
  f.settle();f.delayMetadata();let saved;
  for(let t=4;t<100&&f.medias.length===1;t+=4){saved=t+0.2;f.advance(saved);}
  assert.equal(f.medias.length,2);return saved;
}
for(const paused of [false,true])test(`late metadata after cached-fragment updateend preserves pause=${paused}`,()=>{
  const f=fixture();f.settle();if(paused)f.video.pause();const saved=waitForResetMetadata(f);
  assert.equal(f.finished.length,0,'do not set currentTime while HAVE_NOTHING');assert.equal(f.video.readyState,0);assert.equal(f.player.ready(),false);
  assert.equal(f.pending(),undefined,'wait rather than appending the entire remaining movie');
  f.metadata();f.settle();assert.equal(f.player.ready(),true);assert.equal(f.video.currentTime,saved);assert.equal(f.video.paused,paused);
  f.video.currentTime=saved+1;f.metadata();assert.equal(f.video.currentTime,saved+1,'duplicate metadata event must not seek again');f.player.stop();
});
test('stop while metadata is pending preserves position and ignores later metadata',()=>{
  const f=fixture();const saved=waitForResetMetadata(f);assert.equal(f.finished.length,0);
  f.player.stop();f.metadata();const stopped=f.requests.filter(r=>r.path==='/Sessions/Playing/Stopped');
  assert.equal(stopped.length,1);assert.equal(stopped[0].body.PositionTicks,Math.round(saved*10000000));assert.equal(f.finished.length,1);assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
test('missing metadata is still covered by the attachment watchdog',()=>{
  const f=fixture();waitForResetMetadata(f);assert.equal(f.finished.length,0);
  const timer=[...f.timers.values()].find(t=>t.ms===45000);assert.ok(timer);timer.fn();assert.match(f.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/);assert.equal(f.timers.size,0);
});
test('initial playback also waits for late metadata',()=>{
  const f=fixture();f.video.readyState=0;f.delayMetadata();f.settle();
  assert.equal(f.finished.length,0);assert.equal(f.player.ready(),false);assert.equal(f.pending(),undefined);
  f.metadata();f.settle();assert.equal(f.player.ready(),true);assert.equal(f.video.paused,false);f.player.stop();
});
test('metadata before first media updateend does not start playback early',()=>{
  const f=fixture();const media=f.medias[0];media.readyState='open';media.sourceopen();f.respond(1024);media.buffer.updating=false;media.buffer.updateend();
  f.metadata();assert.equal(f.player.ready(),false);assert.equal(f.video.paused,true);f.respond();media.buffer.updating=false;media.buffer.updateend();assert.equal(f.player.ready(),true);f.player.stop();
});
if(failures.length)throw new AggregateError(failures,'MSE buffer regressions failed');
console.log('Bounded MSE lifetime, Panasonic cleanup, stale events and reset-state regressions passed');
