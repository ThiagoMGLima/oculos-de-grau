import fs from 'fs';
import {medirQuadro as novo} from '../../../apps/mobile/modules/medicao/src/nucleo/geometria';
import {medirQuadro as antigo} from '../dados/antigo/geometria';
import {agregar} from '../../../apps/mobile/modules/medicao/src/nucleo/agregacao';
import {checarQuadro} from '../../../apps/mobile/modules/medicao/src/nucleo/checagens';
import {ajustarLimbos} from '../../../apps/mobile/modules/medicao/src/nucleo/limbo';
import {PARAMETROS_WEB} from '../../../apps/mobile/modules/medicao/src/web/parametros-web';
import {PARAMETROS_PADRAO} from '../../../apps/mobile/modules/medicao/src/nucleo/parametros';
// O plano pop põe o centro de rotação a 10 mm da pupila; o app usa 11,7. Aqui a constante acompanha a cena, para medir só o resto.
const PW={...PARAMETROS_WEB,pupilaAoCentroRotacaoMm:10},PP=PARAMETROS_PADRAO;
const ppl=JSON.parse(fs.readFileSync('dados/www/people.json','utf8'));
let sd=1;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};const G=()=>Math.sqrt(-2*Math.log(R()))*Math.cos(6.28318*R());
const L=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(l=>JSON.parse(l)).sort((a,b)=>a.c.k-b.c.k);
type E={id:number,rep:number,od:number,oe:number,dp:number,c:any,conf:string};
const mean=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length; const std=(a:number[])=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))};
const pct=(a:number[],t:number)=>100*a.filter(x=>Math.abs(x)<=t+1e-9).length/a.length; const f=(x:number,n=2)=>x.toFixed(n);
const bracos:Record<string,(x:any,s:any)=>any>={
 'A web atual (íris)':(x,s)=>({q:x.q,m:'iris',P:PW}),
 'A2 web com limbo':(x,s)=>({q:comLimbo(x.q,x.rec),m:'iris',P:PW}),
 'A0 web antes da correção':(x,s)=>({q:x.q,m:'iris',P:PW,g:antigo}),
 'B íris, HVID da pessoa':(x,s)=>({q:x.q,m:'iris',P:{...PW,diametroIrisMm:s.c.hvid}}),
 'C sensor ideal':(x,s)=>dep(x,s,0,0,0), 'D sensor 5mm/1°/1°':(x,s)=>dep(x,s,s.e1*5,s.e2,s.e3),
 'D2 sensor 10mm/2°/2°':(x,s)=>dep(x,s,s.e1*10,s.e2*2,s.e3*2),
};
function dep(x:any,s:any,ez:number,eg:number,ea:number){const q=structuredClone(x.q);q.intrinsecos.fx=q.intrinsecos.fy=s.c.f;if(q.rosto){q.rosto.pose.guinada=x.v.gui+eg;q.rosto.pose.arfagem=x.v.arf+ea}
 const z=(e:any)=>({...e,z:e.z+PP.centroOlhoAPupilaMm+ez});q.profundidade={olhoOD:z(x.v.pupOD),olhoOE:z(x.v.pupOE)};return{q,m:'profundidade',P:PW}}
/** Troca as íris do MediaPipe pelas ajustadas nos recortes; sem recorte ou sem borda visível, null (quadro não conta). */
function comLimbo(q:any,rec:any){const r=q.rosto;if(!r||!rec?.od)return null;const p=(o:any)=>({...o,pixels:Buffer.from(o.b64,'base64')});const raio=(c:any)=>Math.max(...c.map((a:any)=>a.x),0)/2-Math.min(...c.map((a:any)=>a.x))/2;
 const j=ajustarLimbos({od:p(rec.od),oe:p(rec.oe)},{od:{centro:r.pupilaOD,raio:raio(r.irisOD)},oe:{centro:r.pupilaOE,raio:raio(r.irisOE)}});if(!j)return null;
 const c=({centro:{x,y},raio:k}:any)=>[{x:x+k,y},{x,y:y+k},{x:x-k,y},{x,y:y-k}];return{...q,rosto:{...r,pupilaOD:j.od.centro,pupilaOE:j.oe.centro,irisOD:c(j.od),irisOE:c(j.oe)}}}
const res:Record<string,E[]>={};const rej:Record<string,number>={};let semMed=0;const px:any[]=[];
for(const s of L){s.e1=G();s.e2=G();s.e3=G();const t=ppl[s.c.id];
 const ok=s.r.slice(8).filter((x:any)=>{const p=checarQuadro(x.q,PW);p.forEach(k=>rej[k]=(rej[k]??0)+1);return !p.length});
 if(ok.length<5){semMed++;if(!process.argv[3])continue}
 const us=process.argv[3]?s.r.slice(8).filter((x:any)=>x.q.rosto):ok; if(!us.length)continue;
 for(const[n,b]of Object.entries(bracos)){const ms=us.flatMap((x:any)=>{const o=b(x,s);return o.q?[(o.g??novo)(o.q,o.m,o.P)]:[]});const o=b(us[0],s);const a=agregar(ms,o.m,o.P);if(!a)continue;
  (res[n]??=[]).push({id:s.c.id,rep:s.c.rep,od:a.dnpOD/10-t.dnpOD,oe:a.dnpOE/10-t.dnpOE,dp:a.dp/10-t.dp,c:s.c,conf:a.confianca})}
 const w=(q:any,e:string)=>Math.max(...q[e].map((p:any)=>p.x))-Math.min(...q[e].map((p:any)=>p.x));const D=(x:any)=>(x.v.pupOD.z+x.v.pupOE.z)/2;
 px.push({c:s.c,ri:mean(us.map((x:any)=>(w(x.q.rosto,'irisOD')+w(x.q.rosto,'irisOE'))/2/(s.c.f*s.c.hvid/D(x))))-1,g:mean(us.map((x:any)=>x.q.rosto.pose.guinada-x.v.gui)),a:mean(us.map((x:any)=>x.q.rosto.pose.arfagem-x.v.arf)),
  pd:mean(us.map((x:any)=>((x.q.rosto.pupilaOE.x-x.q.rosto.pupilaOD.x)/(x.v.pupOE.x-x.v.pupOD.x)-1)*63)),bx:mean(us.map((x:any)=>(x.q.rosto.ponte.x-x.v.ponte.x)*D(x)/s.c.f)),id:s.c.id})}
