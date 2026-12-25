import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {init,fragment} from './fmp4.mjs';
const fs=new Map(), listeners={}, elements={};
function el(id){if(elements[id])return elements[id];const item={_id:id,children:[],style:{},value:'',checked:false,textContent:'',innerHTML:'',focused:false,addEventListener(type,fn){this[type]=fn;},appendChild(n){n.parentNode=this;this.children.push(n);},setAttribute(k,v){this[k]=v;},focus(){this.focused=true;document.activeElement=this;if(this.onfocus)this.onfocus();},blur(){document.activeElement=null;if(this.onblur)this.onblur();},click(){this.onclick&&this.onclick({target:this});},querySelector(){return null;},getBoundingClientRect(){return this.rect||{left:0,top:0,right:0,bottom:0,width:0,height:0};},querySelectorAll(){const result=[];function walk(n){for(const c of n.children){if(c.tagName==='BUTTON'||c.className==='field')result.push(c);walk(c);}}walk(this);return result;}};Object.defineProperty(item,'innerHTML',{get(){return '';},set(){this.children=[];}});Object.defineProperty(item,'id',{get(){return this._id;},set(value){this._id=value;elements[value]=this;}});elements[id]=item;return item;}
const document={activeElement:null,getElementById:el,createElement:tag=>{const item=el(tag+Math.random());item.tagName=tag.toUpperCase();return item;},addEventListener:(k,fn)=>listeners[k]=fn};
function XHR(){this.headers={};}
XHR.prototype.open=function(method,url){this.method=method;this.url=url;};XHR.prototype.setRequestHeader=function(k,v){this.headers[k]=v;};XHR.prototype.send=function(data){this.data=data;};
const window={XMLHttpRequest:XHR,localStorage:{getItem:k=>fs.has(k)?fs.get(k):null,setItem:(k,v)=>fs.set(k,v),removeItem:k=>fs.delete(k)},addEventListener(k,fn){listeners[k]=fn;},innerHeight:1080,setTimeout,clearTimeout,location:{reload(){}},devicePixelRatio:1};
window.Worker=class {
  postMessage(data,transfer){this.onmessage({data:structuredClone(data,{transfer}).byteLength});}
  terminate(){}
};
window.Blob=Blob;
const context={window,document,navigator:{userAgent:'test'},console,JSON,Error,encodeURIComponent,isFinite,Date,setTimeout,clearTimeout,URL:{createObjectURL(){return 'blob:test';},revokeObjectURL(){}},MediaSource:undefined};
const app=process.env.JELLYFIN_TEST_APP || new URL('../app/',import.meta.url);
const source=file=>readFileSync(typeof app==='string'?app+'/'+file:new URL(file,app),'utf8');
vm.runInNewContext(['api.js','player.js','controls.js','client.js'].map(source).join('\n'),context);
const {Jellyfin}=window;assert.equal(elements.server.value,'');
assert.equal(elements.root.children.length,4);assert.equal(elements.username.type,'text');assert.equal(elements.password.type,'password');
assert.equal(document.activeElement.className,'field','initial selection must not focus the native server input');
const controls=elements.root.querySelectorAll('button,.field');
const server=elements.server.parentNode,username=elements.username.parentNode,password=elements.password.parentNode;
assert.equal(document.activeElement,server);
assert.ok(elements.quick,'Quick Connect is available without entering credentials');
// A vertical form with a top-right server button must not jump by DOM index.
controls.forEach((item,index)=>{item.rect={left:100,top:index*80,right:600,bottom:index*80+50,width:500,height:50};});
controls[0].rect={left:1000,top:0,right:1100,bottom:50,width:100,height:50};
function key(code,name,repeat=false){const event={keyCode:code,key:name,repeat,prevented:false,preventDefault(){this.prevented=true;}};listeners.keydown(event);return event;}
key(40,'Down');assert.equal(document.activeElement,controls[controls.indexOf(server)+1],'Down reaches the next visible control');
assert.equal(elements.server.focused,false,'skipping the URL never opens the keyboard');
key(40,'ArrowDown');assert.equal(document.activeElement,elements.quick,'Down reaches Quick Connect');
key(40,'ArrowDown');assert.equal(document.activeElement,username,'Down selects username');
key(40,'ArrowDown');assert.equal(document.activeElement,password,'Down selects password');
assert.equal(elements.password.focused,false);
key(38,'Up');assert.equal(document.activeElement,username,'Up returns one field');
assert.equal(key(13,'Enter').prevented,true);assert.equal(document.activeElement,elements.username,'only OK starts editing');
elements.username.value='person';assert.equal(key(37,'Left').prevented,false,'Left edits text instead of changing focus');
assert.equal(key(8,'Backspace').prevented,false,'Backspace remains a text editing key');
assert.equal(key(40,'ArrowDown').prevented,false,'native keyboard owns arrows during editing');
assert.equal(key(13,'Enter').prevented,true,'Done must not submit login');assert.equal(document.activeElement,username);
key(13,'Enter');elements.username.blur();await new Promise(resolve=>setTimeout(resolve,5));
assert.equal(document.activeElement,username,'keyboard blur restores the same field');
key(40,'ArrowDown');assert.equal(document.activeElement,password);
key(13,'Enter');key(461,'Back');assert.equal(document.activeElement,password,'Back ends editing without leaving');
key(13,'Enter');window.innerHeight=585;listeners.resize();window.innerHeight=1080;listeners.resize();
assert.equal(document.activeElement,password,'restored TV viewport ends editing without a blur event');
key(13,'Enter');elements.password.blur();key(40,'Down');await new Promise(resolve=>setTimeout(resolve,5));
assert.equal(document.activeElement.type,'submit','an immediate arrow continues from the edited field');
const probe=controls[controls.indexOf(server)+1];probe.focus();key(13,'Enter');
assert.match(elements.message.textContent,/Serveradresse/,'OK activates the focused button');
server.focus();probe.disabled=true;key(40,'Down');assert.equal(document.activeElement,elements.quick,'disabled controls are skipped');probe.disabled=false;
const probeWidth=probe.rect.width;probe.rect.width=0;server.focus();key(40,'Down');assert.equal(document.activeElement,elements.quick,'hidden controls are skipped');probe.rect.width=probeWidth;
server.focus();key(13,'Enter');key(39,'Right');assert.equal(document.activeElement,elements.server,'Right edits text');
key(27,'Escape');assert.equal(document.activeElement,server);
let result;const api=new Jellyfin('https://jellyfin.example.test','device');api.publicInfo((e,d)=>result={e,d});
const reqs=[];function request(method,url,body){const r={headers:{},open(m,u){this.method=m;this.url=u;},setRequestHeader(k,v){this.headers[k]=v;},send(d){this.data=d;},abort(){this.onabort();}};reqs.push(r);return r;}
window.XMLHttpRequest=request;const api2=new Jellyfin('https://jellyfin.example.test','device');api2.login('person','pass',(e,d)=>result={e,d});assert.equal(reqs[0].method,'POST');assert.deepEqual(JSON.parse(reqs[0].data),{Username:'person',Pw:'pass'});
reqs[0].status=200;reqs[0].responseText='{"User":{"Id":"u1","Name":"person"},"AccessToken":"secret"}';reqs[0].onload();assert.equal(api2.token,'secret');
api2.get('/UserViews',{userId:'u1'},(e,d)=>result={e,d});assert.match(reqs[1].url,/userId=u1/);assert.match(reqs[1].headers.Authorization,/Token="secret"/);
reqs[1].status=200;reqs[1].responseText='{"Items":[{"Id":"lib1","Name":"Movies"}]}';reqs[1].onload();assert.equal(result.d.Items[0].Name,'Movies');
assert.throws(()=>api2.get('/../Users/Me',{},()=>{}));assert.throws(()=>api2.get('https://elsewhere.test/',{},()=>{}));
assert.equal(elements.server.value,'');
elements.server.value='https://tv-jellyfin.example.test';elements.username.value='person';elements.password.value='not-saved';
elements.root.children[2].children.filter(item=>item.tagName==='FORM')[0].onsubmit({preventDefault(){}});
const loginRequest=reqs[2];assert.equal(loginRequest.method,'POST');
loginRequest.status=200;loginRequest.responseText='{"User":{"Id":"u1","Name":"person"},"AccessToken":"tv-secret"}';loginRequest.onload();
assert.equal(elements.password.value,'');assert.equal(fs.has('jellyfin.config'),true);
assert.deepEqual(JSON.parse(fs.get('jellyfin.config')),{server:'https://tv-jellyfin.example.test',token:'tv-secret'});
assert.ok(!JSON.stringify([...fs.values()]).includes('not-saved'),'password must not be persisted');
assert.ok(reqs.some(item=>item.url==='https://tv-jellyfin.example.test/UserViews?userId=u1'));
function find(node,predicate){if(predicate(node))return node;for(const child of node.children||[]){const match=find(child,predicate);if(match)return match;}return null;}
let released=[];
window.URL={createObjectURL(){return 'blob:poster';},revokeObjectURL(url){released.push(url);}};
const views=reqs.find(item=>item.url==='https://tv-jellyfin.example.test/UserViews?userId=u1');
const latest=reqs.find(r=>r.url.includes('sortBy=DateCreated'));
reply(latest,200,{Items:[{Id:'late',Name:'Neu',Type:'Movie',UserData:{Played:true}}]});
const resumeList=reqs.find(r=>r.url.includes('/UserItems/Resume'));
reply(resumeList,200,{Items:[{Id:'wide',Name:'Weiter',Type:'Movie',ImageTags:{Primary:'portrait'},
  BackdropImageTags:['landscape'],RunTimeTicks:1000,UserData:{PlaybackPositionTicks:375}}]});
