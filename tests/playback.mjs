// Optional real decoder check. Only synthetic media, a loopback fixture and a new browser profile.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const chrome = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'chromium');
for (const height of [1080, 2160]) await decode(height, height);
await decode(2160, 'auto');

async function decode(height, mode) {
  const width = height === 2160 ? 3840 : 1920;
  const dir = mkdtempSync('/tmp/jffos-playback-');
  let browser, server, timeout;
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=25`,
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '48', '-c:v', 'libx264',
      '-preset', 'ultrafast', '-b:v', height === 2160 ? '15M' : '3M', '-profile:v', 'baseline', '-level', height === 2160 ? '5.1' : '4.0', '-g', '100', '-sc_threshold', '0', '-c:a', 'aac',
      '-f', 'hls', '-hls_time', '4', '-hls_list_size', '0', '-hls_segment_type', 'fmp4',
      '-hls_fmp4_init_filename', '-1.mp4', '-hls_segment_filename', '%d.mp4', 'main.m3u8'], { cwd: dir });
    const playlist = readFileSync(join(dir,'main.m3u8'),'utf8').replace(/(-?\d+\.mp4)/g,'hls1/main/$1');
    const page = `<!doctype html><main></main><script src="/player.js"></script><script src="/controls.js"></script>
    <script>
      function node(tag,name,label) {
        const n = document.createElement(tag); n.className = name || ''; n.textContent = label || ''; return n;
      }
      const reports = [];
      function done(result) { fetch('/result', {method:'POST', body:JSON.stringify(result)}); }
      window.onerror = message => done({error:message});
      const client = { user:{Id:'test'}, deviceId:'test', get(path,params,cb){cb(null,{});}, request(method,path,params,body,cb,unused,type) {
        if (path.endsWith('/PlaybackInfo')) {
          setTimeout(() => cb(null,{MediaSources:[{Id:'abc',SupportsTranscoding:true,TranscodingSubProtocol:'hls'}],PlaySessionId:'test'}),0);
          return {abort(){}};
        }
        if (method !== 'GET') { reports.push(path); cb(null); return; }
        const xhr = new XMLHttpRequest();
        xhr.open(method,path); xhr.responseType=type;
        xhr.onload=()=>cb(null,xhr.response); xhr.send(); return xhr;
      }};
      let phase=0;
      setTimeout(()=>done({error:'Stalled: '+JSON.stringify({phase,time:video.currentTime,seeking:video.seeking,
        ready:video.readyState,frames:video.getVideoPlaybackQuality().totalVideoFrames,reports,
        buffered:Array.from({length:video.buffered.length},(_,i)=>[video.buffered.start(i),video.buffered.end(i)])})}),8000);
      const prefs={height:${JSON.stringify(mode)},rate:1,muted:true,zoom:1,after:'Stopp'};
      const player = TVControls(client,{Id:'abc',Name:'Offline'},32,document.querySelector('main'),node,prefs,{},error=>{
        done({error,phase,reports,released:!video.hasAttribute('src')});
      });
      const video = document.querySelector('video');
      video.addEventListener('timeupdate',()=>{
        if (video.seeking || !video.videoWidth || !video.getVideoPlaybackQuality().totalVideoFrames) return;
        if (phase===0 && video.currentTime>32.2) {
          if (video.videoWidth!==${width} || video.videoHeight!==${height}) throw Error('Expected ${height}p video');
          player.key(40);
          if (!/${mode === 'auto' ? 'Auto' : height + 'p'}/.test(document.activeElement.textContent)) throw Error('missing quality menu');
          player.key(39);player.key(27);
          if (prefs.height!==${JSON.stringify(mode)}) throw Error('cancel changed quality');
          phase=1; player.key(13); if (!video.paused) throw Error('pause failed');
          player.key(13); player.key(37);
        } else if (phase===1 && video.currentTime>22.6 && video.currentTime<30) {
          phase=2; player.key(39);
        } else if (phase===2 && video.currentTime>33) {
          phase=3; player.key(27);
        }
      });
      player.open();
    </script>`;
    const result = new Promise((resolve,reject) => {
      timeout = setTimeout(()=>reject(Error('Decoder check timed out')),20000);
      server = createServer((req,res)=>{
        if (req.url === '/') { res.setHeader('Content-Type','text/html'); res.end(page); }
        else if (req.url === '/player.js' || req.url === '/controls.js') res.end(readFileSync((process.env.JELLYFIN_TEST_APP || 'result/app')+req.url));
        else if (req.url === '/Videos/abc/main.m3u8') res.end(playlist);
        else if (/^\/Videos\/abc\/hls1\/main\/(-1|[0-9]|1[01])\.mp4$/.test(req.url)) res.end(readFileSync(join(dir,req.url.split('/').pop())));
        else if (req.url === '/result' && req.method === 'POST') {
          let data=''; req.on('data', chunk=>{data+=chunk;}); req.on('end',()=>{res.end(); resolve(data);});
        } else {res.writeHead(404);res.end();}
      });
      server.listen(0,'127.0.0.1',()=>{
        browser=spawn(chrome,['--headless','--mute-audio','--no-first-run','--disable-background-networking',
          '--user-data-dir='+join(dir,'profile'), 'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
        browser.on('error',reject);browser.on('exit',()=>reject(Error('Browser exited early')));
      });
    });
    const outcome = JSON.parse(await result);
    assert.ifError(outcome.error);
    assert.equal(outcome.phase,3);
    assert.ok(outcome.released);
    for (const path of ['/Sessions/Playing','/Sessions/Playing/Progress','/Sessions/Playing/Stopped','/Videos/ActiveEncodings']) assert.ok(outcome.reports.includes(path),path);
    console.log(`Decoded ${width}x${height} H.264/AAC fMP4 (${mode}): resume, pause, unbuffered seek, forward, stop and cleanup passed`);
  } finally {
    clearTimeout(timeout);server?.close();server?.closeAllConnections();
    if (browser?.pid && browser.exitCode===null && browser.kill()) await once(browser,'exit');
    rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}
