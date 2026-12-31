const fs=require('fs');let s=+process.argv[4]||42;const R=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const U=(a,b)=>a+(b-a)*R(),G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(2*Math.PI*R()),E=a=>a[Math.floor(R()*a.length)],cl=(x,m)=>Math.max(-m,Math.min(m,x));
const peles=[[.80,.55,.43],[.72,.46,.34],[.58,.35,.24],[.42,.24,.15],[.27,.15,.09],[.15,.08,.05]],iris=[[.10,.045,.02],[.16,.08,.035],[.18,.17,.08],[.14,.24,.33]];
exports.pessoa=id=>({id,hvid:11.7+cl(G(),2.6)*.5,pele:E(peles),iris:E(iris),cabelo:E([[.02,.015,.012],[.07,.04,.02],[.22,.13,.06]])});
exports.cena=(o={})=>{const diag=U(68,82)*Math.PI/180;return{f:Math.hypot(1080,1920)/2/Math.tan(diag/2),gui:cl(G()*3,7.5),arf:cl(G()*5,14),rol:cl(G()*2,7),dist:U(320,480),dx:G()*8,dy:G()*10,alvoX:G()*5,alvoY:U(-60,0),luz:[U(-1,1),U(-.2,1),U(.4,1.2)],key:U(.4,.9),amb:U(.25,.6),tom:E([[1,1,1],[1,.88,.72],[.9,.96,1]]),pup:U(1.3,2.8),fundo:[U(.2,.8),U(.2,.8),U(.2,.8)],blur:U(.3,1.4),ruido:U(.03,.18),...o}};
// Câmera frontal do iPhone pelo ARKit (4:3), com cílios, pálpebra caída e centro de rotação variável (15,3 ± 1,5 mm do ápice).
// DIST=375,425 muda a distância das pupilas (mm); o padrão é a faixa que o app aceita.
const DIST=(process.env.DIST||'275,325').split(',').map(Number);
exports.iphone=()=>({...exports.cena({f:U(1000,1340),dist:U(...DIST)}),l:1080,a:1440,prof:1,cilios:1,fecho:U(0,.35)});
if(require.main===module){const [,,tipo,arq]=process.argv;const P=[];let k=0;
 if(tipo==='demo')for(let i=0;i<8;i++)P.push({k:k++,...exports.pessoa(i*3),...exports.cena()});
 if(tipo==='pop')for(let i=0;i<240;i++){const p=exports.pessoa(i);for(let r=0;r<2;r++)P.push({k:k++,rep:r,...p,...exports.cena()})}
 // Pessoas de [início] a [início + n): com 240 em diante, são rostos que não serviram para ajustar nenhuma constante.
 const ids=n=>Array.from({length:+process.argv[5]||n},(_,i)=>(+process.argv[6]||0)+i),doIphone=i=>({...exports.pessoa(i),rcor:11.7+cl(G(),2.5)*1.5});
 if(tipo==='iphone')for(const i of ids(240)){const p=doIphone(i);for(let r=0;r<2;r++)P.push({k:k++,rep:r,...p,...exports.iphone()})}
 // Condições ruins: pálpebra bem mais fechada, luz lateral forte ou fraca, mais desfoque e ruído.
 if(tipo==='estresse')for(const i of ids(240))P.push({k:k++,...doIphone(i),...exports.iphone(),fecho:U(.3,.6),luz:[E([-1,1])*U(.8,1.5),U(-.1,.6),U(.1,.6)],key:U(.5,1.1),amb:U(.1,.25),blur:U(1,2.2),ruido:U(.12,.3)});
 // Rosto de um lado ao outro da imagem, para conferir se o mapa e a imagem estão alinhados. Cada pessoa vira a cabeça para
 // acompanhar o celular um tanto diferente: de nada (0) até o ângulo todo (1).
 if(tipo==='lado')for(const i of ids(24)){const p=doIphone(i),segue=U(0,1);for(const dx of [-60,-40,-20,0,20,40,60])P.push({k:k++,...p,...exports.iphone(),fecho:0,dist:U(370,430),dx,gui:-segue*Math.atan2(dx,400)*180/Math.PI+G(),arf:G()*2,rol:G()})}
 if(tipo==='gui')for(let i=1;i<=24;i++){const p=exports.pessoa(i);for(const g of [-8,-6,-4,-2,0,2,4,6,8])P.push({k:k++,...p,hvid:11.7,...exports.cena({gui:g,arf:0,rol:0,dist:400})})}
 fs.writeFileSync(arq,JSON.stringify(P));console.log(P.length)}
