// Ajuste do limbo contra o MediaPipe: erro da distância entre as pupilas e do tamanho da íris.
import fs from 'fs';
import {ajustarLimbos} from '../../../apps/mobile/modules/medicao/src/nucleo/limbo';
const L=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').slice(0,+(process.argv[3]??1e9)).map(l=>JSON.parse(l));
const rec=(o:any)=>({...o,pixels:Buffer.from(o.b64,'base64')});
const mean=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length,std=(a:number[])=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))},med=(a:number[])=>[...a].sort((x,y)=>x-y)[a.length>>1];
const diam=(q:any,e:string)=>{const p=q[e];return Math.max(...p.map((a:any)=>a.x))-Math.min(...p.map((a:any)=>a.x))};
type S={c:any,mp:number,lb:number,rmp:number,rlb:number,ok:number,n:number,ux:number[],mx:number[]};const out:S[]=[];let ms=0,nf=0;
for(const s of L){const mp:number[]=[],lb:number[]=[],rm:number[]=[],rl:number[]=[],ux:number[]=[],mx:number[]=[];let n=0;
 for(const x of s.r){if(!x.rec)continue;n++;const r=x.q.rosto,mm=x.v.pupOD.z/s.c.f,cert=s.c.f*s.c.hvid/2/x.v.pupOD.z;
  mp.push(((r.pupilaOE.x-r.pupilaOD.x)-(x.v.pupOE.x-x.v.pupOD.x))*mm);rm.push((diam(r,'irisOD')+diam(r,'irisOE'))/4/cert-1);mx.push((r.pupilaOD.x-x.v.pupOD.x)*mm,(r.pupilaOE.x-x.v.pupOE.x)*mm);
  const t0=performance.now();const j=ajustarLimbos({od:rec(x.rec.od),oe:rec(x.rec.oe)},{od:{centro:r.pupilaOD,raio:diam(r,'irisOD')/2},oe:{centro:r.pupilaOE,raio:diam(r,'irisOE')/2}}),a=j?.od,b=j?.oe;ms+=performance.now()-t0;nf++;
  if(!a||!b)continue;lb.push(((b.centro.x-a.centro.x)-(x.v.pupOE.x-x.v.pupOD.x))*mm);rl.push((a.raio+b.raio)/2/cert-1);ux.push((a.centro.x-x.v.pupOD.x)*mm,(b.centro.x-x.v.pupOE.x)*mm)}
 if(n)out.push({c:s.c,mp:med(mp),lb:lb.length?med(lb):NaN,rmp:med(rm),rlb:rl.length?med(rl):NaN,ok:lb.length,n,ux,mx})}
const f=(x:number,k=2)=>x.toFixed(k);const linha=(nome:string,o:S[])=>{const v=o.filter(x=>x.ok>=x.n/2);console.log(nome.padEnd(20),`n${o.length} aceitas ${f(100*v.length/o.length,0)}% | DP na imagem (mm) MediaPipe ${f(mean(o.map(x=>x.mp)))}±${f(std(o.map(x=>x.mp)))} → limbo ${f(mean(v.map(x=>x.lb)))}±${f(std(v.map(x=>x.lb)))} pior ${f(Math.max(...v.map(x=>Math.abs(x.lb))))} | íris % MP ${f(100*mean(o.map(x=>x.rmp)),1)}±${f(100*std(o.map(x=>x.rmp)),1)} → ${f(100*mean(v.map(x=>x.rlb)),1)}±${f(100*std(v.map(x=>x.rlb)),1)}`)};
linha('todas',out);
const g=(n:string,k:(c:any)=>any)=>[...new Set(out.map(x=>k(x.c)))].sort().forEach(v=>linha(n+' '+v,out.filter(x=>k(x.c)===v)));
g('pele',c=>c.pele[0]);g('íris',c=>c.iris[2]);g('pálpebra',c=>Math.floor((c.fecho??0)/.12));g('desfoque',c=>Math.floor(c.blur/.5)*.5);
console.log('ms por quadro (2 olhos)',f(ms/nf));
const pior=out.filter(x=>x.ok>=x.n/2).sort((a,b)=>Math.abs(b.lb)-Math.abs(a.lb)).slice(0,8).map(x=>`k${x.c.k} ${f(x.lb)} ok${x.ok}/${x.n}`);console.log('piores',pior.join(' | '));
console.log('recusadas',out.filter(x=>x.ok<x.n/2).slice(0,12).map(x=>'k'+x.c.k+' '+x.ok+'/'+x.n).join(' '));
