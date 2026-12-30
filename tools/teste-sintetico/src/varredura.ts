import fs from 'fs';
import {medirQuadro as novo} from '../../../apps/mobile/modules/medicao/src/nucleo/geometria';
import {agregar} from '../../../apps/mobile/modules/medicao/src/nucleo/agregacao';
import {PARAMETROS_PADRAO} from '../../../apps/mobile/modules/medicao/src/nucleo/parametros';
const P={...PARAMETROS_PADRAO,pupilaAoCentroRotacaoMm:10}; // o do plano pop
const ppl=JSON.parse(fs.readFileSync('dados/www/people.json','utf8'));let sd=5;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};const G=()=>Math.sqrt(-2*Math.log(R()))*Math.cos(6.28318*R());
const L=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(l=>JSON.parse(l)).filter(s=>s.r.slice(8).every((x:any)=>x.q.rosto));
const mean=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;const std=(a:number[])=>Math.sqrt(mean(a.map(x=>(x-mean(a))**2)));const pc=(a:number[],t:number)=>(100*a.filter(x=>Math.abs(x)<=t).length/a.length).toFixed(0)+'%';
function braco(perf:boolean,sz:number,sa:number,rep=4){const d:number[]=[],n:number[]=[];for(const s of L)for(let r=0;r<rep;r++){const t=ppl[s.c.id],ez=G()*sz,eg=G()*sa,ea=G()*sa;
 const a=agregar(s.r.slice(8).map((x:any)=>{const q=structuredClone(x.q);const o=q.rosto;q.intrinsecos.fx=q.intrinsecos.fy=s.c.f;o.pose.guinada=x.v.gui+eg;o.pose.arfagem=x.v.arf+ea;if(perf){o.pupilaOD=x.v.pupOD;o.pupilaOE=x.v.pupOE;o.ponte=x.v.ponte}
 q.profundidade={olhoOD:{...x.v.pupOD,z:x.v.pupOD.z+8.5+ez},olhoOE:{...x.v.pupOE,z:x.v.pupOE.z+8.5+ez}};return novo(q,'profundidade',P)!}),'profundidade',P)!;d.push(a.dp/10-t.dp);n.push(a.dnpOD/10-t.dnpOD,a.dnpOE/10-t.dnpOE)}
 return`DP viés ${mean(d).toFixed(2)} σ ${std(d).toFixed(2)} ±1: ${pc(d,1)} | DNP viés ${mean(n).toFixed(2)} σ ${std(n).toFixed(2)} ±0,5: ${pc(n,.5)} ±1: ${pc(n,1)}`}
console.log('PROVA pontos perfeitos      ',braco(true,0,0,1));
for(const z of[0,2,5,10])for(const a of[0,.5,1,2])console.log(`sensor σprof ${z}mm σâng ${a}°`.padEnd(28),braco(false,z,a));
