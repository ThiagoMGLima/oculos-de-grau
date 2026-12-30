import * as T from 'three';
import { montarQuadro } from '../../../apps/mobile/modules/medicao/src/web/quadro-web';
const W=1080,H=1920; const w=window as any;
const gl=document.createElement('canvas'); const r=new T.WebGLRenderer({canvas:gl,antialias:true,preserveDrawingBuffer:true}); r.setPixelRatio(1); r.setSize(W,H,false); r.outputColorSpace=T.LinearSRGBColorSpace;
const out=document.createElement('canvas'); out.width=W;out.height=H; const cx=out.getContext('2d',{willReadFrequently:true})!;
const am=document.createElement('canvas'); am.width=am.height=24; const ca=am.getContext('2d',{willReadFrequently:true})!;
const tile=document.createElement('canvas'); tile.width=tile.height=512; {const c=tile.getContext('2d')!;const d=c.createImageData(512,512);for(let i=0;i<d.data.length;i+=4){const g=128+(Math.sqrt(-2*Math.log(Math.random()+1e-9))*Math.cos(6.283*Math.random()))*50;d.data[i]=d.data[i+1]=d.data[i+2]=g;d.data[i+3]=255}c.putImageData(d,0,0)}
const buf=async(u:string)=>(await fetch(u)).arrayBuffer();
const V=`attribute vec4 at; attribute vec3 rest; varying vec4 vA; varying vec3 vN,vP,vR; void main(){vA=at;vR=rest;vN=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*p;}`;
const Fr=`precision highp float; varying vec4 vA; varying vec3 vN,vP,vR; uniform vec3 pele,cabelo,cor,luz,luzCor,amb,rc[2],alvo; uniform float hvid,pup;
float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.72)))*43758.5);} float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=0.;for(int k=0;k<8;k++){vec3 o=vec3(float(k&1),float((k>>1)&1),float((k>>2)&1));vec3 m=mix(1.-f,f,o);a+=m.x*m.y*m.z*h(i+o);}return a;}
void main(){vec3 N=normalize(vN); vec3 v=normalize(-vP); if(dot(N,v)<0.)N=-N; vec3 c; float sp=0.; 
 if(vA.x>.5&&vA.x<1.5){ c=vec3(.80,.76,.74); vec3 q=vP.x<(rc[0].x+rc[1].x)*.5?rc[0]:rc[1]; vec3 g=normalize(alvo-q); vec3 pl=q+g*10.; vec3 d=normalize(vP); float t=dot(pl,g)/dot(d,g); vec3 e=d*t-pl; float R=length(e); float a=atan(e.y,e.x);
   vec3 ir=cor*(.65+.7*ns(vec3(a*9.,R*.8,3.)))*(.8+.35*smoothstep(1.5,4.5,R)); ir*=1.-.55*smoothstep(hvid*.5-1.,hvid*.5,R); ir=mix(vec3(.015),ir,smoothstep(pup-.15,pup+.15,R)); c=mix(ir,c,smoothstep(hvid*.5-.3,hvid*.5+.3,R));
   vec3 n2=normalize(vP-(q+g*3.)); sp=1.6*pow(max(dot(reflect(-luz,n2),v),0.),500.); N=normalize(mix(N,n2,.5));}
 else if(vA.x>1.5&&vA.x<2.5)c=vec3(.03,.02,.02);
 else if(vA.x>3.5)c=pele*vec3(.75,.45,.42);
 else {c=pele*(.88+.16*ns(vR*.35)+.12*ns(vR*2.)); c=mix(c,c*vec3(.95,.62,.62),vA.z); c=mix(c,cabelo,clamp(vA.y*(.55+.7*ns(vec3(vR.x*1.5,vR.y*3.,1.))),0.,1.)); c=mix(c,cabelo*(.7+.6*ns(vR*vec3(3.,.4,3.))),vA.w); sp=.10*pow(max(dot(N,normalize(luz+v)),0.),22.)*(1.-vA.w);}
 float l=max((dot(N,luz)+.25)/1.25,0.); vec3 o=c*(amb*(.75+.25*N.y)+luzCor*l)+sp*luzCor; gl_FragColor=vec4(pow(clamp(o,0.,1.),vec3(1./2.2)),1.);}`;
