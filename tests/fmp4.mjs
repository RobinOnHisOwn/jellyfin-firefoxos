// Minimal fMP4 headers; derive the fake decoder ranges from the actual tfdt writes.
const box=(type,...parts)=>{const a=Buffer.concat(parts),b=Buffer.alloc(8);b.writeUInt32BE(a.length+8);b.write(type,4);return Buffer.concat([b,a]);};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const full=(version,...parts)=>Buffer.concat([Buffer.from([version,0,0,0]),...parts]);
const trak=(id,scale)=>box('trak',box('tkhd',full(0,u32(0),u32(0),u32(id),u32(0))),box('mdia',box('mdhd',full(0,u32(0),u32(0),u32(scale),u32(0)))));
export const init=box('moov',trak(1,12800),trak(2,48000));
export const fragment=(s,skew=0)=>box('moof',...[[1,12800],[2,48000]].map(([id,scale])=>box('traf',box('tfhd',full(0,u32(id))),box('tfdt',full(1,u32(0),u32(Math.round(s*scale)+(id===2?skew:0)))))));
