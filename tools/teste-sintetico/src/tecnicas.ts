// Quanto cada técnica melhora a medição no iPhone. Uso: node dados/tecnicas.cjs dados/iphone.jsonl [máx. de sessões] [σ da escala do mapa em mm]
import fs from 'fs';
import {medirQuadro} from '../../../apps/mobile/modules/medicao/src/nucleo/geometria';
import {ajustarLimbos} from '../../../apps/mobile/modules/medicao/src/nucleo/limbo';
import {criarSessao} from '../../../apps/mobile/modules/medicao/src/nucleo/sessao';
import {agregar} from '../../../apps/mobile/modules/medicao/src/nucleo/agregacao';
import {PARAMETROS_PADRAO as P} from '../../../apps/mobile/modules/medicao/src/nucleo/parametros';
const ppl=JSON.parse(fs.readFileSync('dados/www/people.json','utf8'));
let sd=11;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};const G=()=>Math.sqrt(-2*Math.log(R()))*Math.cos(6.28318*R());
const mean=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length,std=(a:number[])=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))},pc=(a:number[],t:number)=>(100*a.filter(x=>Math.abs(x)<=t+1e-9).length/a.length).toFixed(0)+'%',f=(x:number,k=2)=>x.toFixed(k);
const SZ=+(process.argv[4]??2); // erro de escala do mapa, constante na sessão
/** Ruído do TrueDepth: σ ponto a ponto de Beltrán et al. (2025), correlacionado em ~3 px, mais erro de escala e uma leve torção fixos na sessão. O olho não tem leitura. */
function sensor(o:any,x:any,s:any,e:any){const z=new Uint16Array(new Uint8Array(Buffer.from(o.b64,'base64')).buffer),l=o.largura,a=o.altura,k=o.larguraTotal/s.c.l;
 const gl=Math.ceil(l/3)+2,ga=Math.ceil(a/3)+2,g=Float32Array.from({length:gl*ga},()=>G()*1.5);const mm=new Float32Array(l*a);
 const olhos=[x.v.pupOD,x.v.pupOE].map((p:any)=>({u:p.x*k-o.x,v:p.y*k-o.y,r:6.5*s.c.f*k/p.z}));
 for(let j=0;j<a;j++)for(let i=0;i<l;i++){const d=z[j*l+i]/50;if(!d||olhos.some(p=>Math.hypot(i+.5-p.u,(j+.5-p.v)*1.3)<p.r)||R()<.03)continue;
  const u=i/3,v=j/3,iu=u|0,iv=v|0,fu=u-iu,fv=v-iv;const n=(g[iv*gl+iu]*(1-fu)+g[iv*gl+iu+1]*fu)*(1-fv)+(g[(iv+1)*gl+iu]*(1-fu)+g[(iv+1)*gl+iu+1]*fu)*fv;
  mm[j*l+i]=d*(1+e.z/400)+(.211+2.607e-6*d*d)*n+e.tx*(i/l-.5)+e.ty*(j/a-.5)}
 return{x:o.x,y:o.y,largura:l,altura:a,mm,intrinsecos:{fx:s.c.f*k,fy:s.c.f*k,cx:o.larguraTotal/2,cy:o.alturaTotal/2}}}
