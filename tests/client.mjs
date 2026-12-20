import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const fs=new Map(), listeners={}, elements={};
function el(id){if(elements[id])return elements[id];const item={_id:id,children:[],style:{},value:'',checked:false,textContent:'',innerHTML:'',focused:false,addEventListener(type,fn){this[type]=fn;},appendChild(n){n.parentNode=this;this.children.push(n);},setAttribute(k,v){this[k]=v;},focus(){this.focused=true;document.activeElement=this;if(this.onfocus)this.onfocus();},blur(){document.activeElement=null;if(this.onblur)this.onblur();},click(){this.onclick&&this.onclick({target:this});},querySelector(){return null;},getBoundingClientRect(){return this.rect||{left:0,top:0,right:0,bottom:0,width:0,height:0};},querySelectorAll(){const result=[];function walk(n){for(const c of n.children){if(c.tagName==='BUTTON'||c.className==='field')result.push(c);walk(c);}}walk(this);return result;}};Object.defineProperty(item,'innerHTML',{get(){return '';},set(){this.children=[];}});Object.defineProperty(item,'id',{get(){return this._id;},set(value){this._id=value;elements[value]=this;}});elements[id]=item;return item;}
const document={activeElement:null,getElementById:el,createElement:tag=>{const item=el(tag+Math.random());item.tagName=tag.toUpperCase();return item;},addEventListener:(k,fn)=>listeners[k]=fn};
function XHR(){this.headers={};}
XHR.prototype.open=function(method,url){this.method=method;this.url=url;};XHR.prototype.setRequestHeader=function(k,v){this.headers[k]=v;};XHR.prototype.send=function(data){this.data=data;};
const window={XMLHttpRequest:XHR,localStorage:{getItem:k=>fs.has(k)?fs.get(k):null,setItem:(k,v)=>fs.set(k,v),removeItem:k=>fs.delete(k)},addEventListener(k,fn){listeners[k]=fn;},innerHeight:1080,setTimeout,clearTimeout,location:{reload(){}},devicePixelRatio:1};
const context={window,document,navigator:{userAgent:'test'},console,JSON,Error,encodeURIComponent,isFinite,Date,setTimeout,clearTimeout,URL:{createObjectURL(){return 'blob:test';},revokeObjectURL(){}},MediaSource:undefined};
const app=process.env.JELLYFIN_TEST_APP || new URL('../app/',import.meta.url);
const source=file=>readFileSync(typeof app==='string'?app+'/'+file:new URL(file,app),'utf8');
vm.runInNewContext(['api.js','player.js','client.js'].map(source).join('\n'),context);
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
function key(code,name){const event={keyCode:code,key:name,prevented:false,preventDefault(){this.prevented=true;}};listeners.keydown(event);return event;}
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
assert.equal(Array.from(fs.keys()).some(key=>/token|state/i.test(key)),false,'auth token must not survive the app session');
assert.ok(reqs.some(item=>item.url==='https://tv-jellyfin.example.test/UserViews?userId=u1'));
function find(node,predicate){if(predicate(node))return node;for(const child of node.children||[]){const match=find(child,predicate);if(match)return match;}return null;}
const views=reqs.find(item=>item.url==='https://tv-jellyfin.example.test/UserViews?userId=u1');
views.status=200;views.responseText='{"Items":[{"Id":"lib1","Name":"Movies","ImageTags":{"Primary":"poster"}}]}';views.onload();
const poster=find(elements.root,n=>n.tagName==='IMG');
assert.ok(poster,'catalogue image fixture is rendered');
assert.doesNotMatch(poster.src,/api_key|tv-secret/,'poster URLs must not contain credentials');
find(elements.root,n=>n.tagName==='BUTTON'&&n.textContent==='Suche').click();
const search=find(elements.root,n=>n.tagName==='INPUT'&&n.type==='search');
assert.equal(document.activeElement,search.parentNode);key(13,'Enter');assert.equal(document.activeElement,search);
search.value='movies';search.input({});key(27,'Escape');assert.equal(document.activeElement,search.parentNode);
await new Promise(resolve=>setTimeout(resolve,400));
assert.ok(reqs.some(item=>item.url.indexOf('/Items?searchTerm=movies')!==-1));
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
assert.deepEqual([...fs.values()],[JSON.stringify({server:base})]);
window.setTimeout=setTimeout; window.clearTimeout=clearTimeout;
const item={Id:'abc123', Type:'Episode', Name:'Demo', UserData:{PlaybackPositionTicks:120000000}};
reply(reqs.find(r=>r.url.startsWith(base+'/UserItems/Resume')),200,{Items:[item]});
find(elements.root,n=>n.className==='card').click();
const play=()=>find(elements.root,n=>n.id==='play');
assert.ok(play(),'detail offers playback');
assert.equal(document.activeElement,play());
assert.match(play().textContent,/Fortsetzen/);
const create=document.createElement;
let video, sourceBuffer, media, revoked=0;
document.createElement=tag=>{
  const n=create(tag);
  if(tag==='video') video=Object.assign(n,{
    currentTime:0,paused:true,buffered:{length:0},
    play(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){},load(){}
  });
  return n;
};
window.URL={createObjectURL(){return 'blob:local';},revokeObjectURL(){revoked++;}};
window.MediaSource=class {
  static isTypeSupported(mime){return mime.includes('avc1')&&mime.includes('mp4a');}
  constructor(){media=this;this.readyState='open';}
  addEventListener(name,fn){this[name]=fn;}
  addSourceBuffer(){
    return sourceBuffer={addEventListener(name,fn){this[name]=fn;},appendBuffer(b){assert.ok(b.byteLength);},remove(a,b){this.removed=[a,b];}};
  }
  endOfStream(){this.readyState='ended';}
};
const info={PlaySessionId:'1234',MediaSources:[{Id:'abc123',SupportsTranscoding:true,TranscodingUrl:'/videos/abc123/master.m3u8?api_key=quick-token',TranscodingSubProtocol:'http'}]};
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
}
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
function append(){respondMedia(new ArrayBuffer(16));sourceBuffer.updateend();}
append();assert.match(reqs.at(-1).url,/\/3\.mp4\?/,'resume requests only the relevant fragment');
append();assert.equal(video.currentTime,12);
assert.ok(!reqs.some(r=>r.url.endsWith('/Sessions/Playing')));
video.onplaying();
assert.equal(reqs.at(-1).url,base+'/Sessions/Playing');
assert.equal(JSON.parse(reqs.at(-1).data).PositionTicks,120000000);
reply(reqs.at(-1),204,null);
key(13,'Enter');assert.equal(video.paused,true);key(179,'MediaPlayPause');assert.equal(video.paused,false);
video.buffered={length:1,start:()=>12,end:()=>32};
key(39,'ArrowRight');assert.equal(video.currentTime,22);key(37,'ArrowLeft');assert.equal(video.currentTime,12);
const inFlight=reqs.find(r=>r.url.includes('/4.mp4?'));
inFlight.response=new ArrayBuffer(16);inFlight.status=200;inFlight.onload();
const count=reqs.length;
sourceBuffer.updateend();
assert.equal(reqs.length,count,'stop buffering at 16+ seconds ahead');
key(37,'ArrowLeft');assert.equal(video.currentTime,2);
assert.deepEqual(sourceBuffer.removed,[0,80],'discard stale range on unbuffered seek');
sourceBuffer.updateend();
assert.match(reqs.at(-1).url,/\/0\.mp4\?/);
key(27,'Escape');assert.equal(document.activeElement,play());assert.ok(revoked);
assert.ok(reqs.some(r=>r.url.endsWith('/Sessions/Playing/Stopped')&&JSON.parse(r.data).PlaySessionId==='1234'));
assert.ok(reqs.some(r=>r.method==='DELETE'&&/ActiveEncodings.*playSessionId=1234/.test(r.url)));
assert.ok(reqs.every(r=>!/(quick-token|api_key)/i.test(r.url)));
assert.ok(reqs.filter(r=>r.url.startsWith(base+'/Videos/')).every(r=>r.headers.Authorization.includes('quick-token')));
assert.deepEqual([...fs.values()],[JSON.stringify({server:base})]);
startVideo();respondMedia(playlist);media.sourceopen();video.error={code:4};video.onerror();
assert.match(elements.message.textContent,/Videofehler 4/);
assert.equal(document.activeElement,play());
const beforeUnsupported=reqs.length;
window.MediaSource=undefined;
key(13,'Enter');
assert.match(elements.message.textContent,/MSE/);
assert.equal(reqs.length,beforeUnsupported);
console.log('Login, remote navigation, catalogue and playback tests passed');