const mat=new T.ShaderMaterial({vertexShader:V,fragmentShader:Fr,side:T.DoubleSide,uniforms:{pele:{value:new T.Vector3()},cabelo:{value:new T.Vector3()},cor:{value:new T.Vector3()},luz:{value:new T.Vector3()},luzCor:{value:new T.Vector3()},amb:{value:new T.Vector3()},rc:{value:[new T.Vector3(),new T.Vector3()]},alvo:{value:new T.Vector3()},hvid:{value:11.7},pup:{value:1.8}}});
const sc=new T.Scene(); const g=new T.BufferGeometry(); const mesh=new T.Mesh(g,mat); mesh.frustumCulled=false; mesh.matrixAutoUpdate=false; sc.add(mesh);
let ppl:any[],lm:any,t0=0,atual=-1;
w.init=async()=>{ g.setIndex(new T.BufferAttribute(new Uint16Array(await buf('/tri.bin')),1)); g.setAttribute('at',new T.BufferAttribute(new Float32Array(await buf('/attr.bin')),4)); g.setAttribute('rest',new T.BufferAttribute(new Float32Array(await buf('/rest.bin')),3)); ppl=await(await fetch('/people.json')).json();
 const m=await import('/mp/vision_bundle.mjs' as any); const fs=await m.FilesetResolver.forVisionTasks('/mp/wasm');
 lm=await m.FaceLandmarker.createFromOptions(fs,{baseOptions:{modelAssetPath:'/mp/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true}); };
const G=()=>Math.sqrt(-2*Math.log(Math.random()+1e-12))*Math.cos(2*Math.PI*Math.random());
const M=(c:any,j:any)=>{const rad=Math.PI/180;const p=ppl[c.id]; 
 // contrato: guinada + = direita da imagem, arfagem + = baixo, rolagem + = OE mais baixo
 const R=new T.Matrix4().makeRotationZ(-(c.rol+j[2])*rad).multiply(new T.Matrix4().makeRotationY((c.gui+j[0])*rad)).multiply(new T.Matrix4().makeRotationX((c.arf+j[1])*rad));
 const meio=[0,1,2].map(i=>(p.od[i]+p.oe[i])/2); const z=-(c.dist+10+j[3]);
 return new T.Matrix4().makeTranslation(c.dx+j[4],c.dy+j[5],z).multiply(R).multiply(new T.Matrix4().makeTranslation(-meio[0],-meio[1],-meio[2])); };
w.sessao=async(c:any,nf:number,foto=false)=>{ if(atual!==c.id){const P=new Float32Array(await buf(`/people/${c.id}.bin`)); g.setAttribute('position',new T.BufferAttribute(P,3)); g.computeVertexNormals(); atual=c.id;}
 const u=mat.uniforms; u.pele.value.set(...c.pele);u.cabelo.value.set(...c.cabelo);u.cor.value.set(...c.iris);u.luz.value.set(...c.luz).normalize();u.luzCor.value.setScalar(c.key).multiply(new T.Vector3(...c.tom));u.amb.value.setScalar(c.amb);u.hvid.value=c.hvid;u.pup.value=c.pup; u.alvo.value.set(c.alvoX,c.alvoY,0); sc.background=new T.Color(...c.fundo);
 const pr=new T.PerspectiveCamera(2*Math.atan(H/2/c.f)*180/Math.PI,W/H,50,3000); pr.updateProjectionMatrix(); const p=ppl[c.id]; const res=[]; t0+=5000;
 for(let i=0;i<nf;i++){ const j=[G()*.3,G()*.3,G()*.2,G()*1.5,G()*.7,G()*.7]; const m=M(c,j); mesh.matrix.copy(m); mesh.matrixWorld.copy(m);
  const X=(a:number[])=>new T.Vector3(...a as [number,number,number]).applyMatrix4(m); const od=X(p.od),oe=X(p.oe),b=X(p.ponte); u.rc.value=[od,oe];
  r.render(sc,pr); cx.globalCompositeOperation='source-over'; cx.globalAlpha=1; cx.filter=`blur(${c.blur}px)`; cx.drawImage(gl,0,0); cx.filter='none'; cx.globalCompositeOperation='overlay'; cx.globalAlpha=c.ruido; const ox=Math.random()*512|0,oy=Math.random()*512|0; for(let y=-oy;y<H;y+=512)for(let x=-ox;x<W;x+=512)cx.drawImage(tile,x,y); cx.globalAlpha=1; cx.globalCompositeOperation='source-over';
  ca.drawImage(out,0,0,24,24); const d=ca.getImageData(0,0,24,24).data; let L=0; for(let k=0;k<d.length;k+=4)L+=.2126*d[k]+.7152*d[k+1]+.0722*d[k+2]; L/=d.length/4*255;
  t0+=66; const saida=lm.detectForVideo(out,t0); const q:any=montarQuadro({t:i*200,largura:W,altura:H,luminancia:L,saida:saida.faceLandmarks.length?saida:null});
  const k=(v:any)=>({x:v.x,y:-v.y,z:-v.z}); const N0=new T.Vector3(0,0,1).transformDirection(m); const gr=180/Math.PI;
  const proj=(rcv:any)=>{const s=new T.Vector3(c.alvoX,c.alvoY,0).sub(rcv).normalize().multiplyScalar(10).add(rcv);return{x:W/2+c.f*s.x/-s.z,y:H/2-c.f*s.y/-s.z,z:-s.z}};
  res.push({q,v:{od:k(od),oe:k(oe),pupOD:proj(od),pupOE:proj(oe),ponte:{x:W/2+c.f*b.x/-b.z,y:H/2-c.f*b.y/-b.z},gui:Math.atan2(N0.x,N0.z)*gr,arf:Math.atan2(-N0.y,N0.z)*gr}}); }
 return {res,foto:foto?out.toDataURL('image/jpeg',.9):undefined}; };
w.pronto=true;