const wideReq=reqs.at(-1);
assert.match(wideReq.url,/\/Items\/wide\/Images\/Backdrop\/0\?/);
assert.match(wideReq.headers.Authorization,/Token="tv-secret"/);
reply(wideReq,404,{});
assert.equal(find(elements.root,n=>n.tagName==='PROGRESS').value,37.5);
assert.ok(find(elements.root,n=>n.className==='watched'));
views.status=200;views.responseText='{"Items":[{"Id":"lib1","Name":"Movies","ImageTags":{"Primary":"poster"}}]}';views.onload();
const poster=find(elements.root,n=>n.className==='card');
assert.equal(document.activeElement,poster,'focus first library, not the server button');
assert.deepEqual(elements.root.children[2].children.map(n=>n.children[0].textContent),
  ['Bibliotheken','Weiterschauen','Zuletzt hinzugefügt'],'response order must not reorder home');
assert.ok(poster,'catalogue image fixture is rendered');
const imageReq=reqs.at(-1);
assert.match(imageReq.url,/\/Items\/lib1\/Images\/Primary\?/);
assert.match(imageReq.headers.Authorization,/Token="tv-secret"/);
assert.doesNotMatch(imageReq.url,/api_key|tv-secret/);
assert.equal(imageReq.responseType,'blob');
imageReq.response={type:'image/jpeg',size:128};imageReq.status=200;imageReq.onload();
const libraryArt=find(poster,n=>n.className==='art wide');
assert.match(libraryArt.style.backgroundImage,/blob:poster/);
assert.equal(libraryArt.style.backgroundSize,'contain','Jellyfin can bake the library name into the image');
assert.equal(find(poster,n=>n.className==='cardtitle').textContent,'Movies');
const button=label=>find(elements.root,n=>n.tagName==='BUTTON'&&n.textContent===label);
const catalog=Array.from({length:24},(_,i)=>({Id:'m'+i,Name:'Film '+i,Type:'Movie'}));
poster.click();
assert.deepEqual(released,['blob:poster']);
const page=reqs.at(-1);
assert.equal(new URL(page.url).pathname,'/Items');
assert.equal(new URL(page.url).searchParams.get('userId'),'u1');
assert.match(page.url,/parentId=lib1/);
assert.match(page.url,/limit=24/);
reply(page,200,{Items:catalog,TotalRecordCount:25});
button('Nächste Seite').click();
const second=reqs.at(-1);
assert.match(second.url,/startIndex=24/);
reply(second,503,{});
assert.ok(button('Nächste Seite'),'failed request keeps previous page');
button('Nächste Seite').click();
reply(reqs.at(-1),200,{Items:[{...catalog[0],Name:'Ende',ImageTags:{Primary:'x'}}],TotalRecordCount:25});
assert.equal(button('Nächste Seite'),null);
assert.ok(button('Vorherige Seite'));
assert.equal(find(elements.root,n=>n.textContent==='Film 0'),null);
const invalidImage=reqs.at(-1);
invalidImage.response={type:'text/html',size:5};invalidImage.status=200;invalidImage.onload();
assert.ok(!find(elements.root,n=>n.className==='art').style.backgroundImage);
document.activeElement.click();
assert.ok(find(elements.root,n=>n.id==='play'));
key(27,'Escape');
assert.match(reqs.at(-1).url,/startIndex=24/,'return to the same catalogue page');
reply(reqs.at(-1),200,{Items:[{...catalog[0],Name:'Ende'}],TotalRecordCount:25});
button('Vorherige Seite').click();assert.match(reqs.at(-1).url,/startIndex=0/);
reply(reqs.at(-1),200,{Items:catalog,TotalRecordCount:25});
key(27,'Escape');
find(elements.root,n=>n.tagName==='BUTTON'&&n.textContent==='Suche').click();
const search=find(elements.root,n=>n.tagName==='INPUT'&&n.type==='search');
assert.equal(document.activeElement,search.parentNode);key(13,'Enter');assert.equal(document.activeElement,search);
search.value='movies';search.input({});key(27,'Escape');assert.equal(document.activeElement,search.parentNode);
await new Promise(resolve=>setTimeout(resolve,400));
assert.match(reqs.at(-1).url,/\/Items\?.*searchTerm=movies/);
reply(reqs.at(-1),200,{Items:catalog,TotalRecordCount:75});
button('Nächste Seite').click();const stalePage=reqs.at(-1);
assert.match(stalePage.url,/searchTerm=movies/);assert.match(stalePage.url,/startIndex=24/);
search.value='';search.input({});
reply(stalePage,200,{Items:catalog,TotalRecordCount:75});
assert.equal(find(elements.root,n=>n.className==='card'),null,'outdated search cannot replace results');
window.JellyfinClient.showSettings();
const base='https://quick.example.test/base';
const ticket={Code:'123456',Secret:'private-ticket'};
function reply(r,status,data){r.status=status;r.responseText=JSON.stringify(data);r.onload();}
let expire;
window.setTimeout=(fn,ms)=>{assert.equal(ms,600000);expire=fn;return 1;};
window.clearTimeout=()=>{expire=null;};
elements.server.value=base;
function start(){
  elements.quick.click();
  const r=reqs.at(-1);
  assert.equal(r.method,'POST');assert.equal(r.url,base+'/QuickConnect/Initiate');
  assert.match(r.headers.Authorization,/DeviceId=/);assert.doesNotMatch(r.headers.Authorization,/Token=/);
  return r;
}
reply(start(),401,{});assert.match(elements.message.textContent,/deaktiviert/);
reply(start(),200,{Code:'123456'});assert.match(elements.message.textContent,/unvollständig/i);
reply(start(),200,ticket);assert.equal(elements.quickCode.textContent,ticket.Code);
assert.equal(document.activeElement,elements.approved);
assert.equal(find(elements.root,n=>n.textContent.includes(ticket.Secret)),null);
expire();assert.equal(elements.server.value,base);assert.match(elements.message.textContent,/abgelaufen/);
reply(start(),200,ticket);key(13,'Enter');
const pending=reqs.at(-1);key(13,'Enter');assert.equal(reqs.at(-1),pending,'no duplicate exchange');
assert.equal(pending.url,base+'/Users/AuthenticateWithQuickConnect');assert.equal(pending.method,'POST');
assert.deepEqual(JSON.parse(pending.data),{Secret:ticket.Secret});
reply(pending,404,{});assert.match(elements.message.textContent,/freigegeben/);
key(13,'Enter');const stale=reqs.at(-1);key(27,'Escape');
reply(stale,200,{User:{Id:'late'},AccessToken:'late-token'});
assert.equal(document.activeElement,elements.server.parentNode);assert.equal(expire,null);
assert.equal(reqs.at(-1),stale,'cancelled exchange cannot open the catalogue');
reply(start(),200,ticket);key(13,'Enter');
reply(reqs.at(-1),200,{User:{Id:'demo',Name:'Demo'},AccessToken:'quick-token'});
assert.ok(reqs.some(r=>r.url===base+'/UserViews?userId=demo'&&r.headers.Authorization.includes('quick-token')));
assert.equal(expire,null);
assert.ok(reqs.every(r=>!/(private-ticket|quick-token|123456|[?&]secret=)/i.test(r.url)));
assert.deepEqual([...fs.values()],[JSON.stringify({server:base,token:'quick-token'})]);
window.setTimeout=setTimeout; window.clearTimeout=clearTimeout;
const sourceVideo=(Width,Height)=>({Type:'Video',Width,Height});
const item={Id:'abc123', MediaStreams:[sourceVideo(3840,2160)], Type:'Episode', SeriesId:'series1', Name:'Demo', UserData:{PlaybackPositionTicks:120000000}};
const resumeRequest=reqs.find(r=>r.url.startsWith(base+'/UserItems/Resume'));
assert.match(resumeRequest.url,/MediaStreams/);
reply(resumeRequest,200,{Items:[item]});
find(elements.root,n=>n.className==='card').click();
const play=()=>find(elements.root,n=>n.id==='play');
assert.ok(play(),'detail offers playback');
assert.equal(document.activeElement,play());
assert.match(play().textContent,/Fortsetzen/);
const quality=()=>find(elements.root,n=>n.id==='quality');
assert.match(quality().textContent,/Auto/);
quality().click();assert.match(quality().textContent,/1080p/);
quality().click();assert.match(quality().textContent,/720p/);
quality().click();assert.match(quality().textContent,/4K.*2160p/);
quality().click();assert.match(quality().textContent,/Auto/);
quality().click();assert.match(quality().textContent,/1080p/);
const create=document.createElement;
let video, sourceBuffer, media, mediaMime, revoked=0;
document.createElement=tag=>{
  const n=create(tag);
  if(tag==='video') video=Object.assign(n,{
    currentTime:0,duration:80,paused:true,playbackRate:1,muted:false,buffered:{length:0},
    play(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){},load(){this.currentTime=0;}
  });
  return n;
};
window.URL={createObjectURL(){return 'blob:local';},revokeObjectURL(){revoked++;}};
window.MediaSource=class {
  static isTypeSupported(mime){mediaMime=mime;return true;}
  constructor(){media=this;this.readyState='open';}
  addEventListener(name,fn){this[name]=fn;}
  removeEventListener(name,fn){if(this[name]===fn)delete this[name];}
  addSourceBuffer(){
    return sourceBuffer={addEventListener(name,fn){this[name]=fn;},appendBuffer(b){assert.ok(b.byteLength);},remove(a,b){this.removed=[a,b];}};
  }
  endOfStream(){this.readyState='ended';}
};
const info={PlaySessionId:'1234',MediaSources:[{Id:'abc123',SupportsTranscoding:true,DefaultAudioStreamIndex:1,MediaStreams:[
  {Type:'Audio',Index:1,DisplayTitle:'English'}, {Type:'Audio',Index:3,DisplayTitle:'Deutsch'},
  {Type:'Subtitle',Index:5,DisplayTitle:'Deutsch (SRT)'}, {Type:'Subtitle',Index:-1,DisplayTitle:'bad'}
],TranscodingUrl:'/videos/abc123/master.m3u8?api_key=quick-token',TranscodingSubProtocol:'http'}]};
const playlist=['#EXTM3U','#EXT-X-PLAYLIST-TYPE:VOD','#EXT-X-MAP:URI="hls1/main/-1.mp4?api_key=quick-token"',
  ...Array.from({length:20},(_,i)=>`#EXTINF:4.000000, nodesc\nhls1/main/${i}.mp4?api_key=quick-token&runtimeTicks=${i*40000000}&actualSegmentLengthTicks=40000000`),'#EXT-X-ENDLIST'].join('\n');
