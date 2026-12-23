// node overlay.js OUT_DIR TRACK_JSON [шаг] [кадры,через,запятую] — PNG с прозрачностью, 1080x1920
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
(async()=>{const [out,track,step='1',list]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'../config.json'),'utf8')),tr=JSON.parse(fs.readFileSync(track));
const frames=list?list.split(',').map(Number):[...Array(450).keys()].filter(f=>f%step==0);
const b=await chromium.launch();const W=list?1:4;
await Promise.all([...Array(W).keys()].map(async w=>{const p=await b.newPage({viewport:{width:1080,height:1920}});
 p.on('pageerror',e=>{console.error(e);process.exit(1)});
 await p.goto('file://'+path.join(__dirname,'overlay.html'));
 await p.evaluate(async([c,t])=>{cfg=c;track=t;await Promise.all(['800','750','700','600'].map(w=>document.fonts.load(w+' 100px "Inter Display"','Жя')));await document.fonts.ready;draw(0,0)},[cfg,tr]);
 for(let i=w;i<frames.length;i+=W){const f=frames[i];const d=await p.evaluate(f=>{draw(f/30,f);return c.toDataURL('image/png')},f);
  fs.writeFileSync(path.join(out,String(f).padStart(4,'0')+'.png'),Buffer.from(d.slice(22),'base64'))}}));
await b.close()})();
