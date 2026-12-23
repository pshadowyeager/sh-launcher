// Vẽ nền + icon cho app "Gamesh" theo phong cách neon của game:  node tools/gen-gamesh-art.js
const { chromium } = require('playwright'); const fs = require('fs');
const html = `<body style="margin:0"><canvas id=c width=1344 height=756></canvas><canvas id=i width=256 height=256></canvas><script>
const R=(a,b,s)=>{let x=Math.sin(s*127.1+a*311.7)*43758.5453;x-=Math.floor(x);return a+(b-a)*x};
function bg(g,W,H){let gr=g.createRadialGradient(W*.5,H*.55,40,W*.5,H*.55,W*.75);gr.addColorStop(0,'#3a2c86');gr.addColorStop(.55,'#1c1550');gr.addColorStop(1,'#07051a');g.fillStyle=gr;g.fillRect(0,0,W,H);
 g.strokeStyle='rgba(140,120,255,.10)';g.lineWidth=1;for(let x=0;x<W;x+=48){g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke()}for(let y=0;y<H;y+=48){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()}
 g.globalCompositeOperation='lighter';
 for(const [x,y,r,c] of [[W*.22,H*.3,260,'#ff4fd8'],[W*.78,H*.25,300,'#4fb8ff'],[W*.62,H*.78,320,'#7a5cff'],[W*.12,H*.85,220,'#2dffb0']]){let q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,c+'66');q.addColorStop(1,c+'00');g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2)}
 for(let k=0;k<5;k++){g.strokeStyle='rgba(150,130,255,'+(.35-k*.06)+')';g.lineWidth=4-k*.5;g.beginPath();g.arc(W*.62,H*.62,130+k*70,0,7);g.stroke()}
 const cols=['#ff5ad6','#59c8ff','#9d7bff','#37ffb6','#ffd24f'];
 for(let i=0;i<46;i++){const x=R(0,W,i),y=R(0,H,i+99),r=R(3,22,i+7),c=cols[i%5];let q=g.createRadialGradient(x,y,0,x,y,r*4);q.addColorStop(0,c+'cc');q.addColorStop(1,c+'00');g.fillStyle=q;g.beginPath();g.arc(x,y,r*4,0,7);g.fill();g.fillStyle='#fff';g.globalAlpha=.8;g.beginPath();g.arc(x,y,r*.35,0,7);g.fill();g.globalAlpha=1}
 g.globalCompositeOperation='source-over';
 // vài "orb" nhân vật
 for(const [x,y,r,c] of [[W*.62,H*.55,56,'#ff5ad6'],[W*.76,H*.66,40,'#59c8ff'],[W*.48,H*.68,34,'#37ffb6']]){g.save();g.shadowColor=c;g.shadowBlur=40;let q=g.createRadialGradient(x-r*.3,y-r*.3,2,x,y,r);q.addColorStop(0,'#fff');q.addColorStop(.35,c);q.addColorStop(1,'#1e1b4b');g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.restore()}
}
{const g=c.getContext('2d');bg(g,1344,756);g.fillStyle='#190608';g.fillRect(0,634,1344,122);const l=g.createLinearGradient(0,0,1344,0);l.addColorStop(0,'#a5222a');l.addColorStop(.5,'#c43b6b');l.addColorStop(1,'#a5222a');g.fillStyle=l;g.fillRect(0,629,1344,5)}
{const g=i.getContext('2d');g.fillStyle='#0b0920';g.fillRect(0,0,256,256);bg(g,256,256);g.save();g.shadowColor='#b69cff';g.shadowBlur=30;g.fillStyle='#fff';g.font='900 150px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('G',128,138);g.restore();g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=4;g.strokeRect(2,2,252,252)}
</script>`;
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1344, height: 1100 } }); p.on('pageerror',e=>console.log('PE',e.message)); await p.setContent(html);
  fs.writeFileSync('build/bg-gamesh.png', Buffer.from((await p.evaluate(() => c.toDataURL('image/png'))).split(',')[1], 'base64'));
  fs.writeFileSync('launcher/ui/img/gamesh.png', Buffer.from((await p.evaluate(() => i.toDataURL('image/png'))).split(',')[1], 'base64')); await b.close(); })();