const rec=(o:any)=>({...o,pixels:Buffer.from(o.b64,'base64')});const diam=(q:any,e:string)=>{const p=q[e];return Math.max(...p.map((a:any)=>a.x))-Math.min(...p.map((a:any)=>a.x))};
type E={dp:number,od:number,oe:number,odD:number,c:any,id:number,g:number};const res:Record<string,E[]>={};const semResultado:Record<string,number>={};
const L=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').slice(0,+(process.argv[3]??1e9)).flatMap(l=>{try{return[JSON.parse(l)]}catch{return[]}});
const zerr:number[]=[];const conf:Record<string,number[]>={};
// A sessão do app, com os 8 quadros da bancada no lugar de 30.
const PS={...P,preparoMs:0,quadrosAlvo:8,quadrosMinimos:3};
for(const s of L){const t=ppl[s.c.id];const e={z:G()*SZ,tx:G()*.7,ty:G()*.7},ar={z:G()*5,g:G(),a:G()};const u=t.oe.map((v:number,i:number)=>(v-t.od[i])/t.dp);
 const dnpEm=(p:number[])=>p.reduce((q:number,v:number,i:number)=>q+(v-(t.od[i]-(i==2?s.c.rcor-10:0)))*u[i],0);const apoio=(dnpEm(t.dorso[0])+dnpEm(t.dorso[1]))/2; // meio entre o começo do nariz e 10 mm abaixo
 const br:Record<string,any[]>={};const sessao=criarSessao(PS);const add=(n:string,m:any)=>{(br[n]??=[]);if(m)br[n].push(m)};
 for(const x of s.r){if(!x.rec?.prof)continue;const q=structuredClone(x.q),r=q.rosto;q.intrinsecos.fx=q.intrinsecos.fy=s.c.f;const pose={guinada:x.v.gui+ar.g,arfagem:x.v.arf+ar.a,rolagem:r.pose.rolagem};r.pose=pose;
  const z=(p:any)=>({x:0,y:0,z:p.z+P.centroOlhoAPupilaMm+ar.z});q.profundidade={olhoOD:z(x.v.pupOD),olhoOE:z(x.v.pupOE)};q.mapa=sensor(x.rec.prof,x,s,e);
  add('íris (MediaPipe)',medirQuadro(q,'iris',P));add('ARKit + MediaPipe, rot. 10',medirQuadro(q,'profundidade',{...P,pupilaAoCentroRotacaoMm:10}));add('ARKit + MediaPipe',medirQuadro(q,'profundidade',P));add('mapa + MediaPipe',medirQuadro(q,'mapa',P));sessao.adicionar({...q,recortes:{od:rec(x.rec.od),oe:rec(x.rec.oe)}});
  const j=ajustarLimbos({od:rec(x.rec.od),oe:rec(x.rec.oe)},{od:{centro:r.pupilaOD,raio:diam(r,'irisOD')/2},oe:{centro:r.pupilaOE,raio:diam(r,'irisOE')/2}});if(!j)continue;
  const q2={...q,rosto:{...r,pupilaOD:j.od.centro,pupilaOE:j.oe.centro}};for(const[k,a]of[['irisOD',j.od],['irisOE',j.oe]]as any)q2.rosto[k]=[{x:a.centro.x+a.raio,y:a.centro.y},{x:a.centro.x,y:a.centro.y+a.raio},{x:a.centro.x-a.raio,y:a.centro.y},{x:a.centro.x,y:a.centro.y-a.raio}];
  add('íris (limbo)',medirQuadro(q2,'iris',P));add('ARKit + limbo',medirQuadro(q2,'profundidade',P));const m=medirQuadro(q2,'mapa',P);add('mapa + limbo',m);
  add('mapa sem ruído + limbo',medirQuadro({...q2,mapa:sensorLimpo(x.rec.prof,s)},'mapa',P));
  if(m)zerr.push(m.distancia-(x.v.pupOD.z+x.v.pupOE.z)/2-e.z);}
 const push=(n:string,a:any)=>(res[n]??=[]).push({dp:a.dp/10-t.dp,od:a.dnpOD/10-apoio,oe:a.dnpOE/10-(t.dp-apoio),odD:a.dnpOD/10-t.dnpOD,c:s.c,id:s.c.id,g:s.c.gui});
 const fim=sessao.resultado().mapa;(conf[fim?.confianca??'nenhuma (pose recusada)']??=[]).push(fim?fim.dp/10-t.dp:NaN);if(fim&&fim.confianca!=='baixa'){push('SESSÃO DO APP (mapa)',fim);const antes=agregar(br['ARKit + MediaPipe, rot. 10'],'profundidade',P);if(antes)push('  antes, mesmas sessões',antes)}
 for(const[n,ms]of Object.entries(br)){const a=ms.length>=3?agregar(ms,'mapa',P):null;if(!a){semResultado[n]=(semResultado[n]??0)+1;continue}push(n,a)}}
function sensorLimpo(o:any,s:any){const z=new Uint16Array(new Uint8Array(Buffer.from(o.b64,'base64')).buffer),k=o.larguraTotal/s.c.l;return{x:o.x,y:o.y,largura:o.largura,altura:o.altura,mm:Float32Array.from(z,v=>v/50),intrinsecos:{fx:s.c.f*k,fy:s.c.f*k,cx:o.larguraTotal/2,cy:o.alturaTotal/2}}}
console.log('sessões',L.length,'| erro da profundidade da pupila pelo mapa (mm), fora a escala:',f(mean(zerr)),'±',f(std(zerr)));
const ids=[...new Set(L.map(s=>s.c.id))];
for(const[n,e]of Object.entries(res)){const dp=e.map(x=>x.dp),dn=e.flatMap(x=>[x.od,x.oe]),dN=e.map(x=>x.odD);const by=new Map<number,number[]>();e.forEach(x=>by.set(x.id,[...(by.get(x.id)??[]),x.dp]));const v=[...by.values()].filter(a=>a.length==2).map(a=>(a[0]-a[1])**2/2);
 console.log(n.padEnd(27),`n${e.length}`.padEnd(5),`| DP viés ${f(mean(dp))} σ ${f(std(dp))} EMA ${f(mean(dp.map(Math.abs)))} ±1 ${pc(dp,1)} máx ${f(Math.max(...dp.map(Math.abs)),1)} rep ${v.length?f(Math.sqrt(mean(v))):'-'} | DNP viés OD ${f(mean(e.map(x=>x.od)))} σ ${f(std(dn))} EMA ${f(mean(dn.map(Math.abs)))} ±0,5 ${pc(dn,.5)} ±0,75 ${pc(dn,.75)} ±1 ${pc(dn,1)} | DNP pela ponte: viés ${f(mean(dN))} σ ${f(std(dN))}`)}
console.log('sem resultado',semResultado);
for(const[k,d]of Object.entries(conf))console.log(`sessão do app, confiança ${k}: ${d.length} (${pc(d.map(()=>0).concat(Array(L.length-d.length).fill(9)),1)}) DP ±1 ${pc(d,1)} máx ${f(Math.max(...d.map(Math.abs)),1)}`);
const M=res['SESSÃO DO APP (mapa)'];for(const[a,b]of[[-9,-3],[-3,0],[0,3],[3,9]]){const z=M.filter(x=>x.g>=a&&x.g<b);console.log(`sessão do app, guinada ${a}..${b}: n${z.length} (OD−OE)/2 ${f(mean(z.map(x=>(x.od-x.oe)/2)))}±${f(std(z.map(x=>(x.od-x.oe)/2)))}`)}
