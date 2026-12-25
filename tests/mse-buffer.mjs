import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {init,fragment} from './fmp4.mjs';
const app=process.env.JELLYFIN_TEST_APP;
const source=readFileSync(app?app+'/player.js':new URL('../app/player.js',import.meta.url),'utf8');
const MiB=1024*1024,limit=32*MiB;

function fixture({worker='sync',muted=true,skew=512,height=2160,size=4*MiB,sizes,paused=false,count=300,corrupt,start=0,lengths=[]}={},script=source){
  const duration=i=>lengths[i]??4,starts=[0];
  for(let i=0;i<count;i++)starts.push(starts[i]+duration(i));
  const writes=[],parts=[],status={parentNode:{style:{}}};
  const requests=[],finished=[],medias=[],revoked=[],active=new Set(),timers=new Map(),rejects=[];
  let ranges=[],timer=0,time=0,autoMetadata=true,closing;
  function notifyClose(){
    const old=closing;closing=null;
    old?.sourceclose?.();
  }
  const video={style:{visibility:'visible'},readyState:1,get currentTime(){return time;},set currentTime(value){if(this.readyState===0)throw Object.assign(new Error('metadata unavailable'),{name:'InvalidStateError'});writes.push(value);time=value;},paused:true,seeking:false,ended:false,playbackRate:1.25,defaultPlaybackRate:1.25,muted,
    get buffered(){return {length:ranges.length,start:i=>ranges[i][0],end:i=>ranges[i][1]};},
    play(){this.paused=false;this.onplaying();return {catch(fn){rejects.push(fn);}};},
    pause(){this.paused=true;this.onpause?.();},removeAttribute(){delete this.src;},
    load(){
      const old=medias.at(-1);
      if(old&&old.readyState!=='closed'){old.readyState='closed';closing=old;}
      time=0;this.ended=false;this.readyState=0;ranges=[];this.playbackRate=this.defaultPlaybackRate;this.ontimeupdate?.();}
  };
  const root={setTimeout(fn,ms){timers.set(++timer,{fn,ms});return timer;},clearTimeout(i){timers.delete(i);},
    URL:{createObjectURL(){const url='blob:'+medias.length;active.add(url);assert.equal(active.size,1,'release old URL before attaching a new source');return url;},revokeObjectURL(url){active.delete(url);revoked.push(url);}},
    MediaSource:class{
      static isTypeSupported(){return true;}
      constructor(){medias.push(this);this.readyState='closed';}
      addEventListener(name,fn){this[name]=fn;}
      removeEventListener(name,fn){if(this[name]===fn)delete this[name];}
      addSourceBuffer(){
        return this.buffer={bytes:0,removals:[],updating:false,
          addEventListener(name,fn){this[name]=fn;},
          appendBuffer(data){
            this.bytes+=data.byteLength;this.updating=true;
            if(data.segment<0)return;
            const view=new DataView(data);
            const from=view.getUint32(48)/12800;
            const audio=view.getUint32(92);
            if(skew<0)assert.ok(Math.abs(audio/48000-from-skew/48000)<=0.5/12800,'preserve leading AAC within one rounding step');
            else assert.equal(audio,from*48000+skew,'preserve AAC skew');
            parts.push([data.segment,from]);
            ranges=ranges.length?[[Math.min(ranges[0][0],from),from+duration(data.segment)]]:[[from,from+duration(data.segment)]];
          },
          // Model the measured Panasonic range loss, not a normative MSE implementation.
          remove(a,b){this.removals.push([a,b]);ranges=[];this.updating=true;}
        };
      }
      endOfStream(){this.readyState='ended';this.duration=video.duration=ranges.at(-1)[1];}
    }};
  const jobs=[],transfers=[],workers=new Set(),scripts=new Map();
  if(worker){
    const urls=root.URL;
    root.Blob=class{constructor(parts){this.code=parts.join('');}};
    root.URL={
      createObjectURL(obj){
        if(!(obj instanceof root.Blob))return urls.createObjectURL(obj);
        const url='worker:'+transfers.length;scripts.set(url,obj);return url;
      },
      revokeObjectURL(url){if(!scripts.delete(url))urls.revokeObjectURL(url);}
    };
    root.Worker=class{
      constructor(url){
        assert.ok(scripts.has(url));assert.equal(workers.size,0);
        if(worker==='refused')throw Error('blocked');
        workers.add(this);this.total=0;
        this.context=vm.createContext({});
        vm.runInContext(scripts.get(url).code,this.context);
      }
      postMessage(data,list){
        assert.equal(medias.at(-1).buffer.updating,false);
        assert.equal(list.length,1);assert.equal(list[0],data);
        this.total+=data.byteLength;assert.ok(this.total<=16*MiB);
        transfers.push(data.segment);
        if(worker==='copy')return;
        const received=structuredClone(data,{transfer:list});
        if(worker==='timeout')return;
        if(worker==='error'){jobs.push(()=>this.onerror());return;}
        const ack=this.onmessage;
        if(worker==='sync'){ack({data:received.byteLength});return;}
        this.context.postMessage=size=>jobs.push(()=>ack({data:worker==='wrong'?0:size}));
        this.context.onmessage({data:received});
      }
      terminate(){workers.delete(this);}
    };
  }
  const client={user:{Id:'user'},deviceId:'device',request(method,path,params,body,cb){
    const r={method,path,params:{...params},body,cb,done:false,abort(){this.aborted=true;this.cb({message:'aborted'});}};requests.push(r);return r;
  }};
  vm.runInNewContext(script,{window:root,Date:{now:()=>20000},isFinite});
  const player=root.JellyfinPlayer(client,{Id:'abc'},start,video,status,(...args)=>finished.push(args),{height,paused,audio:2,subtitle:3,sourceId:'src'});
  player.open();
  if(finished.length)return {finished,requests,medias};
  requests.at(-1).done=true;requests.at(-1).cb(null,{PlaySessionId:'session',MediaSources:[{Id:'src',SupportsTranscoding:true,TranscodingSubProtocol:'hls',MediaStreams:[{Type:'Audio',Index:2},{Type:'Subtitle',Index:3}]}]});
  requests.at(-1).done=true;requests.at(-1).cb(null,['#EXTM3U','#EXT-X-MAP:URI="hls1/main/-1.mp4"',...Array.from({length:count},(_,i)=>`#EXTINF:${duration(i)},\nhls1/main/${i}.mp4`),'#EXT-X-ENDLIST'].join('\n'));
  function pending(){return requests.find(r=>r.method==='GET'&&!r.done&&!r.aborted);}
  function respond(lengthOverride){
    const r=pending();assert.ok(r,'pending media request');r.done=true;
    const part=Number(/(-?\d+)\.mp4$/.exec(r.path)[1]);
    const length=lengthOverride??(sizes?sizes[part+1]:part<0?1024:size);
    assert.ok(Number.isInteger(length),'missing size for segment '+part);
    const data=new ArrayBuffer(length);data.segment=part;
    const header=part<0?init:fragment(starts[part],skew), bytes=Buffer.from(data);
    header.copy(bytes);bytes.writeUInt32BE(length-header.length,header.length);bytes.write('free',header.length+4);
    corrupt?.(bytes,part);
    r.cb(null,data);
  }
  function metadata(local=time){time=local;video.readyState=1;video.onloadedmetadata?.();}
  function settle(network=true){for(let i=0;i<100;i++){
    notifyClose();
    const media=medias.at(-1);if(finished.length)return;
    if(media.readyState==='closed'){media.readyState='open';media.sourceopen();continue;}
    if(autoMetadata&&video.readyState===0){metadata();continue;}
    if(media.buffer?.updating){media.buffer.updating=false;media.buffer.updateend();continue;}
    if(network&&jobs.length){jobs.shift()();continue;}
    if(network&&pending()){respond();continue;}return;
  }throw Error('pump did not settle');}
  function advance(local){time=local;video.ontimeupdate();settle();}
  function poll(local=time){
    time=local;
    const [id,t]=[...timers].sort((a,b)=>a[1].ms-b[1].ms)[0];
    timers.delete(id);t.fn();
  }
  function ended(){time=video.duration;video.ended=true;video.paused=true;video.onended();}
  function evictTo(head){ranges=[[head,ranges[0][1]]];}
  return {evictTo,jobs,transfers,workers,scripts,root,video,player,writes,parts,status,poll,ended,notifyClose,requests,finished,medias,revoked,active,timers,rejects,pending,respond,settle,advance,metadata,delayMetadata(){autoMetadata=false;}};
}
const failures=[];
function test(name,run){try{run();console.log('PASS '+name);}catch(e){failures.push(e);console.error('FAIL '+name+': '+e.message);}}
test('resume 21:15.24 at segment 318 without a native seek or early progress',()=>{
  const f=fixture({start:1275.24,count:400,size:1024,muted:false});f.settle();
  assert.deepEqual(f.parts,[[318,0],[319,4]]);
  assert.deepEqual(f.writes,[]);
  assert.equal(f.player.position(),1275.24);
  assert.equal(f.medias[0].duration,328);
  f.advance(3.21);
  assert.equal(f.video.muted,true);
  assert.equal(f.requests.some(r=>r.path.includes('/Sessions/')),false);
  f.advance(3.26);
  assert.equal(f.video.muted,false);
  assert.equal(f.requests.find(r=>r.path==='/Sessions/Playing').body.PositionTicks,12752600000);
  f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,12752600000);
});
test('resume waits for an asynchronous duration change before the first media append',()=>{
  const f=fixture({start:1275.24,count:400,size:1024});
  const media=f.medias[0];
  Object.defineProperty(media,'duration',{set(){this.buffer.updating=true;}});
  f.settle(false);f.respond();
  media.buffer.updating=false;media.buffer.updateend();
  assert.equal(media.buffer.updating,true);
  assert.equal(f.pending(),undefined);
  f.settle();
  assert.equal(f.player.ready(),true);
  f.player.stop();
});
for(const skew of [-1024,-16])test('FFmpeg resume preserves an AAC lead of '+(-skew)+' samples across fragments',()=>{
  const f=fixture({start:1275.24,count:400,size:1024,skew});f.settle();
  assert.equal(f.finished.length,0);
  assert.equal(f.parts[0][1],Math.round(-skew*12800/48000)/12800);
  assert.ok(Math.abs(f.medias[0].duration-(328-skew/48000))<1e-9);
  assert.equal(Math.round((f.parts[1][1]-f.parts[0][1])*12800),4*12800);
  f.advance(3.5-skew/48000);
  assert.equal(f.player.position(),1275.5);
  f.player.stop();
});
test('reject a first track more than 50 ms before the selected fragment',()=>{
  const f=fixture({start:20,count:20,size:1024,skew:-2401});f.settle();
  assert.match(f.finished[0]?.[0]||'',/Zeitachse/);
  assert.equal(f.parts.length,0);
});
for(const paused of [false,true])test('block keys at 84.24 land at 72 and 96 without muted preroll, paused='+paused,()=>{
  const f=fixture({size:1024,muted:false});f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  f.advance(84.24);
  if(paused)f.video.pause();
  for(const [key,expected] of [['MediaRewind',72],['ArrowRight',84],['MediaFastForward',96]]){
    if(key==='MediaFastForward'&&!paused)f.advance(0.24);
    f.player.key(0,key);f.settle();
    assert.equal(f.player.position(),expected);
    assert.deepEqual(f.parts.at(-2),[expected/4,0]);
    assert.equal(f.video.muted,false);
    assert.equal(f.video.paused,paused);
  }
  f.player.stop();
});
test('three actual playlist segments, clamped to playable boundaries',()=>{
  const f=fixture({size:1024,count:6,lengths:[3.75,4.125,4,4,4,0.08],muted:false});
  f.settle();f.player.key(37);assert.equal(f.medias.length,1);
  f.player.key(39);f.settle();assert.equal(f.player.position(),11.875);
  f.player.key(39);f.settle();assert.equal(f.player.position(),15.875);
  f.advance(f.video.currentTime+1);
  assert.equal(f.player.position(),16.875);
  f.player.key(39);assert.equal(f.player.position(),16.875,'forward never moves backwards');
  f.player.key(37);f.settle();assert.equal(f.player.position(),3.75);
  f.player.key(37);f.settle();assert.equal(f.player.position(),0);
  assert.equal(f.video.muted,false);
  f.player.stop();
});
test('Panasonic 40 → 52: first buffered skip replaces the source before the 52.2 s freeze',()=>{
  const f=fixture({size:1024,height:720,muted:false});f.settle();
  for(let t=4;t<=40;t+=4)f.advance(t);
  assert.ok(f.video.buffered.end(0)>52);
  const before=f.parts.length;
  f.player.key(39);
  assert.deepEqual(f.writes,[],'never seek natively into the warm buffer');
  assert.equal(f.player.position(),52);
  assert.equal(f.medias[0].readyState,'closed');
  f.settle();
  assert.equal(f.medias.length,2);
  assert.equal(f.video.currentTime,0);
  assert.deepEqual(f.parts[before],[13,0]);
  assert.equal(f.video.paused,false);
  assert.equal(f.video.muted,false);
  for(const time of [0.2,1.2,2.2,3.2]){f.advance(time);f.poll();}
  assert.equal(f.player.position(),55.2);
  assert.equal(f.medias.length,2);
  f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,552000000);
});
for(const paused of [false,true])test('toggle during sourceclose changes the requested pause state: '+paused,()=>{
  const f=fixture({size:1024});f.settle();f.advance(4);
  if(paused)f.player.key(179);
  f.player.seek(33);assert.equal(f.player.ready(),false);
  f.player.key(179);
  f.settle();
  assert.equal(f.video.paused,!paused);
  assert.equal(f.player.position(),33);
  f.player.stop();
});
for(const paused of [true,false])test('buffered precise seek restarts at the keyframe, paused='+paused,()=>{
  const f=fixture({size:1024,height:1080,muted:false});f.settle();
  if(paused)f.video.pause();
  f.player.seek(13);f.settle();
  assert.equal(f.medias.length,2);assert.equal(f.player.position(),13);
  assert.equal(f.video.paused,paused);assert.deepEqual(f.writes,[]);
  assert.equal(f.video.muted,true);
  if(paused)f.player.key(179);
  f.advance(1);
  assert.equal(f.video.muted,false);assert.equal(f.player.position(),13);
  f.player.stop();
});
test('unbuffered fast-forward cancels an obsolete GET and waits for sourceclose',()=>{
  const f=fixture({size:1024});f.video.muted=false;f.settle();
  f.video.currentTime=1;f.video.ontimeupdate();
  const old=f.pending();
  f.player.key(39);
  assert.equal(old.aborted,true);
  old.onprogress({loaded:9*MiB});old.cb({message:'stale'});
  assert.equal(f.medias.length,1);
  assert.equal(f.player.position(),12);
  f.settle();
  assert.deepEqual(f.parts.slice(-2),[[3,0],[4,4]]);
  assert.equal(f.video.currentTime,0);
  assert.equal(f.video.muted,false,'no preroll on a block jump');
  assert.equal(f.finished.length,0);
  f.advance(0.1);
  assert.equal(f.player.position(),12.1);
  f.player.stop();
});
test('seek skips a pending retry and requests the new segment immediately',()=>{
  const f=fixture({size:1024});f.settle();
  f.video.currentTime=1;f.video.ontimeupdate();
  const old=f.pending();old.done=true;old.cb({code:'timeout'});
  const retry=[...f.timers].find(([,t])=>t.ms===1000 && t.fn.name!=='checkProgress');
  assert.ok(retry);
  f.player.seek(33);f.settle();
  assert.equal(f.timers.has(retry[0]),false);
  assert.equal(f.parts.at(-2)[0],8);
  assert.equal(f.player.position(),33);
  f.player.stop();
});
test('repeated skips during sourceclose accumulate without loading intermediate fragments',()=>{
  const f=fixture({size:1024});f.settle();f.advance(4);
  f.player.key(39);f.player.key(39);f.player.key(39);f.player.key(37);
  assert.equal(f.player.position(),28);
  f.settle();
  assert.equal(f.medias.length,2);
  assert.equal(f.parts.at(-2)[0],7);
  assert.equal(f.player.position(),28);
  f.player.stop();
});
test('resume replaces the paused decoder at the same absolute position, even twice',()=>{
  const f=fixture({size:1024,start:48,muted:false});f.settle();
  for(const [local,absolute,segment] of [[6.5,54.5,13],[4,56,14]]){
    f.advance(local);
    const old=f.medias.at(-1),before=f.parts.length;
    f.player.key(13,'Enter');
    assert.equal(f.player.paused(),true);
    assert.equal(f.requests.at(-1).body.IsPaused,true);
    assert.equal(f.requests.at(-1).body.PositionTicks,absolute*1e7);
    f.player.key(179);
    assert.equal(old.readyState,'closed','never resume the previously playing decoder');
    assert.equal(f.player.paused(),false);
    assert.equal(f.player.position(),absolute);
    f.settle();
    assert.deepEqual(f.parts[before],[segment,0]);
    assert.equal(f.video.currentTime,0);
    assert.equal(f.video.paused,false);
    assert.equal(f.video.playbackRate,1.25);
    if(local===6.5){
      f.advance(2.4);
      assert.equal(f.video.muted,true);assert.equal(f.player.position(),54.5);
      assert.equal(f.requests.filter(r=>r.path.endsWith('/Progress')).at(-1).body.IsPaused,true);
      f.advance(2.5);
    }
    assert.equal(f.video.muted,false);
    const progress=f.requests.filter(r=>r.path.endsWith('/Progress')).at(-1).body;
    assert.equal(progress.PositionTicks,absolute*1e7);assert.equal(progress.IsPaused,false);
  }
  assert.equal(f.medias.length,3);assert.deepEqual(f.writes,[]);
  assert.equal(f.requests.filter(r=>r.path==='/Sessions/Playing').length,1);
  f.player.stop();
  assert.equal(f.timers.size+f.active.size+f.workers.size,0);
});
test('pause during resume holds the replacement until play without another restart',()=>{
  const f=fixture({size:1024,muted:false});f.settle();f.advance(7.5);
  f.player.key(179);f.player.key(179);f.player.key(179);
  f.settle();
  assert.equal(f.medias.length,2);
  assert.equal(f.video.paused,true);assert.equal(f.player.position(),7.5);
  f.player.key(179);f.advance(3.5);
  assert.equal(f.video.paused,false);assert.equal(f.video.muted,false);
  assert.equal(f.medias.length,2);assert.equal(f.player.position(),7.5);
  f.player.stop();
});
test('transfer only completed media fragments and report a three-block rewind',()=>{
  const f=fixture({worker:true});f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  assert.equal(f.player.position(),84);
  assert.equal(f.medias.length,1);
  assert.equal(f.medias[0].readyState,'open');
  assert.deepEqual(f.transfers,Array.from({length:23},(_,i)=>i));
  assert.deepEqual(f.medias[0].buffer.removals,[]);
  f.player.key(13,'Enter');assert.equal(f.video.paused,true);
  f.player.key(13,'Enter');f.settle();assert.equal(f.video.paused,false);
  f.player.key(37,'ArrowLeft');assert.equal(f.player.position(),72);
  f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,720000000);
  assert.equal(f.workers.size+f.scripts.size+f.active.size+f.timers.size,0);
});
for(const paused of [false,true])test('84 → 74 decodes from 72 without native seek, paused='+paused,()=>{
  const f=fixture({worker:true,size:1024});
  f.video.muted=paused;f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  if(paused)f.video.pause();
  const before=f.requests.length;
  f.player.seek(74);f.settle();
  assert.equal(f.medias.length,2);
  assert.deepEqual(f.writes,[]);
  assert.deepEqual(f.parts.slice(-2),[[18,0],[19,4]]);
  assert.equal(f.video.paused,paused);
  if(paused)f.player.key(179);
  f.advance(1.98);
  assert.equal(f.player.position(),74);
  assert.equal(f.video.muted,true);
  assert.equal(f.video.style.visibility,'visible','keep preroll visible so the Panasonic clock can advance');
  assert.equal(f.requests.slice(before).filter(r=>r.path.includes('/Sessions/')).length,0);
  f.advance(2.04);
  assert.equal(f.video.style.visibility,'visible');
  assert.equal(f.video.muted,paused);
  assert.equal(f.player.position(),74.04);
  assert.equal(f.requests.filter(r=>r.path.endsWith('/Progress')).at(-1).body.PositionTicks,740400000);
  f.player.stop();
});
test('two backward jumps then Stop restore the original output and report the last target',()=>{
  const f=fixture({worker:true,size:1024});
  f.video.style.visibility='';f.video.muted=false;f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  f.player.key(37);f.settle();f.advance(1);
  f.player.key(37);f.settle();
  assert.equal(f.player.position(),60);
  assert.equal(f.video.muted,false,'the second target is an exact segment boundary');
  f.player.stop();
  assert.equal(f.video.style.visibility,'');
  assert.equal(f.video.muted,false);
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,600000000);
  assert.equal(f.timers.size+f.active.size+f.workers.size+f.scripts.size,0);
});
test('pending append at 84.72, extra updateend and 30 minutes on the new clock',()=>{
  const f=fixture({worker:true,count:500,size:256*1024});
  f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  f.video.currentTime=84.72;f.video.ontimeupdate();f.respond();
  f.player.key(37);f.settle(false);
  assert.equal(f.medias.length,1);
  f.jobs.shift()();f.settle(false);
  assert.equal(f.medias.length,2);
  f.respond();f.settle(false);
  f.medias[1].buffer.updateend();
  assert.equal(f.requests.filter(r=>!r.done&&r.method==='GET').length,1);
  assert.ok(f.pending().path.endsWith('/18.mp4'));
  f.settle();
  assert.deepEqual(f.transfers.slice(-3),[23,18,19]);
  f.advance(2.8);
  assert.equal(f.player.position(),74.8);
  for(let local=4;local<=1728;local+=4){
    if(local%120===0)f.evictTo(local-12);
    f.advance(local);
  }
  assert.equal(f.player.position(),1800);
  assert.equal(f.medias.length,2);
  assert.deepEqual(f.transfers.slice(24),Array.from({length:434},(_,i)=>18+i));
  f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,1800e7);
  assert.equal(f.timers.size+f.active.size+f.workers.size+f.scripts.size,0);
});
test('Panasonic: alternating frames after 84 → 74 are not forward progress',()=>{
  const f=fixture({worker:true,size:2*MiB});f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  f.player.key(179);f.player.key(179);f.player.seek(74);
  assert.equal(f.player.position(),74);
  f.settle();
  // Replay the two absolute frames on the replacement clock (origin 72).
  f.poll(0);f.poll(0.200022);f.poll(12.200022);
  for(let i=0;i<44;i++)f.poll(i%2?12.200022:0.200022);
  assert.equal(f.finished.length,0);
  f.poll(0.200022);
  assert.match(f.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/);
  assert.deepEqual(f.writes,[]);
  assert.equal(f.video.style.visibility,'visible');
  assert.equal(f.requests.filter(r=>r.path.endsWith('/Stopped')&&r.body.Failed).length,1);
  assert.equal(f.timers.size+f.active.size+f.workers.size+f.scripts.size,0);
});
test('a stale clock during a manual seek cannot time out healthy playback below the old position',()=>{
  const f=fixture({worker:true,size:2*MiB});f.settle();
  for(let t=4;t<=84;t+=4)f.advance(t);
  f.poll(84);f.player.seek(10);f.settle();
  f.video.seeking=true;f.poll(84);f.video.seeking=false;
  for(let t=10;t<=60&&!f.finished.length;t++)f.poll(t);
  assert.equal(f.finished.length,0);f.player.stop();
});
test('no legacy fallback when Worker and Blob are missing',()=>{
  const f=fixture({worker:false});
  assert.equal(f.requests.length,0);
  assert.match(f.finished[0]?.[0]||'',/Worker/);
  assert.equal(f.medias.length,0);
});
test('a fragment above the transfer limit fails before append',()=>{
  const f=fixture({worker:true,sizes:[1024,4*MiB,8*MiB+1]});f.settle();
  assert.deepEqual(f.transfers,[0]);assert.equal(f.scripts.size+f.workers.size,0);
  assert.match(f.finished[0]?.[0]||'',/Pufferlimit/);
  assert.equal(f.medias[0].buffer.bytes,4*MiB+1024);
});
test('ten minutes with repeated native eviction never replace the source or lose a fragment',()=>{
  const f=fixture({worker:true,size:2.5*MiB});f.settle();
  for(let t=4;t<=600;t+=4){
    if(t%120===0)f.evictTo(t-12);
    f.advance(t+0.02);
    assert.equal(f.medias[0].readyState,'open','film time '+t);
  }
  assert.equal(f.medias.length,1);assert.deepEqual(f.writes,[]);
  assert.deepEqual(f.transfers,Array.from({length:153},(_,i)=>i));
  assert.deepEqual(f.medias[0].buffer.removals,[]);
  f.player.stop();
  assert.equal(f.workers.size+f.scripts.size+f.active.size+f.timers.size,0);
});
for(const worker of ['refused','copy','wrong','error','timeout'])test('worker '+worker+' fails explicitly without a quality change',()=>{
  const f=fixture({worker});f.settle();
  if(worker==='timeout'){
    const timer=[...f.timers.values()].find(t=>t.ms===1500);
    assert.ok(timer);timer.fn();f.settle();
  }
  assert.equal(f.player.height,2160);
  assert.match(f.finished[0]?.[0]||'',/Worker-Transfer/);
  assert.equal(f.finished[0][2],null);
  assert.equal(f.medias.length,1);
  assert.ok(f.transfers.length<=1);
  assert.equal(f.workers.size+f.scripts.size+f.active.size+f.timers.size,0);
});
test('stop with a pending worker acknowledgement ignores the late reply',()=>{
  const f=fixture({worker:true});f.settle(false);
  f.respond();f.settle(false);f.respond();f.settle(false);
  assert.equal(f.jobs.length,1);assert.equal(f.pending(),undefined);
  const count=f.requests.length;f.player.stop();f.jobs.shift()();
  assert.equal(f.finished.length,1);assert.equal(f.requests.length,count+1);
  assert.equal(f.workers.size+f.scripts.size+f.active.size+f.timers.size,0);
});
test('crossing 32 MiB keeps the Worker and original source',()=>{
  const f=fixture();f.settle();f.advance(20.1);
  assert.equal(f.medias[0].readyState,'open');
  assert.equal(f.transfers.length,8);
  f.player.stop();
});
test('an unrelated updateend cannot complete a download, an active append or a Worker transfer',()=>{
  const f=fixture({worker:true,size:1024});
  f.settle(false);f.respond();f.settle(false);
  const buffer=f.medias[0].buffer;
  const downloads=()=>f.requests.filter(r=>r.method==='GET'&&!r.done).map(r=>r.path.split('/').pop());
  assert.deepEqual(downloads(),['0.mp4']);
  // Gecko 34 can queue a separate updateend when media.duration shrinks.
  buffer.updateend();
  assert.deepEqual(downloads(),['0.mp4']);
  assert.equal(f.player.ready(),false);
  f.respond();buffer.updateend();
  assert.equal(f.transfers.length,0);
  f.settle(false);
  assert.deepEqual(f.transfers,[0]);
  buffer.updateend();
  assert.deepEqual(downloads(),[]);
  assert.equal(f.player.ready(),false);
  f.jobs.shift()();
  assert.deepEqual(downloads(),['1.mp4']);
  assert.equal(f.player.ready(),true);
  f.player.stop();
});
test('a seek beyond the buffered range supersedes a pending transfer with a fresh budget',()=>{
  const f=fixture({worker:true});f.settle();
  for(let t=4;t<=88;t+=4)f.advance(t);
  f.video.currentTime=89;f.video.ontimeupdate();f.respond();f.settle(false);
  assert.equal(f.jobs.length,1);
  f.video.pause();assert.equal(f.player.seek(161),true);
  f.settle();
  assert.equal(f.player.position(),161);assert.equal(f.video.paused,true);
  assert.equal(f.medias.length,2);
  assert.equal(f.medias[0].buffer.removals.length,0);
  assert.deepEqual(f.parts.slice(-2),[[40,0],[41,4]]);
  assert.equal(f.video.currentTime,0,'paused decoder waits at the keyframe');
  f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,1610000000);
});
test('worker failure during seek reports the target and releases the session',()=>{
  const f=fixture({worker:true});f.settle();f.advance(8);f.advance(16);f.advance(24);
  f.video.currentTime=25;f.video.ontimeupdate();f.respond();f.settle(false);
  assert.equal(f.player.seek(161),true);
  const [worker]=f.workers;worker.onerror();f.settle();
  assert.match(f.finished[0]?.[0]||'',/Worker-Transfer/);
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,1610000000);
  assert.equal(f.medias.length,1);assert.equal(f.workers.size+f.scripts.size,0);
});
test('no credit for a partially evicted fragment; new source keeps the full Worker window',()=>{
  const f=fixture({worker:true});f.settle();
  for(let t=4;t<=92;t+=4)f.advance(t);
  f.evictTo(3.99);f.advance(92.1);
  assert.equal(f.medias[0].readyState,'ended');
  assert.equal(f.medias[0].buffer.bytes,1024+100*MiB);
  f.ended();f.settle();assert.equal(f.medias.length,2);
  assert.deepEqual(f.writes,[]);assert.equal(f.player.position(),100);
  assert.equal(f.transfers.length,27);
  f.advance(20.1);assert.equal(f.medias[1].readyState,'open');
  assert.equal(f.transfers.length,33);
  f.player.stop();
});
for(const fault of ['network','buffer','decoder'])test('continuous playback releases resources on '+fault+' failure',()=>{
  const f=fixture({worker:true,height:'auto'});f.settle();f.video.currentTime=1;f.video.ontimeupdate();
  if(fault==='network'){
    for(let i=0;i<3;i++){
      const req=f.pending();req.done=true;req.cb({code:'network',message:'offline'});
      if(i<2){
        const retry=[...f.timers].findLast(([,t])=>t.ms===1000*(i+1));
        f.timers.delete(retry[0]);retry[1].fn();
      }
    }
    assert.equal(f.finished[0][2],null);
  }else{
    f.respond();f.settle(false);assert.equal(f.jobs.length,1);
    if(fault==='buffer')f.medias[0].buffer.error();
    else {f.video.error={code:3};f.video.onerror();}
    f.jobs.shift()();
    assert.equal(f.finished[0][2].height,1080);
  }
  assert.equal(f.finished.length,1);
  assert.equal(f.requests.filter(r=>r.path.endsWith('/Stopped')&&r.body.Failed).length,1);
  assert.equal(f.requests.filter(r=>r.method==='DELETE').length,1);
  assert.equal(f.workers.size+f.scripts.size+f.active.size+f.timers.size,0);
});
test('continuous playback does not silently skip a lost unplayed range',()=>{
  const f=fixture({worker:true});f.settle();f.advance(4.5);
  f.evictTo(4.6);
  for(let i=0;i<3;i++)f.poll();
  assert.deepEqual(f.writes,[]);
  assert.match(f.finished[0][0],/Videopuffer/);
  assert.equal(f.workers.size+f.scripts.size+f.active.size+f.timers.size,0);
});
test('1:36:20 replay: a full window cannot trigger another switch at 1:36:56',()=>{
  // Synthetic sizes reproduce the observed range, not the unknown fallback cause.
  const sizes=Array(1501).fill(1024);
  sizes.fill(3440000,1415,1446);sizes.fill(3500000,1446);
  const f=fixture({worker:true,count:1500,sizes});f.settle();
  for(let t=4;t<=5772;t+=4){
    if(t===5660)f.evictTo(5656);
    f.advance(t+0.01);
  }
  assert.equal(f.medias[0].readyState,'ended');
  assert.equal(f.video.duration,5780);
  f.poll(5779.9);f.poll();f.poll();f.settle();
  for(let t=4;t<=80;t+=4){
    if(t===60)f.evictTo(44);
    f.advance(t+0.01);
  }
  assert.equal(f.medias.length,2);
  assert.equal(f.medias[1].readyState,'open');
  assert.equal(f.transfers.at(-1),1467);
  assert.equal(f.player.position(),5860.01);
  assert.equal(f.finished.length,0);
  f.player.stop();
});
test('measured cleanup trigger never deletes unplayed Panasonic data',()=>{
  const f=fixture({size:128*1024});f.settle();f.advance(8.880022);f.advance(12.840022);
  assert.equal(f.medias[0].buffer.removals.length,0,'no partial SourceBuffer.remove');
  assert.equal(f.video.buffered.start(0),0);f.advance(21.040022);assert.equal(f.finished.length,0);f.player.stop();
});
// Constrain only historical handoff replays to the recorded boundary.
function replay(options){
  return fixture(options,source.replace('var windowLimit = 104 * MiB;', 'var windowLimit = 32 * MiB;'));
}
test('film replay: segment 18 crosses the 32 MiB ceiling at the first pump past 64 s',()=>{
  // Same input and Jellyfin encoder settings, re-encoded, not a capture of the original bytes.
  // Init, segments 0–17. See docs/journal/2026-12-21-nonzero-mse-start.md.
  const prefix=[1363,482932,2362117,2226849,2174855,1543251,1334643,1327971,1249717,1188167,
    1814695,2556423,2510307,2332465,3240940,2025843,1558578,1687708,1660553];
  const remaining=limit-prefix.reduce((sum,n)=>sum+n,0);
  assert.equal(remaining,275055);
  for(const size18 of [1635947,remaining,remaining+1]){
    const f=replay({sizes:[...prefix,size18,79960,1562251]});
    f.settle();
    for(let t=4;t<64;t+=4)f.advance(t+0.2);
    f.advance(63.1);f.advance(64);
    assert.equal(f.medias.length,1);
    assert.equal(f.medias[0].buffer.bytes,33279377);
    assert.equal(f.video.buffered.end(0),72);
    const before=f.requests.length;
    f.advance(64.2);
    const parts=f.requests.slice(before).filter(r=>r.path.endsWith('.mp4')).map(r=>r.path.split('/').pop());
    assert.equal(parts[0],'18.mp4');
    assert.equal(f.medias[0].buffer.bytes,size18===remaining?limit:33279377);
    assert.equal(f.finished.length,0);
    assert.equal(f.video.currentTime,64.2);
    assert.equal(f.medias.length,1,'never detach early');
    if(size18===remaining){
      assert.equal(f.video.buffered.end(0),76);
      assert.equal(f.medias[0].readyState,'open');
    }else{
      assert.equal(f.video.buffered.end(0),72);
      assert.equal(f.medias[0].readyState,'ended');
      const edge=size18===remaining+1?71.920022:71.840022;
      f.advance(edge);f.poll();f.poll();assert.equal(f.medias.length,1);
      f.poll();f.settle();assert.equal(f.medias.length,2);
      assert.deepEqual(f.writes,[],'no native seek on replacement');
      assert.deepEqual(f.parts.slice(-2),[[18,0],[19,4]]);
      assert.equal(f.player.position(),72);
      assert.equal(f.player.duration(),1200);
      assert.equal(f.finished.length,0);
    }
    f.player.stop();
  }
});
for(const height of [2160,1080])test(`long ${height}p playback rotates bounded sources without another server session`,()=>{
  const f=fixture({height});f.settle();
  for(let t=4,base=0;t<300;t+=4){
    if(f.medias.at(-1).readyState==='ended' && t-base>=f.video.duration){
      base+=f.video.duration;f.ended();f.settle();
    }
    f.advance(t-base+0.2);assert.equal(f.player.position(),t+0.2);
  }
  assert.deepEqual(f.parts.map(([part])=>part),f.parts.map((_,i)=>i),'every fragment appended once');
  assert.deepEqual(f.writes,[]);
  assert.equal(f.player.duration(),1200);
  assert.match(f.status.textContent,/0:04:56 \/ 0:20:00/);
  assert.ok(f.medias.length>=3,'recycle rather than accumulate unbounded media');
  assert.ok(f.medias.every(m=>m.buffer.bytes<=104*MiB),'104 MiB window without eviction');
  assert.equal(f.transfers.length,f.parts.length,'every replacement uses the Worker');
  assert.equal(f.finished.length,0);assert.equal(f.requests.filter(r=>r.path.includes('PlaybackInfo')).length,1);
  assert.equal(f.requests.filter(r=>r.path.endsWith('main.m3u8')).length,1);
  assert.equal(f.requests.filter(r=>r.method==='DELETE').length,0);
  const mediaRequests=f.requests.filter(r=>r.path.endsWith('.mp4'));
  assert.ok(mediaRequests.every(r=>r.params.mediaSourceId==='src'&&r.params.playSessionId==='session'&&r.params.audioStreamIndex===2&&r.params.subtitleStreamIndex===3));
  assert.equal(f.video.playbackRate,1.25);assert.equal(f.video.muted,true);assert.equal(f.player.height,height);
  assert.ok(f.requests.filter(r=>r.path.startsWith('/Sessions/Playing')).every(r=>!r.body.IsPaused),'a rolling reset is not an owner pause');
  f.player.stop();assert.equal(f.revoked.length,f.medias.length);assert.equal(f.active.size,0);assert.equal(f.timers.size,0);assert.equal(f.finished.length,1);
});
function drain(f){
  f.settle();
  for(let t=4;t<28 && f.medias[0].readyState==='open';t+=4)f.advance(t+0.2);
  assert.equal(f.medias[0].readyState,'ended');assert.equal(f.medias.length,1);
}
function rotate(f,paused=false){
  drain(f);
  if(paused){f.video.pause();f.player.seek(34);}
  else f.ended();
  f.notifyClose();
}
test('a drained source resumes with the already downloaded init and fragment even when the network stalls',()=>{
  const f=replay();rotate(f);
  f.settle(false);
  assert.equal(f.player.ready(),true,'no new network response needed to resume');
  assert.equal(f.player.position(),28);
  assert.deepEqual(f.parts.at(-1),[7,0]);
  assert.deepEqual(f.writes,[]);
  f.player.stop();
});
test('the model switches within 750 ms at the Panasonic stop position without ended',()=>{
  let now=0;
  const f=replay({size:1800000});
  f.root.performance={now:()=>now};
  f.settle();
  for(let t=4;t<=68;t+=4)f.advance(t);
  f.advance(71.880022);
  while(f.medias.length===1){
    const delay=Math.min(...[...f.timers.values()].map(t=>t.ms));
    now+=delay;
    assert.ok(now<=750,'still waiting for the old clock after 750 ms');
    f.poll();f.notifyClose();
  }
  assert.ok(now>=500,'allow the decoder two stationary intervals');
  f.settle();
  assert.equal(f.player.position(),72);
  assert.deepEqual(f.writes,[]);
  f.player.stop();
});
test('72 s handoff separates the missing-ended wait from replacement startup',()=>{
  for(const ended of [true,false]){
    let now=0;
    const f=replay({size:1800000});
    f.root.performance={now:()=>now};
    f.settle();
    for(let t=4;t<=68;t+=4)f.advance(t);
    now=72000;f.advance(71.880022);
    if(ended)f.ended();
    else {
      now=72125;f.poll(); // first sample halfway through a drain poll interval
      now+=250;f.poll();
      now+=250;f.poll();
    }
    const switched=ended?72000:72625;
    now=switched+300;f.settle();f.advance(0);
    now=switched+400;f.advance(0.1);
    now=switched+600;f.advance(0.3);
    assert.deepEqual({...f.video.jellyfinTransition},{
      boundary:72,ended,lastMs:72000,switchMs:switched,firstMs:switched+400
    });
    f.player.stop();
  }
});
test('handoff timing follows successive film boundaries even between timeupdate events',()=>{
  let now=0;
  // Synthetic response sizes put the 32 MiB crossings at the three observed boundaries.
  const f=replay({sizes:[1024,...Array(18).fill(1800000),...Array(30).fill(3000000)]});
  f.root.performance={now:()=>now};
  f.settle();
  for(const [boundary,local] of [[72,72],[116,44],[160,44]]){
    for(let t=4;t<local;t+=4)f.advance(t);
    now=boundary*1000;
    f.poll(local-0.16);
    now+=250;f.poll();
    now+=250;f.poll();f.settle(false);
    assert.equal(f.player.ready(),true);
    now+=1000;f.poll(0.2);
    assert.deepEqual({...f.video.jellyfinTransition},{
      boundary,ended:false,lastMs:now-1500,switchMs:now-1000,firstMs:now
    });
  }
  f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,1602000000);
});
test('Panasonic replay: release each drained source before creating its successor',()=>{
  // Synthetic sizes; 248 s was the last observed buffered end, not a confirmed switch.
  const sizes=[1024,...Array(18).fill(1800000),...Array(22).fill(3000000),
    ...Array(13).fill(2500000),...Array(12).fill(3600000)];
  const f=replay({sizes});f.settle();
  for(const [boundary,last] of [[72,71.960022],[116,44.000022],[160,43.960022],[212,51.840022],[248,35.880022]]){
    for(let t=4;t<last;t+=4)f.advance(t);
    const count=f.medias.length;
    f.poll(last);f.poll();f.poll();
    assert.equal(f.player.position(),boundary);
    assert.equal(f.active.size,0,'no replacement URL before sourceclose at '+boundary);
    assert.equal(f.medias.length,count);
    f.notifyClose();f.settle(false);
    assert.equal(f.medias.length,count+1);
    assert.equal(f.player.ready(),true);
  }
  f.advance(0.2);assert.equal(f.player.position(),248.2);
  assert.deepEqual(f.writes,[]);f.player.stop();
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,2482000000);
});
test('a nonzero replacement clock at metadata is not evidence of progress',()=>{
  let now=1000;
  const f=replay();
  f.root.performance={now:()=>now};
  f.delayMetadata();rotate(f);f.settle();
  now=1200;
  f.metadata(0.02);f.settle();f.advance(0.02);
  now=1800;f.advance(0.22);
  assert.equal(f.video.jellyfinTransition.firstMs,1800);
  f.player.stop();
});
test('pause or seek before new clock progress invalidates handoff timing',()=>{
  for(const key of ['Enter','ArrowLeft']){
    const f=replay();
    f.root.performance={now:()=>1000};
    rotate(f);f.settle();
    assert.equal(f.video.jellyfinTransition.firstMs,null);
    f.player.key(0,key);f.settle();
    f.advance(0.1);
    assert.equal(f.video.jellyfinTransition,null);
    f.player.stop();
  }
});
test('a paused clock at the boundary cannot count the viewer’s pause as handoff delay',()=>{
  let now=1000;
  const f=replay();
  f.root.performance={now:()=>now};
  drain(f);f.advance(27.9);f.video.pause();f.advance(27.9);
  now=61000;f.video.play();f.ended();f.settle();f.advance(0.1);
  assert.equal(f.video.jellyfinTransition,null);
  f.player.stop();
});
test('rewinding at the edge abandons the old handoff and restarts the local clock',()=>{
  const f=replay();
  f.root.performance={now:()=>1000};
  drain(f);f.advance(27.9);
  f.player.seek(26);f.settle();f.advance(2.1);
  assert.equal(f.player.position(),26.1);
  assert.equal(f.video.jellyfinTransition,null);
  f.player.stop();
});
test('a brief pause between polls restarts the stationary window at the edge',()=>{
  const f=replay();drain(f);f.advance(27.88);
  f.poll();f.poll();f.video.pause();f.video.play();f.poll();
  assert.equal(f.medias.length,1,'resume must not discard the tail');
  f.advance(27.99);f.poll();f.poll();assert.equal(f.medias.length,1);
  f.poll();f.settle();assert.equal(f.player.position(),28);
  f.player.stop();
});
test('no automatic switch on pause, seek, moving clock, or an earlier stall',()=>{
  const f=replay();drain(f);
  for(const time of [26,27.7]){f.advance(time);f.poll();f.poll();f.poll();}
  f.video.pause();f.advance(27.84);f.poll();f.poll();f.poll();
  f.video.play();f.video.seeking=true;f.poll();f.poll();f.poll();f.video.seeking=false;
  for(const time of [27.85,27.9,27.95]){f.advance(time);f.poll();}
  assert.equal(f.medias.length,1);f.player.stop();
});
test('absolute progress, relative keys and backwards seek across a source boundary',()=>{
  const f=replay();rotate(f);f.settle();f.advance(4.2);f.video.pause();
  assert.equal(f.requests.at(-1).body.PositionTicks,322000000);
  f.player.seek(30);f.settle();f.advance(2);
  assert.equal(f.player.position(),30);
  f.player.key(37,'ArrowLeft');f.settle();
  assert.equal(f.player.position(),16);assert.equal(f.video.paused,true);
  f.player.stop();assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,160000000);
});
test('resume with fractional durations, including a final fragment shorter than the seek clamp',()=>{
  const f=replay({start:4.5,count:9,lengths:[3.75,4.125,4,4,4,4,4,4,0.08]});
  f.settle();for(const t of [9,13,17,21,25])f.advance(t);
  assert.equal(f.medias[0].readyState,'ended');f.ended();f.settle();
  assert.deepEqual(f.parts.at(-1),[8,0]);assert.deepEqual(f.writes,[]);
  assert.equal(f.player.position(),31.875);f.ended();assert.equal(f.finished[0][1],true);
});
test('a late ended notification cannot finish the replacement',()=>{
  const f=replay();rotate(f);f.settle();f.video.onended();
  assert.equal(f.finished.length,0);f.player.stop();
});
test('require a stationary clock near both the playlist boundary and the actual end',()=>{
  const f=replay();drain(f);f.advance(27.8);
  f.video.duration=28.2;f.poll();f.poll();f.poll();assert.equal(f.medias.length,1);
  f.video.duration=28;f.video.error={code:3};f.poll();assert.equal(f.medias.length,1);
  f.video.error=null;f.medias[0].readyState='open';f.poll();assert.equal(f.medias.length,1);
  f.player.stop();assert.equal(f.requests.filter(r=>r.path.endsWith('/Stopped')).length,1);
});
test('stationary final EOF after an internal switch completes the title exactly once',()=>{
  const f=replay({count:9});rotate(f);f.settle();f.advance(7.88);
  assert.equal(f.medias.length,2);
  assert.equal(f.medias[1].readyState,'ended');
  f.poll();f.poll();assert.equal(f.finished.length,0);
  f.poll();
  assert.equal(f.finished.length,1);assert.equal(f.finished[0][1],true);
  f.ended();
  assert.equal(f.finished.length,1);assert.equal(f.timers.size,0);
  const stop=f.requests.find(r=>r.path.endsWith('/Stopped')).body;
  assert.equal(stop.Failed,false);assert.equal(stop.PositionTicks,358800000);
});
test('only final EOF completes the title',()=>{
  const f=replay({count:9});rotate(f);f.settle();f.advance(6);
  assert.equal(f.finished.length,0);f.ended();
  assert.equal(f.finished.length,1);assert.equal(f.finished[0][1],true);
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,360000000);
});
for(const fault of ['size','track','underflow','sidx'])test('reject invalid replacement MP4: '+fault,()=>{
  const f=replay({corrupt(b,part){
    if(fault==='size'&&part===-1)b.writeUInt32BE(0,0);
    if(part!==7)return;
    if(fault==='track')b.writeUInt32BE(99,28);
    if(fault==='underflow')b.writeUInt32BE(0,92);
    if(fault==='sidx')b.write('sidx',100);
  }});
  rotate(f);f.settle();assert.match(f.finished[0]?.[0]||'',/Zeitachse/);
  assert.equal(f.active.size,0);assert.equal(f.parts.length,7);
});
test('a late invalid audio timestamp leaves the earlier video timestamp untouched',()=>{
  let original;
  const f=replay({corrupt(b,part){
    if(part===7){original=b;b.writeUInt32BE(0,92);}
  }});
  rotate(f);f.settle();assert.match(f.finished[0][0],/Zeitachse/);
  assert.equal(original.readUInt32BE(48),28*12800);
});
test('a seek supersedes a pending download on a replacement source',()=>{
  const f=replay();rotate(f);f.settle();
  f.video.currentTime=1;f.video.ontimeupdate();assert.ok(f.pending());
  f.player.seek(61);f.settle();assert.equal(f.player.position(),61);
  assert.equal(f.video.currentTime,0);assert.equal(f.parts.some(([part])=>part===9),false);
  assert.equal(f.medias.length,3);f.player.stop();
});
test('paused reset preserves pause, position and ignores stale decoder events',()=>{
  const f=replay();rotate(f,true);f.settle();const time=f.video.currentTime;
  assert.equal(f.video.paused,true);assert.equal(time,0);assert.equal(f.player.position(),34);const count=f.requests.length;
  f.medias[0].sourceopen();f.medias[0].buffer.updateend();f.medias[0].buffer.error();
  for(const reject of f.rejects)reject();
  assert.equal(f.finished.length,0);assert.equal(f.requests.length,count);
  assert.equal(f.video.currentTime,time);f.player.stop();
});
test('late play promise rejection from a detached source is ignored',()=>{
  const f=replay();f.settle();const oldReject=f.rejects[0];rotate(f);
  assert.equal(f.medias.length,2);oldReject();assert.equal(f.finished.length,0);f.settle();f.player.stop();
});
test('stop during source retirement releases the pending close listener and never reattaches',()=>{
  const f=replay();drain(f);f.ended();
  assert.equal(f.player.ready(),false);
  assert.equal(f.active.size,0);
  f.player.stop();
  assert.equal(f.medias[0].sourceclose,undefined);
  f.notifyClose();
  assert.equal(f.medias.length,1);assert.equal(f.timers.size,0);
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.PositionTicks,280000000);
  assert.equal(f.requests.filter(r=>r.method==='DELETE').length,1);
});
test('missing sourceclose fails once within the existing watchdog budget',()=>{
  const f=replay();drain(f);f.ended();
  const watchdog=[...f.timers.values()].find(t=>t.ms===45000);
  assert.ok(watchdog);watchdog.fn();f.notifyClose();
  assert.match(f.finished[0]?.[0]||'',/Quelle nicht geschlossen/);
  assert.equal(f.finished.length,1);assert.equal(f.medias.length,1);
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
  assert.equal(f.requests.find(r=>r.path.endsWith('/Stopped')).body.Failed,true);
});
test('stop while reset is attaching reports saved position and cleans once',()=>{
  const f=replay();rotate(f);const saved=28;
  assert.equal(f.medias.length,2);assert.equal(f.player.ready(),false);f.player.stop();f.player.stop();
  const stopped=f.requests.filter(r=>r.path==='/Sessions/Playing/Stopped');assert.equal(stopped.length,1);assert.equal(stopped[0].body.PositionTicks,Math.round(saved*10000000));
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);f.medias[1].sourceopen();assert.equal(f.finished.length,1);
});
test('oversize fragment aborts before append instead of restarting repeatedly',()=>{
  const f=fixture();const media=f.medias.at(-1);media.readyState='open';media.sourceopen();f.respond(1024);media.buffer.updating=false;media.buffer.updateend();
  f.respond(limit+1);assert.match(f.finished[0]?.[0]||'',/Pufferlimit/);assert.ok(media.buffer.bytes<=limit);assert.equal(f.medias.length,1);assert.equal(f.active.size,0);
});
test('oversize transfer is aborted during download',()=>{
  const f=fixture();const media=f.medias.at(-1);media.readyState='open';media.sourceopen();const r=f.pending();assert.equal(typeof r.onprogress,'function');r.onprogress({loaded:8*MiB+1});
  assert.equal(r.aborted,true);assert.match(f.finished[0]?.[0]||'',/Pufferlimit/);assert.equal(f.timers.size,0);
});
test('failed MediaSource recreation still stops the original encoding session',()=>{
  const f=replay();f.settle();f.root.MediaSource=class {constructor(){throw Error('allocation failed');}};
  rotate(f);f.settle();
  assert.match(f.finished[0]?.[0]||'',/MediaSource/);assert.equal(f.requests.filter(r=>r.method==='DELETE').length,1);
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
for(const paused of [false,true])test(`Auto fallback during reset retains owner pause=${paused}`,()=>{
  const f=replay({height:'auto'});f.settle();if(paused)f.video.pause();
  const Original=f.root.MediaSource;f.root.MediaSource=class extends Original {addSourceBuffer(){throw Error('buffer allocation failed');}};
  rotate(f,paused);f.settle();
  assert.equal(f.finished[0]?.[2]?.height,1080);assert.equal(f.finished[0][2].paused,paused);
  assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
for(const paused of [false,true])test(`unopened reset source has a watchdog with owner pause=${paused}`,()=>{
  const f=replay();rotate(f,paused);
  assert.equal(f.medias.length,2);assert.equal(f.player.ready(),false);
  const watchdog=[...f.timers.values()].find(t=>t.ms===45000);assert.ok(watchdog,'watchdog must cover attachment, including the temporary detach pause');
  watchdog.fn();assert.match(f.finished[0]?.[0]||'',/Kein Wiedergabefortschritt/);assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
test('two 8 MiB parts fill a Worker batch without aborting playback',()=>{
  const f=fixture({size:8*MiB});f.settle();
  assert.deepEqual(f.transfers,[0,1]);
  assert.equal(f.workers.size,0);
  assert.equal(f.finished.length,0);
  f.player.stop();
});
function waitForResetMetadata(f,paused=false){
  f.delayMetadata();rotate(f,paused);f.settle();
  assert.equal(f.medias.length,2);return paused?34:28;
}
for(const paused of [false,true])test(`late metadata after cached-fragment updateend preserves pause=${paused}`,()=>{
  const f=replay();f.settle();const saved=waitForResetMetadata(f,paused);
  assert.equal(f.finished.length,0,'do not set currentTime while HAVE_NOTHING');assert.equal(f.video.readyState,0);assert.equal(f.player.ready(),false);
  assert.equal(f.pending(),undefined,'wait rather than appending the entire remaining movie');
  f.metadata();f.settle();assert.equal(f.player.ready(),true);assert.equal(f.player.position(),saved);assert.equal(f.video.paused,paused);
  if(paused)f.player.key(179);
  f.advance(paused?3:1);f.metadata();assert.equal(f.player.position(),saved+1,'duplicate metadata event must not seek again');f.player.stop();
});
test('stop while metadata is pending preserves position and ignores later metadata',()=>{
  const f=replay();const saved=waitForResetMetadata(f);assert.equal(f.finished.length,0);
  f.player.stop();f.metadata();const stopped=f.requests.filter(r=>r.path==='/Sessions/Playing/Stopped');
  assert.equal(stopped.length,1);assert.equal(stopped[0].body.PositionTicks,Math.round(saved*10000000));assert.equal(f.finished.length,1);assert.equal(f.active.size,0);assert.equal(f.timers.size,0);
});
test('missing metadata is still covered by the attachment watchdog',()=>{
  const f=replay();waitForResetMetadata(f);assert.equal(f.finished.length,0);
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