function respondMedia(data){const r=reqs.at(-1);r.response=data;r.status=200;r.onload();}
function startVideo(){
  key(13,'Enter');
  const r=reqs.at(-1);
  assert.equal(r.url,base+'/Items/abc123/PlaybackInfo');
  assert.equal(JSON.parse(r.data).EnableDirectPlay,false);
  reply(r,200,info);
  assert.match(reqs.at(-1).url,/\/Videos\/abc123\/main\.m3u8\?/);
  const params=new URL(reqs.at(-1).url).searchParams;
  assert.match(mediaMime,/avc1\.42E028/);
  assert.equal(params.get('maxWidth'),'1920');
  assert.equal(params.get('maxHeight'),'1080');
  assert.equal(params.get('level'),'40');
  assert.equal(params.get('maxFramerate'),'30');
}
// The same player handles both launch buttons; there is no legacy selector.
const launches=[];
const originalPlayer=window.JellyfinPlayer;
window.JellyfinPlayer=(...args)=>{
  launches.push([args[2],args[6].continuous]);
  return originalPlayer(...args);
};
assert.ok(!find(elements.root,n=>n.textContent.startsWith('Player:')));
play().click();key(461,'Back');
button('Von vorn').click();key(461,'Back');
quality().click();
assert.equal(JSON.parse(fs.get('jellyfin.playback')).continuous,undefined);
assert.deepEqual(launches,[[12,undefined],[0,undefined]]);
window.JellyfinPlayer=originalPlayer;
quality().click();
key(13,'Enter');
assert.equal(JSON.parse(reqs.at(-1).data).MaxStreamingBitrate,15128000);
reply(reqs.at(-1),200,info);
const uhd = new URL(reqs.at(-1).url).searchParams;
assert.match(mediaMime,/avc1\.42E033/);
for (const [k,v] of Object.entries({maxWidth:3840,maxHeight:2160,level:51,maxFramerate:30,videoBitRate:15000000})) {
  assert.equal(uhd.get(k),String(v),k);
}
key(461,'Back');
quality().click();quality().click();
assert.match(quality().textContent,/1080p/);
// Auto always starts with the highest supported level, independent of viewport.
const allSupported=window.MediaSource.isTypeSupported;
quality().click();quality().click();quality().click();
assert.match(quality().textContent,/Auto/);
for (const [mime,height] of [['42E033',2160],['42E028',1080],['42E01F',720]]) {
  window.MediaSource.isTypeSupported=type=>type.includes(mime);
  key(13,'Enter');reply(reqs.at(-1),200,info);
  assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),String(height));
  key(461,'Back');
  assert.match(quality().textContent,/Auto/);
}
window.MediaSource.isTypeSupported=()=>false;
const noAutoCodec=reqs.length;
key(13,'Enter');assert.equal(reqs.length,noAutoCodec);
assert.match(elements.message.textContent,/MSE/);
assert.match(quality().textContent,/Auto/);
window.MediaSource.isTypeSupported=allSupported;
quality().click();
assert.match(quality().textContent,/1080p/);
// Jellyfin 12.4 may leave the protocol enum at its default on local sources.
key(13,'Enter');
reply(reqs.at(-1),200,{...info,MediaSources:[{...info.MediaSources[0],TranscodingUrl:'/videos/abc123/stream.mp4'}]});
assert.match(elements.message.textContent,/Transcoding/);
startVideo();
respondMedia(playlist.replace('hls1/main/0.mp4','https://foreign.test/0.mp4'));
assert.match(elements.message.textContent,/Playlist/);
assert.ok(reqs.every(r=>!r.url.includes('foreign.test')));
key(13,'Enter');const loading=reqs.at(-1);key(461,'Back');reply(loading,200,info);
assert.equal(document.activeElement,play());assert.equal(reqs.at(-1),loading,'no late launch');
startVideo();respondMedia(playlist);media.sourceopen();
assert.equal(video.src,'blob:local');
assert.equal(key(36,'Home').prevented,false,'do not swallow unrelated system keys');
assert.equal(key(175,'VolumeUp').prevented,false);
assert.match(reqs.at(-1).url,/\/hls1\/main\/-1\.mp4\?/);
function segmentData(r){
  const n=Number(/(-?\d+)\.mp4\?/.exec(r.url)[1]);
  return Uint8Array.from(n<0?init:fragment(n*4)).buffer;
}
function append(){respondMedia(segmentData(reqs.at(-1)));sourceBuffer.updateend();}
function restartAt(seconds){
  assert.ok(media.sourceclose,'wait for the old source before restarting at '+seconds);
  assert.equal(video.currentTime,0,'no native seek');
  video.buffered={length:0};
  media.sourceclose();media.sourceopen();append();
  assert.ok(reqs.at(-1).url.includes('/'+seconds/4+'.mp4?'),'request segment at '+seconds);
  append();
  if(!video.paused)video.onplaying();
  video.buffered={length:1,start:()=>0,end:()=>28};
}
append();assert.match(reqs.at(-1).url,/\/3\.mp4\?/,'resume requests only the relevant fragment');
const retryTimers=new Map();
window.setTimeout=(fn,ms)=>{const id={ms};retryTimers.set(id,fn);return id;};
window.clearTimeout=id=>retryTimers.delete(id);
function tick(ms){const id=[...retryTimers.keys()].find(id=>id.ms===ms);assert.ok(id,'expected timer '+ms);const fn=retryTimers.get(id);retryTimers.delete(id);fn();}
const segment=reqs.at(-1);segment.onerror();tick(1000);
assert.equal(reqs.at(-1).url,segment.url);
reply(reqs.at(-1),503,{});tick(2000);
assert.equal(reqs.at(-1).url,segment.url);
window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
append();assert.equal(video.currentTime,0);
assert.ok(!reqs.some(r=>r.url.endsWith('/Sessions/Playing')));
video.onplaying();
assert.equal(reqs.at(-1).url,base+'/Sessions/Playing');
assert.equal(JSON.parse(reqs.at(-1).data).PositionTicks,120000000);
reply(reqs.at(-1),204,null);
const focused=()=>document.activeElement;
key(13,'Enter');
assert.equal(video.paused,true,'first OK pauses immediately');
assert.equal(focused().className,'player','direct pause keeps the arrow keys available');
key(13,'Enter',true);assert.equal(video.paused,true,'holding OK must not resume');
key(13,'Enter');assert.equal(video.paused,false,'second OK resumes');
key(0,'Accept');assert.equal(video.paused,true);
key(0,'Accept');assert.equal(video.paused,false);
key(0,'Up');assert.equal(focused().id,'togglePlayback');
assert.match(focused().textContent,/Pause/);
key(13,'Enter');assert.equal(video.paused,true);
assert.match(focused().textContent,/Weiter/);
key(13,'Enter');assert.equal(video.paused,false);
key(0,'Accept');assert.equal(video.paused,true,'TV OK alias pauses');
key(0,'Accept');assert.equal(video.paused,false,'TV OK alias resumes');
key(0,'MediaPause');key(0,'MediaPause');
assert.equal(video.paused,true);assert.equal(focused().textContent,'Weiter');
key(0,'MediaPlay');key(0,'MediaPlay');
assert.equal(video.paused,false);assert.equal(focused().textContent,'Pause');
key(27,'Escape');assert.equal(focused().className,'player','Back only hides the bar');
key(179,'MediaPlayPause');assert.equal(video.paused,true);
key(179,'MediaPlayPause');assert.equal(video.paused,false);
window.setTimeout=(fn,ms)=>{const id={ms};retryTimers.set(id,fn);return id;};
window.clearTimeout=id=>retryTimers.delete(id);
key(38,'ArrowUp');key(179,'MediaPlayPause');
assert.match(focused().textContent,/Weiter/,'dedicated pause updates the focused button');
key(179,'MediaPlayPause');tick(5000);
assert.equal(focused().className,'player','idle bar closes and restores screen focus');
window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
video.buffered={length:1,start:()=>0,end:()=>28};
const inFlight=reqs.find(r=>r.url.includes('/4.mp4?'));
inFlight.response=segmentData(inFlight);inFlight.status=200;inFlight.onload();
const count=reqs.length;
sourceBuffer.updateend();
assert.equal(reqs.length,count,'stop buffering at 16+ seconds ahead');
key(39,'ArrowRight');restartAt(24);
key(37,'ArrowLeft');
assert.equal(video.currentTime,0,'no native backward seek');
assert.equal(sourceBuffer.removed,undefined,'never discard unplayed data with remove()');
assert.ok(media.sourceclose,'wait for sourceclose on rewind');
key(27,'Escape');assert.equal(document.activeElement,play());assert.ok(revoked);
const rewindStop=JSON.parse(reqs.find(r=>r.url.endsWith('/Sessions/Playing/Stopped')).data);
assert.equal(rewindStop.PlaySessionId,'1234');
assert.equal(rewindStop.PositionTicks,120000000,'report the rewind target while waiting for sourceclose');
assert.ok(reqs.some(r=>r.method==='DELETE'&&/ActiveEncodings.*playSessionId=1234/.test(r.url)));
assert.ok(reqs.every(r=>!/(quick-token|api_key)/i.test(r.url)));
assert.ok(reqs.filter(r=>r.url.startsWith(base+'/Videos/')).every(r=>r.headers.Authorization.includes('quick-token')));
assert.deepEqual(JSON.parse(fs.get('jellyfin.config')),{server:base,token:'quick-token'});
startVideo();respondMedia(playlist);media.sourceopen();video.error={code:4};video.onerror();
assert.match(elements.message.textContent,/Videofehler 4/);
assert.equal(document.activeElement,play());
window.setTimeout=(fn,ms)=>{const id={ms};retryTimers.set(id,fn);return id;};
window.clearTimeout=id=>retryTimers.delete(id);
startVideo();reqs.at(-1).ontimeout();key(461,'Back');
assert.equal(retryTimers.size,0,'stop cancels retries');
startVideo();reply(reqs.at(-1),401,{});
assert.equal(retryTimers.size,0,'no retry after authentication failure');
startVideo();reqs.at(-1).onerror();tick(1000);reqs.at(-1).onerror();tick(2000);reqs.at(-1).onerror();
assert.equal(retryTimers.size,0,'bounded retry');
assert.equal(document.activeElement,play());
key(13,'Enter');reqs.at(-1).onerror();
assert.equal(retryTimers.size,0,'never repeat session POST');
window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
// Optional metadata, menu navigation, seek, profile changes and session isolation.
function menuRow(label) {
  key(40,'ArrowDown');
  for(let i=0;i<20;i++) {
    if (document.activeElement.textContent.startsWith(label)) return;
    key(40,'ArrowDown');
  }
  assert.fail('missing menu row '+label);
}
function choose(label,name='ArrowRight'){
  menuRow(label);key(name==='ArrowLeft'?37:39,name);key(13,'Enter');
}
function ready(chapter=20,intro=16){
  respondMedia(playlist); media.sourceopen(); append();append();video.onplaying();
  video.loadedmetadata();
  const metadata=reqs.slice(-3);
  reply(metadata.find(r=>r.url.includes('/Items/abc123?')),200,{Chapters:[{Name:'Start',StartPositionTicks:0},{Name:'Zwei',StartPositionTicks:chapter*10000000}]});
  reply(metadata.find(r=>r.url.includes('/MediaSegments/')),200,{Items:intro?[{Type:'Intro',StartTicks:0,EndTicks:intro*10000000}]:[]});
  reply(metadata.find(r=>r.url.includes('adjacentTo=')),200,{Items:[item,{Type:'Episode',Id:'abc456',Name:'Next',SeriesId:'series1',MediaStreams:item.MediaStreams}]});
  video.buffered={length:1,start:()=>0,end:()=>32};
}
// Navigate both rows and the timeline without changing playback until activation.
startVideo();ready(12,0);
video.videoWidth=1920;video.videoHeight=1080;
key(38,'ArrowUp');
assert.equal(find(elements.root,n=>n.className==='resolution').textContent,'1920×1080');
key(40,'ArrowDown');assert.match(focused().textContent,/Tonspur/);
key(13,'Enter');assert.match(focused().textContent,/Tonspur.*English/);
key(27,'Escape');assert.equal(focused().textContent,'Tonspur');
key(39,'ArrowRight');assert.equal(focused().textContent,'Untertitel');
key(39,'ArrowRight');assert.equal(focused().textContent,'Qualität');
key(13,'Enter');assert.match(focused().textContent,/Qualität.*1080p/);
key(27,'Escape');key(38,'ArrowUp');assert.equal(focused().id,'togglePlayback');
key(38,'ArrowUp');assert.equal(focused().id,'seekBar');
key(39,'ArrowRight');restartAt(24);
key(40,'ArrowDown');key(39,'ArrowRight');assert.equal(focused().textContent,'+12 s');key(13,'Enter');
restartAt(36);
key(39,'ArrowRight');assert.equal(focused()['aria-label'],'Nächstes Kapitel');
key(37,'ArrowLeft');key(37,'ArrowLeft');key(37,'ArrowLeft');key(37,'ArrowLeft');
assert.equal(focused()['aria-label'],'Vorheriges Kapitel');
key(13,'Enter');assert.ok(media.sourceclose,'rebuild on chapter rewind');
key(38,'ArrowUp');key(39,'ArrowRight');key(39,'ArrowRight');
assert.equal(find(elements.root,n=>n.tagName==='PROGRESS').value,36,'repeat while waiting for sourceclose');
key(37,'ArrowLeft');key(37,'ArrowLeft');
key(27,'Escape');key(27,'Escape');
assert.equal(focused(),play());
assert.equal(JSON.parse(reqs.filter(r=>r.url.endsWith('/Stopped')).at(-1).data).PositionTicks,120000000);
// The resume origin is 12 s. Timeline, chapters and skips use absolute film time.
startVideo();ready();
video.timeupdate();
assert.match(elements.skipSegment.textContent,/Intro/);
key(38,'ArrowUp');restartAt(16);
menuRow('Qualität');key(37,'ArrowLeft');
assert.match(document.activeElement.textContent,/Auto/);
key(37,'ArrowLeft');assert.match(document.activeElement.textContent,/4K.*2160p/);
key(27,'Escape');
assert.equal(video.paused,false);assert.equal(find(elements.root,n=>n.tagName==='VIDEO'),video);
choose('Kapitel');restartAt(20);
menuRow('Kapitel');key(13,'Enter');
assert.equal(media.sourceclose,undefined,'selecting the current chapter at its start');
choose('Position');restartAt(24);
video.timeupdate();
const bar=find(elements.root,n=>n.tagName==='PROGRESS');
assert.equal(bar.max,80);assert.equal(bar.value,24);
assert.equal(elements.skipSegment.style.display,'none');
menuRow('Kapitel');assert.match(document.activeElement.textContent,/Zwei/);key(27,'Escape');
key(0,'MediaFastForward');restartAt(36);
video.currentTime=2;video.ontimeupdate(); // Switch quality two seconds into the new segment.
choose('Tempo');assert.equal(video.playbackRate,1.25);
choose('Stumm');assert.equal(video.muted,true);
choose('Zoom');assert.match(video.style.transform,/scale/);
const oldVideo=video;
key(179,'MediaPlayPause');assert.equal(video.paused,true);
choose('Qualität');
assert.notEqual(video,oldVideo);
const changed=reqs.at(-1);
assert.equal(changed.url,base+'/Items/abc123/PlaybackInfo');
assert.match(mediaMime,/avc1\.42E01F/);
oldVideo.onended();assert.equal(reqs.at(-1),changed);
reply(changed,200,info);
let params=new URL(reqs.at(-1).url).searchParams;
assert.equal(params.get('maxHeight'),'720');assert.equal(params.get('level'),'31');
respondMedia(playlist);media.sourceopen();append();append();
assert.equal(video.currentTime,0);assert.equal(video.paused,true);
assert.match(reqs.at(-1).url,/\/10\.mp4\?/,'after resuming at 38 s the next request is segment 10');
assert.equal(video.playbackRate,1.25);assert.equal(video.muted,true);
choose('Stumm');
assert.equal(video.muted,true,'keep preroll muted even after choosing sound');
key(179,'MediaPlayPause');video.onplaying();video.currentTime=2;video.ontimeupdate();
assert.equal(video.muted,false,'apply the new mute preference at the resume target');
choose('Tonspur');
const audio=reqs.at(-1);
assert.equal(JSON.parse(audio.data).AudioStreamIndex,3);
reply(audio,200,info);
assert.equal(new URL(reqs.at(-1).url).searchParams.get('audioStreamIndex'),'3');
ready();choose('Untertitel');
const subs=reqs.at(-1);assert.equal(JSON.parse(subs.data).SubtitleStreamIndex,5);
assert.equal(JSON.parse(subs.data).MediaSourceId,'abc123');
reply(subs,200,info);
params=new URL(reqs.at(-1).url).searchParams;
assert.equal(params.get('subtitleMethod'),'Encode');
assert.equal(params.get('subtitleStreamIndex'),'5');
assert.equal(params.get('audioStreamIndex'),'3');
ready();
assert.ok(reqs.every(r=>!/(quick-token|api_key)/i.test(r.url)));
menuRow('Nächste Folge');key(13,'Enter');
const nextVideo=reqs.at(-1);
assert.equal(nextVideo.url,base+'/Items/abc456/PlaybackInfo');
assert.equal(JSON.parse(nextVideo.data).SubtitleStreamIndex,-1);
assert.equal(JSON.parse(nextVideo.data).AudioStreamIndex,undefined);
key(461,'Back');assert.equal(document.activeElement,play());
assert.match(quality().textContent,/720p/);
quality().click();
assert.equal(JSON.parse(fs.get('jellyfin.playback')).height,2160);
// Default autoplay needs a natural end and an adjacent episode, not a menu selection.
quality().click();quality().click();
function playWithNeighbors(items,body) {
  key(13,'Enter');reply(reqs.at(-1),200,info);
  autoReady(body);video.onplaying();video.loadedmetadata();
  const adjacent=new URL(reqs.at(-1).url).searchParams;
  assert.equal(adjacent.get('adjacentTo'),'abc456');
  assert.equal(adjacent.has('seasonId'),false);
  reply(reqs.at(-1),200,{Items:items});
}
const current={...item,Id:'abc456',ParentIndexNumber:1,IndexNumber:10};
const following={...item,Id:'abc789',ParentIndexNumber:2,IndexNumber:1};
playWithNeighbors([item,current]);
video.ended=true;video.onended();
assert.equal(focused(),play(),'no next episode at series end');
playWithNeighbors([current,following]);
key(178,'MediaStop');assert.equal(focused(),play(),'manual stop never advances');
// Final MSE segment is complete, but Panasonic never dispatches video.ended.
window.setTimeout=(fn,ms)=>{const id={ms};retryTimers.set(id,fn);return id;};
window.clearTimeout=id=>retryTimers.delete(id);
const shortEpisode=playlist.split('#EXTINF:')[0]+'#EXTINF:4,\nhls1/main/0.mp4\n#EXT-X-ENDLIST';
playWithNeighbors([current,following],shortEpisode);
assert.equal(media.readyState,'ended');
video.duration=4;video.buffered={length:1,start:()=>0,end:()=>4};
video.currentTime=3.88;video.ontimeupdate();
tick(1000);tick(1000);
assert.notEqual(reqs.at(-1).url,base+'/Items/abc789/PlaybackInfo');
tick(1000);
window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
assert.equal(reqs.at(-1).url,base+'/Items/abc789/PlaybackInfo','missing ended must not block autoplay across seasons');
reply(reqs.at(-1),200,info);autoReady();
assert.match(reqs.at(-1).url,/\/1\.mp4\?/,'autoplay starts at zero despite old progress');
video.onplaying();video.loadedmetadata();
reply(reqs.at(-1),200,{Items:[current,following,{...item,Id:'abc999'}]});
choose('Am Ende');
assert.equal(JSON.parse(fs.get('jellyfin.playback')).afterEpisode,'Stopp');
video.ended=true;video.onended();assert.equal(focused(),play(),'explicit stop overrides autoplay');
// Replay and autoplay must only run on natural completion, never on Back.
key(13,'Enter');reply(reqs.at(-1),200,info);
respondMedia(playlist);media.sourceopen();append();append();video.onplaying();
video.loadedmetadata();
for (const r of reqs.slice(-3)) reply(r,503,{});
choose('Am Ende');
video.ended=true;video.onended();
assert.equal(reqs.at(-1).url,base+'/Items/abc789/PlaybackInfo');
const replay=reqs.at(-1);
reply(replay,200,info);
respondMedia(playlist);media.sourceopen();append();append();video.onplaying();video.loadedmetadata();
reply(reqs.at(-1),200,{Items:[current,following,{...item,Id:'abc999'}]});
choose('Am Ende');
video.ended=true;video.onended();
assert.equal(reqs.at(-1).url,base+'/Items/abc999/PlaybackInfo','only advance on natural end');
key(461,'Back');assert.equal(document.activeElement,play());
const pref=JSON.parse(fs.get('jellyfin.playback'));
assert.deepEqual(pref,{server:base,userId:'demo',height:1080,rate:1.25,zoom:1.25,after:'Stopp',afterEpisode:'Nächste Folge'});
const mediaAPI=window.MediaSource;
const beforeUnsupported=reqs.length;
quality().click();quality().click();
window.MediaSource.isTypeSupported=mime=>!mime.includes('42E033');
key(13,'Enter');
assert.match(elements.message.textContent,/4K.*1080p/);
assert.equal(reqs.length,beforeUnsupported,'unsupported 4K must not open a transcoding session');
quality().click();quality().click();
window.MediaSource=undefined;
key(13,'Enter');
assert.match(elements.message.textContent,/MSE/);
assert.equal(reqs.length,beforeUnsupported);
window.MediaSource=mediaAPI;window.MediaSource.isTypeSupported=allSupported;
quality().click();quality().click();quality().click(); // 1080p → 720p → 2160p → Auto.
assert.match(quality().textContent,/Auto/);
assert.equal(JSON.parse(fs.get('jellyfin.playback')).height,'auto');
key(13,'Enter');reply(reqs.at(-1),200,info);
assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),'2160');
function autoReady(body=playlist){respondMedia(body);media.sourceopen();append();append();}
autoReady();video.currentTime=16;video.onplaying();key(179,'MediaPlayPause');
assert.equal(JSON.parse(reqs.at(-1).data).PositionTicks,280000000);
assert.equal(video.paused,true);
const failed4k=video, releasedBefore=revoked;
video.error={code:3};video.onerror();
const lower=reqs.at(-1);
assert.ok(reqs.some(r=>r.method==='DELETE'&&r.url.includes('/Videos/ActiveEncodings')));
assert.equal(revoked,releasedBefore+2,'release Worker and media URLs before falling back');
assert.equal(JSON.parse(lower.data).MediaSourceId,'abc123');
failed4k.onerror();assert.equal(reqs.at(-1),lower,'late error cannot repeat fallback');
reply(lower,200,info);
assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),'1080');
autoReady();assert.equal(video.currentTime,0);assert.equal(video.paused,true,'retain pause and position');
assert.match(reqs.at(-1).url,/\/8\.mp4\?/,'fallback retains the absolute 28 s position');
menuRow('Qualität');assert.match(document.activeElement.textContent,/Auto/);
const streamInfo=find(elements.root,n=>n.className==='streamInfo');
assert.match(streamInfo.textContent,/Auflösung unbekannt/);
assert.doesNotMatch(streamInfo.textContent,/1080p|2160p/);
video.videoWidth=1280;video.videoHeight=720;video.timeupdate();
assert.match(streamInfo.textContent,/1280.*720/);
key(27,'Escape');
video.error={code:4};video.onerror();
reply(reqs.at(-1),200,info);
assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),'720');
autoReady();
const lowest=reqs.length;
video.error={code:3};video.onerror();
assert.equal(reqs.slice(lowest).filter(r=>r.url.endsWith('/PlaybackInfo')).length,0,'at most two downward restarts');
assert.match(quality().textContent,/Auto/);
assert.equal(JSON.parse(fs.get('jellyfin.playback')).height,'auto','do not persist a transient fallback cap');
// A new playback retries the highest level; authentication and network failures never step down.
for (const status of [401,403]) {
  key(13,'Enter');
  const count=reqs.length;
  assert.equal(JSON.parse(reqs.at(-1).data).MaxStreamingBitrate,15128000);
  reply(reqs.at(-1),status,{});
  assert.equal(reqs.length,count);
  assert.match(elements.message.textContent,new RegExp('HTTP '+status));
}
key(13,'Enter');
const networkCount=reqs.length;
reqs.at(-1).onerror();
assert.equal(reqs.length,networkCount,'network failure in negotiation must not retry POST');
key(13,'Enter');key(461,'Back');
assert.equal(document.activeElement,play(),'stop does not restart Auto');
// A 4K preference must not advertise or request 4K for a different, smaller source.
const choices=(w,h)=>Array.from(window.TVQualitiesFor({MediaStreams:[sourceVideo(w,h)]}),q=>q.value);
assert.deepEqual(choices(1280,720),['auto',720]);
assert.deepEqual(choices(1920,1080),['auto',1080,720]);
assert.deepEqual(choices(1920,800),['auto',1080,720]);
assert.deepEqual(choices(3840,1600),['auto',1080,720,2160]);
assert.deepEqual(choices(720,480),['auto']);
assert.deepEqual(choices(undefined,undefined),['auto']);
assert.deepEqual(Array.from(window.TVQualitiesFor({MediaStreams:[null,{Type:'Video',Width:'3840'},sourceVideo(1280,720)]}),q=>q.value),['auto',720]);
quality().click();quality().click();quality().click();
assert.match(quality().textContent,/2160p/);
const fullHD={...info,MediaSources:[{...info.MediaSources[0],MediaStreams:[sourceVideo(1920,1080),...info.MediaSources[0].MediaStreams]}]};
play().click();reply(reqs.at(-1),200,fullHD);
assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),'1080','PlaybackInfo overrides stale catalogue dimensions');
autoReady();video.onplaying();video.videoWidth=1920;video.videoHeight=1080;
menuRow('Qualität');assert.match(document.activeElement.textContent,/Auto/);
key(37,'ArrowLeft');assert.match(document.activeElement.textContent,/720p/);
key(27,'Escape');key(38,'ArrowUp');
assert.equal(find(elements.root,n=>n.className==='resolution').textContent,'1920×1080');
video.videoWidth=0;video.videoHeight=0;video.timeupdate();
assert.equal(find(elements.root,n=>n.className==='resolution').textContent,'Auflösung unbekannt');
key(27,'Escape');key(461,'Back');
assert.match(quality().textContent,/Auto/);
assert.equal(JSON.parse(fs.get('jellyfin.playback')).height,2160,'preserve preference for other titles');
play().click();assert.equal(JSON.parse(reqs.at(-1).data).MaxStreamingBitrate,3128000);
reply(reqs.at(-1),200,fullHD);
assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),'1080');
key(461,'Back');
quality().click();quality().click();quality().click();
assert.match(quality().textContent,/Auto/,'detail choices skip unavailable 4K');
play().click();
reply(reqs.at(-1),200,{...info,MediaSources:[{...info.MediaSources[0],MediaStreams:[sourceVideo(1280,720)]}]});
assert.equal(new URL(reqs.at(-1).url).searchParams.get('maxHeight'),'720');
key(461,'Back');
quality().click();assert.match(quality().textContent,/720p/);
quality().click();assert.match(quality().textContent,/Auto/);
// Series detail: let Jellyfin select the episode, never infer it from a season list.
const series={Type:'Series',Name:'My series',Id:'series1'};
const season={Type:'Season',Name:'Staffel 2',Id:'season2',SeriesId:series.Id};
const episode={...item,ParentIndexNumber:2,IndexNumber:3,Name:'Testfolge'};
function seriesPage(){
  window.JellyfinClient.showHome();
  reply(reqs.at(-1),200,{Items:[series]});
  find(elements.root,n=>n.className==='card').click();
  const next=reqs.slice(-2).find(r=>r.url.includes('/Shows/NextUp?'));
  const seasons=reqs.slice(-2).find(r=>r.url.includes('/Shows/series1/Seasons?'));
  assert.ok(next&&seasons,'request series-specific NextUp alongside seasons');
  const params=new URL(next.url).searchParams;
  for(const [k,v] of Object.entries({userId:'demo',seriesId:series.Id,limit:'1',enableResumable:'true',enableUserData:'true'}))assert.equal(params.get(k),v);
  assert.match(params.get('fields'),/MediaStreams/);
  return {next,seasons};
}
let show=seriesPage();
reply(show.next,200,{Items:[episode]});
assert.equal(focused(),play());assert.match(play().textContent,/Weiterschauen.*S2.*E3.*Testfolge/);
reply(show.seasons,200,{Items:[season]});
assert.equal(focused(),play());
key(0,'Accept');assert.equal(reqs.at(-1).url,base+'/Items/abc123/PlaybackInfo');
reply(reqs.at(-1),200,info);respondMedia(playlist);media.sourceopen();append();
assert.match(reqs.at(-1).url,/\/3\.mp4\?/,'resume at the saved 12 seconds');
append();video.onplaying();
video.buffered={length:1,start:()=>0,end:()=>25};
key(0,'ArrowRight');restartAt(24);
key(13,'Enter');assert.equal(video.paused,true);
key(0,'ArrowLeft');assert.ok(media.sourceclose,'rewind while paused rebuilds decoder');
assert.ok(key(0,'Right',true).prevented,'legacy right key repeats during rewind');
assert.ok(key(0,'Left',true).prevented,'legacy left key repeats during rewind');
restartAt(12);assert.equal(video.paused,true,'rewind preserves pause');
key(13,'Enter');assert.equal(video.paused,false,'OK resumes the new source');
video.onplaying();video.currentTime=1;video.ontimeupdate();
key(13,'Enter');assert.equal(video.paused,true);
key(13,'Enter');assert.ok(media.sourceclose,'OK resumes a running decoder by replacing it');
key(0,'MediaPlay'); // Idempotent while waiting for sourceclose.
restartAt(12);assert.equal(video.paused,false);
assert.equal(video.muted,true);
video.currentTime=1;video.ontimeupdate();
assert.equal(video.muted,false);
key(461,'Back');
assert.equal(find(elements.root,n=>n.tagName==='H1').textContent,series.Name,'return to the series after stop');
const refreshed=reqs.slice(-2).find(r=>r.url.includes('/Shows/NextUp?'));
reply(refreshed,200,{Items:[{...episode,Id:'abc456',IndexNumber:4,UserData:{}}]});
key(179,'MediaPlayPause');assert.equal(reqs.at(-1).url,base+'/Items/abc456/PlaybackInfo');
reply(reqs.at(-1),200,info);respondMedia(playlist);media.sourceopen();append();
assert.match(reqs.at(-1).url,/\/0\.mp4\?/,'start the next episode at zero');key(461,'Back');
show=seriesPage();
reply(show.seasons,200,{Items:[season]});
const seasonCard=find(elements.root,n=>n.className==='card');seasonCard.focus();
reply(show.next,200,{Items:[episode]});
assert.equal(focused(),seasonCard,'late NextUp must not steal focus');
show=seriesPage();reply(show.next,200,{Items:[]});
const firstEpisode=reqs.at(-1);
assert.match(firstEpisode.url,/\/Shows\/series1\/Episodes\?/,'empty NextUp still offers a series start');
assert.equal(new URL(firstEpisode.url).searchParams.get('isMissing'),'false');
assert.equal(new URL(firstEpisode.url).searchParams.get('limit'),'1');
reply(firstEpisode,200,{Items:[{...episode,Id:'first',IndexNumber:1,UserData:{}}]});
assert.match(play().textContent,/Abspielen.*S2 E1/);
key(13,'Enter');assert.equal(reqs.at(-1).url,base+'/Items/first/PlaybackInfo');
key(461,'Back');
for(const [status,items] of [[503,[]],[200,[{...episode,SeriesId:'foreign'}]],[200,[{...episode,IsMissing:true}]]]){
  show=seriesPage();reply(show.next,status,{Items:items});reply(show.seasons,200,{Items:[season]});
  assert.equal(play(),null);
  find(elements.root,n=>n.className==='card').click();
  assert.match(reqs.at(-1).url,/\/Shows\/series1\/Episodes\?/);
}
show=seriesPage();reply(show.next,200,{Items:[]});
const lateFirst=reqs.at(-1);key(461,'Back');
reply(lateFirst,200,{Items:[episode]});assert.equal(play(),null,'ignore first-episode response after Back');
show=seriesPage();key(461,'Back');
const afterBack=focused();reply(show.next,200,{Items:[episode]});
assert.equal(focused(),afterBack);assert.equal(play(),null);
// Season detail must use only this season's episodes, not the series-wide suggestion.
function seasonPage(){
  const show=seriesPage();
  reply(show.seasons,200,{Items:[season]});
  find(elements.root,n=>n.className==='card').click();
  const request=reqs.at(-1),url=new URL(request.url);
  assert.match(url.pathname,/\/Shows\/series1\/Episodes$/);
  assert.equal(url.searchParams.get('seasonId'),season.Id);
  assert.equal(url.searchParams.get('enableUserData'),'true');
  assert.equal(url.searchParams.get('userId'),'demo');
  reply(show.next,200,{Items:[following]});
  assert.equal(play(),null,'late series response cannot offer a different episode');
  return request;
}
const one={...episode,Id:'one',IndexNumber:1,UserData:{}};
const two={...episode,Id:'two',IndexNumber:2,UserData:{}};
const seen={...one,UserData:{Played:true,PlaybackPositionTicks:160000000}};
const unavailable=[{...episode,IsMissing:true},{...episode,LocationType:'Virtual'},
  {...episode,SeasonId:'other'},{...episode,SeriesId:'other'},{...episode,Id:'../wrong'}];