console.log('sessões',L.length,'medidas',res['A web atual (íris)'].length,'sem medição',semMed,'rejeições(quadros)',rej);
for(const[n,e]of Object.entries(res)){const dp=e.map(x=>x.dp),dn=e.flatMap(x=>[x.od,x.oe]);const by=new Map<number,number[]>();e.forEach(x=>by.set(x.id,[...(by.get(x.id)??[]),x.dp]));const v=[...by.values()].filter(a=>a.length==2).map(a=>(a[0]-a[1])**2/2);
 // IC95 por pessoas (bootstrap)
 const ids=[...by.keys()];const boot=(fn:(z:E[])=>number)=>{const g=new Map<number,E[]>();e.forEach(x=>g.set(x.id,[...(g.get(x.id)??[]),x]));const o=[...Array(500)].map(()=>fn(ids.flatMap(()=>g.get(ids[Math.floor(R()*ids.length)])!))).sort((a,b)=>a-b);return`[${f(o[12],1)}–${f(o[487],1)}]`};
 console.log(n.padEnd(28),'| DP viés',f(mean(dp)),'σ',f(std(dp)),'EMA',f(mean(dp.map(Math.abs))),'±1:',f(pct(dp,1),0)+'%',boot(z=>pct(z.map(x=>x.dp),1)),'±2,5:',f(pct(dp,2.5),0)+'%','rep',v.length?f(Math.sqrt(mean(v))):'-','| DNP viés OD/OE',f(mean(e.map(x=>x.od))),f(mean(e.map(x=>x.oe))),'σ',f(std(dn)),'EMA',f(mean(dn.map(Math.abs))),'±0,5:',f(pct(dn,.5),0)+'%',boot(z=>pct(z.flatMap(x=>[x.od,x.oe]),.5)),'±1:',f(pct(dn,1),0)+'%','max',f(Math.max(...dp.map(Math.abs)),1))}
const A=res['A web atual (íris)'];for(const k of['alta','media','baixa']){const z=A.filter(x=>x.conf===k);if(z.length)console.log('confiança',k,z.length,'EMA DP',f(mean(z.map(x=>Math.abs(x.dp)))),'±1',f(pct(z.map(x=>x.dp),1),0)+'%')}
console.log('erro larg. íris % viés',f(100*mean(px.map(p=>p.ri)),1),'σ',f(100*std(px.map(p=>p.ri)),1),'| pose erro guinada viés',f(mean(px.map(p=>p.g))),'σ',f(std(px.map(p=>p.g))),'arfagem',f(mean(px.map(p=>p.a))),f(std(px.map(p=>p.a))),'| DP em px→mm viés',f(mean(px.map(p=>p.pd))),'σ',f(std(px.map(p=>p.pd))),'| ponte x mm viés',f(mean(px.map(p=>p.bx))),'σ',f(std(px.map(p=>p.bx))));
const grp=(nm:string,key:(c:any)=>any)=>{const m=new Map<any,number[]>();A.forEach((e,i)=>{const k=key(e.c);m.set(k,[...(m.get(k)??[]),i])});console.log(nm,[...m.entries()].sort((a,b)=>a[0]>b[0]?1:-1).map(([k,i])=>`${k}: n${i.length} íris ${f(100*mean(i.map(j=>px[j].ri)),1)}% DP ${f(mean(i.map(j=>A[j].dp)))}±${f(std(i.map(j=>A[j].dp)))} | sensorD DP ${f(mean(i.map(j=>res['D sensor 5mm/1°/1°'][j].dp)))}±${f(std(i.map(j=>res['D sensor 5mm/1°/1°'][j].dp)))}`).join('\n   '))};
grp('pele(R)',c=>c.pele[0]);grp('dist',c=>Math.round(c.dist/40)*40);grp('íris cor',c=>c.iris[2]);grp('pior caso px íris real',c=>Math.round(c.f*c.hvid/c.dist/6)*6);
if(process.argv[3]){for(const n of['A0 web antes da correção','A web atual (íris)','C sensor ideal']){console.log(n);for(const g of[-8,-6,-4,-2,0,2,4,6,8]){const z=res[n].filter(x=>x.c.gui===g);console.log('  gui',g,'n',z.length,'(errOD-errOE)/2 =',f(mean(z.map(x=>(x.od-x.oe)/2))),'±',f(std(z.map(x=>(x.od-x.oe)/2))),'| pose lida-real',f(mean(px.filter(p=>p.c.gui===g).map(p=>p.g))))}}}
