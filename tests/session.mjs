import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const app=process.env.JELLYFIN_TEST_APP || new URL('../app/',import.meta.url);
const source=file=>readFileSync(typeof app==='string'?app+'/'+file:new URL(file,app),'utf8');
const code=['api.js','player.js','controls.js','client.js'].map(source).join('\n');
const key='jellyfin.config', server='https://tv.example.test/jellyfin', token='synthetic-saved';
const record={server,token};
function boot(saved,blocked=false){
  const store=saved instanceof Map?saved:new Map(saved===undefined?[]:[[key,JSON.stringify(saved)]]);
  const requests=[],listeners={};
  const document={activeElement:null,addEventListener(n,f){listeners[n]=f;},createElement(tag){return new Node(tag);},getElementById(id){return find(n=>n.id===id);}};
  class Node {
    constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.textContent='';this.value='';}
    appendChild(n){n.parentNode=this;this.children.push(n);}
    set innerHTML(v){this.children=[];}
    setAttribute(k,v){this[k]=v;}
    addEventListener(n,f){this[n]=f;}
    focus(){document.activeElement=this;if(this.onfocus)this.onfocus();}
    click(){if(this.onclick)this.onclick({target:this});}
  }
  const root=new Node('div');root.id='root';
  function find(test,n=root){if(test(n))return n;for(const c of n.children){const found=find(test,c);if(found)return found;}return null;}
  const storage={getItem(k){if(blocked)throw Error('Storage disabled');return store.get(k)||null;},
    setItem(k,v){if(blocked)throw Error('Storage disabled');store.set(k,v);},removeItem(k){if(blocked)throw Error('Storage disabled');store.delete(k);}};
  function XHR(){this.headers={};requests.push(this);}
  XHR.prototype.open=function(method,url){this.method=method;this.url=url;};
  XHR.prototype.setRequestHeader=function(k,v){this.headers[k]=v;};
  XHR.prototype.send=function(data){this.data=data;this.savedAtSend=store.get(key);};
  XHR.prototype.abort=function(){this.onabort();};
  const window={localStorage:storage,XMLHttpRequest:XHR,addEventListener(){},setTimeout,clearTimeout};
  vm.runInNewContext(code,{document,window,console});
  return {store,requests,find,document,window,block(){blocked=true;},
    reply(r,status,data){r.status=status;r.responseText=JSON.stringify(data);r.onload();},
    message:()=>document.getElementById('message').textContent,
    saved:()=>JSON.parse(store.get(key)||'null'),
    button:label=>find(n=>n.tagName==='BUTTON'&&n.textContent===label),
    back(){listeners.keydown({key:'Escape',keyCode:27,preventDefault(){}});}
  };
}
function restored(){
  const s=boot(record);
  assert.equal(s.requests[0]?.url,server+'/Users/Me');
  assert.equal(s.requests.length,1);
  assert.equal(s.requests[0].method,'GET');
  assert.match(s.requests[0].headers.Authorization,/Token="synthetic-saved"/);
  s.reply(s.requests[0],200,{Id:'u1',Name:'Demo'});
  assert.ok(s.requests.some(r=>r.url===server+'/UserViews?userId=u1'));
  assert.equal(s.find(n=>n.textContent.includes(token)),null,'no token in UI');
  assert.ok(s.requests.every(r=>!r.url.includes(token)));
  return s;
}
assert.equal(boot().requests.length,0);
const old=boot({server});assert.equal(old.requests.length,0);assert.equal(old.find(n=>n.id==='server').value,server);
function movieDetail(prefs){
  const store=new Map([[key,JSON.stringify(record)],['jellyfin.playback',JSON.stringify({server,...prefs})]]);
  const s=boot(store);
  s.reply(s.requests[0],200,{Id:'u1'});
  s.reply(s.requests.find(r=>r.url.includes('/UserItems/Resume')),200,{Items:[{Name:'Demo',Type:'Movie',Id:'abc',MediaStreams:[{Type:'Video',Height:2160}]}]});
  s.find(n=>n.className==='card').click();
  assert.equal(s.find(n=>n.textContent.startsWith('Player:')),null,'no player switch without Worker and Blob');
  return s;
}
function qualityFor(userId,height){
  return movieDetail({userId,height}).find(n=>n.id==='quality').textContent;
}
assert.match(qualityFor('u1',720),/720p/);
assert.match(qualityFor('u1',2160),/4K.*2160p/);
assert.match(qualityFor('u1','auto'),/Auto/);
assert.match(qualityFor('u1',1080),/1080p/);
assert.match(qualityFor('u1',999),/Auto/);
assert.match(qualityFor('u2',720),/Auto/);
// Older versions saved the global default Stopp even on a quality-only change.
for(const [saved,expected] of [[{after:'Stopp'},'Nächste Folge'],[{afterEpisode:'Stopp'},'Stopp']]){
  const s=movieDetail({userId:'u1',...saved});
  s.find(n=>n.id==='quality').click();
  const prefs=JSON.parse(s.store.get('jellyfin.playback'));
  assert.equal(prefs.afterEpisode,expected);
  assert.equal(prefs.after,'Stopp','movies stop independently');
}
const first=restored();
const reopened=boot(first.store);
assert.equal(reopened.requests[0].url,server+'/Users/Me','a new app context restores the saved login');
for(const error of ['onerror','ontimeout']){
  const s=boot(record);s.requests[0][error]();
  assert.deepEqual(s.saved(),record,'network failures preserve credentials');
  assert.ok(s.button('Erneut versuchen'));
  s.button('Erneut versuchen').click();
  assert.equal(s.requests.at(-1).url,server+'/Users/Me');
}
for(const status of [500,502]){
  const s=boot(record);s.reply(s.requests[0],status,{});assert.deepEqual(s.saved(),record);
}
const bad=boot(record);bad.reply(bad.requests[0],200,{});assert.deepEqual(bad.saved(),record);assert.ok(bad.button('Erneut versuchen'));
for(const status of [401,403]){
  const s=boot(record);s.reply(s.requests[0],status,{});
  assert.equal(s.saved()?.token,undefined);assert.ok(s.find(n=>n.id==='password'));
}
for(const saved of [{server:'http://tv.example.test',token},{server:'https://tv.example.test/../bad',token},
  {server,token:'bad\ntoken'},{server,token:5}]){
  const s=boot(saved);assert.equal(s.requests.length,0,'invalid record must not send credentials');assert.equal(s.saved()?.token,undefined);
}
const cancel=boot(record);const late=cancel.requests[0];cancel.back();cancel.reply(late,200,{Id:'late'});
assert.equal(cancel.requests.length,1,'cancelled restore cannot open home');assert.deepEqual(cancel.saved(),record);
const same=restored();same.button('Server').click();same.button('Verbindung testen').click();
const probe=same.requests.at(-1);assert.equal(probe.headers.Authorization,undefined);same.reply(probe,200,{ProductName:'Jellyfin'});
assert.deepEqual(same.saved(),record,'same-server check preserves the login');
same.back();assert.equal(same.find(n=>n.id==='password'),null,'same-server check preserves RAM session');
same.button('Server').click();same.find(n=>n.id==='server').value='https://other.example.test';
same.button('Verbindung testen').click();same.reply(same.requests.at(-1),200,{ProductName:'Jellyfin'});
assert.deepEqual(same.saved(),{server:'https://other.example.test'});
assert.equal(same.requests.at(-1).headers.Authorization,undefined);
const malformed=restored();
malformed.button('Server').click();
malformed.find(n=>n.id==='server').value='https://invalid.example.test';
malformed.button('Verbindung testen').click();
malformed.reply(malformed.requests.at(-1),200,{});
assert.deepEqual(malformed.saved(),record,'malformed server info cannot erase a login');
const race=restored();
race.button('Server').click();
race.find(n=>n.id==='server').value='https://first.example.test';
race.button('Verbindung testen').click();const staleProbe=race.requests.at(-1);
race.find(n=>n.id==='server').value='https://latest.example.test';
race.button('Verbindung testen').click();
race.reply(race.requests.at(-1),200,{ProductName:'Jellyfin'});
race.reply(staleProbe,200,{ProductName:'Jellyfin'});
assert.equal(race.saved().server,'https://latest.example.test','last user action wins');
const credentials=boot();
credentials.find(n=>n.id==='server').value=server;
credentials.find(n=>n.id==='username').value='first';
credentials.find(n=>n.id==='password').value='synthetic-first';
credentials.find(n=>n.tagName==='FORM').onsubmit({preventDefault(){}});
const staleLogin=credentials.requests.at(-1);
credentials.find(n=>n.id==='username').value='latest';
credentials.find(n=>n.id==='password').value='synthetic-latest';
credentials.find(n=>n.tagName==='FORM').onsubmit({preventDefault(){}});
const latestLogin=credentials.requests.at(-1);
assert.deepEqual(JSON.parse(latestLogin.data),{Username:'latest',Pw:'synthetic-latest'});
assert.equal(credentials.find(n=>n.id==='password').value,'','clear password immediately after sending');
credentials.reply(staleLogin,200,{User:{Id:'old'},AccessToken:'synthetic-old'});
assert.equal(credentials.saved(),null,'late login cannot store the superseded account');
credentials.reply(latestLogin,200,{User:{Id:'new'},AccessToken:'synthetic-latest'});
assert.equal(credentials.saved().token,'synthetic-latest');
const saving=boot();
saving.find(n=>n.id==='server').value=server;
saving.find(n=>n.id==='username').value='Demo';
saving.find(n=>n.id==='password').value='synthetic-password';
saving.find(n=>n.tagName==='FORM').onsubmit({preventDefault(){}});
saving.block();
saving.reply(saving.requests.at(-1),200,{User:{Id:'u1'},AccessToken:'synthetic-new'});
assert.match(saving.message(),/gespeichert/);
assert.equal(saving.requests.at(-1).url,server+'/Sessions/Logout','revoke newly issued session if persistence fails');
assert.equal(saving.find(n=>n.id==='password').value,'');
const duringRestore=boot(record);
duringRestore.button('Abmelden').click();
assert.equal(duringRestore.saved()?.token,undefined);
assert.equal(duringRestore.requests.at(-1).url,server+'/Sessions/Logout');
assert.ok(duringRestore.find(n=>n.id==='password'));
const s=restored();s.button('Abmelden').click();
assert.equal(s.saved()?.token,undefined,'local token removed even if logout request fails');
const logout=s.requests.at(-1);assert.equal(logout.url,server+'/Sessions/Logout');
assert.equal(JSON.parse(logout.savedAtSend)?.token,undefined,'clear storage before contacting server');
assert.match(logout.headers.Authorization,/Token="synthetic-saved"/);logout.onerror();
assert.match(s.message(),/Lokal abgemeldet/);
assert.equal(boot(s.store).requests.length,0);
const disabled=boot(undefined,true);assert.equal(disabled.requests.length,0);
const quota=restored();
quota.window.localStorage.setItem=()=>{throw Error('Quota');};
quota.button('Abmelden').click();
assert.equal(quota.saved(),null,'removeItem is a safe fallback when overwriting fails');
const failure=restored();failure.block();failure.button('Abmelden').click();
assert.match(failure.message(),/Speicher/,'report inability to erase local credentials');
console.log('Persistent login: cold start, token verification, server binding, network recovery and logout passed');