reply(seasonPage(),200,{Items:[seen,two,{...episode,SeasonId:season.Id}]});
assert.equal(focused(),play());assert.match(play().textContent,/Weiterschauen.*S2 E3.*Testfolge/);
key(13,'Enter');assert.equal(reqs.at(-1).url,base+'/Items/abc123/PlaybackInfo');
reply(reqs.at(-1),200,info);respondMedia(playlist);media.sourceopen();append();
assert.match(reqs.at(-1).url,/\/3\.mp4\?/,'season resumes at 12 seconds');
append();video.onplaying();video.loadedmetadata();
assert.equal(new URL(reqs.at(-1).url).searchParams.has('seasonId'),false);
reply(reqs.at(-1),200,{Items:[episode,{...following,ParentIndexNumber:3}]});
video.ended=true;video.onended();
assert.equal(reqs.at(-1).url,base+'/Items/abc789/PlaybackInfo','autoplay crosses season boundary');
key(461,'Back');
assert.equal(find(elements.root,n=>n.tagName==='H1').textContent,season.Name);
assert.match(reqs.at(-1).url,/seasonId=season2/);
reply(reqs.at(-1),200,{Items:[...unavailable,seen,two]});
assert.match(play().textContent,/Weiterschauen.*S2 E2/);
key(13,'Enter');assert.equal(reqs.at(-1).url,base+'/Items/two/PlaybackInfo');
key(461,'Back');key(461,'Back');
assert.equal(find(elements.root,n=>n.tagName==='H1').textContent,series.Name);
for(const [items,label] of [[[one,two],/^Abspielen/],[[seen],/^Erneut abspielen/]]){
  reply(seasonPage(),200,{Items:items});
  assert.match(play().textContent,label);assert.match(play().textContent,/S2 E1/);
  key(179,'MediaPlayPause');assert.equal(reqs.at(-1).url,base+'/Items/one/PlaybackInfo');
  reply(reqs.at(-1),200,info);respondMedia(playlist);media.sourceopen();append();
  assert.match(reqs.at(-1).url,/\/0\.mp4\?/,'start and replay begin at zero');
  key(461,'Back');
}
for(const items of [[],unavailable,{}]){
  reply(seasonPage(),200,{Items:items});
  assert.equal(play(),null);assert.match(elements.message.textContent,/Keine .*Folgen/);
}
reply(seasonPage(),503,{});assert.equal(play(),null);
reply(seasonPage(),200,{Items:[one]});
find(elements.root,n=>n.className==='card').click();
assert.equal(find(elements.root,n=>n.tagName==='H1').textContent,one.Name);
key(461,'Back');assert.match(reqs.at(-1).url,/seasonId=season2/);
const staleSeason=seasonPage();key(461,'Back');
reply(staleSeason,200,{Items:[one]});assert.equal(play(),null,'ignore stale episode list');
console.log('Login, remote navigation, catalogue, series and season continue, Auto quality and playback tests passed');
