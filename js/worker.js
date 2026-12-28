// Two jobs off the main thread: path-traced light baking, and A* over the layered navigation grid.
import{sculpt,sculptHand,sculptHeli}from'./sculpt.js';
import{Solid,SKY,skyRad,NAVN,NAVC,HALF,LAYERS,STOREY,clamp}from'./core.js';
let W,alb,lampList,lampGrid=new Map(),nav,links,mode='';
let S,sunD=[0,0,0],job=0;
const o3=[0,0,0];
// candela distribution of a real shaded pendant lamp, sampled every 10 degrees from straight down (an IES-style profile)
const IES=[1,.99,.96,.91,.83,.70,.50,.28,.12,.06,.045,.04,.035,.03,.03,.025,.02,.02,.02];
export const ies=c=>{const a=Math.acos(clamp(c,-1,1))*18/Math.PI,i=Math.min(17,a|0);return IES[i]+(IES[i+1]-IES[i])*(a-i)};
function direct(x,y,z,nx,ny,nz,out,rnd){let r=0,g=0,b=0;
 if(S.sunCol[0]>.01&&rnd!==2){const c=nx*sunD[0]+ny*sunD[1]+nz*sunD[2];if(c>0&&!W.ray(x,y,z,sunD[0],sunD[1],sunD[2],220)){r+=S.sunCol[0]*c*.318;g+=S.sunCol[1]*c*.318;b+=S.sunCol[2]*c*.318}}
 const cl=lampGrid.get((x+256>>3)+(z+256>>3)*64);if(cl)for(const L of cl){let dx=L[0]+(Math.random()-.5)*.3-x,dy=L[1]-y,dz=L[2]+(Math.random()-.5)*.3-z;const d2=dx*dx+dy*dy+dz*dz;if(d2>L[6]*L[6])continue;const d=Math.sqrt(d2);dx/=d;dy/=d;dz/=d;const c=nx*dx+ny*dy+nz*dz;if(c<=0)continue;const e=ies(dy)*c/(d2+.12);if(e*L[3]<.0015)continue;if(W.ray(x,y,z,dx,dy,dz,d-.16))continue;r+=L[3]*e;g+=L[4]*e;b+=L[5]*e}
 out[0]=r;out[1]=g;out[2]=b}
const D=[0,0,0];
// irradiance/pi at one surface point: cosine-weighted rays, up to 3 bounces that pick up the colour of what they hit
function gather(x,y,z,nx,ny,nz,N,out,ps=0){let R=0,G=0,B=0;
 const s=nz>=0?1:-1,a=-1/(s+nz),bb=nx*ny*a,t1x=1+s*nx*nx*a,t1y=s*bb,t1z=-s*nx,t2x=bb,t2y=s+ny*ny*a,t2z=-ny;
 for(let i=0;i<N;i++){let ox=x,oy=y,oz=z,ux=nx,uy=ny,uz=nz,ax=t1x,ay=t1y,az=t1z,bx=t2x,by=t2y,bz=t2z,tr=1,tg=1,tb=1;
  for(let d=0;d<3;d++){const sq=i+ps*N+1,q=d?Math.random():(sq*.7548776662)%1,ph=6.2831853*(d?Math.random():(sq*.5698402910)%1),r=Math.sqrt(q),c=Math.sqrt(1-q),cx=r*Math.cos(ph),cy=r*Math.sin(ph);
   const dx=ax*cx+bx*cy+ux*c,dy=ay*cx+by*cy+uy*c,dz=az*cx+bz*cy+uz*c;const h=W.ray(ox,oy,oz,dx,dy,dz,90);
   if(!h){skyRad(S,dx,dy,dz,o3);R+=tr*o3[0];G+=tg*o3[1];B+=tb*o3[2];break}
   const k=h.id>=0?h.id*3:-1;tr*=k<0?.24:alb[k];tg*=k<0?.21:alb[k+1];tb*=k<0?.14:alb[k+2];ux=h.nx;uy=h.ny;uz=h.nz;ox+=dx*h.t+ux*.012;oy+=dy*h.t+uy*.012;oz+=dz*h.t+uz*.012;
   direct(ox,oy,oz,ux,uy,uz,D);R+=tr*D[0];G+=tg*D[1];B+=tb*D[2];
   if(tr+tg+tb<.12)break;const S2=uz>=0?1:-1,A=-1/(S2+uz),BB=ux*uy*A;ax=1+S2*ux*ux*A;ay=S2*BB;az=-S2*ux;bx=BB;by=S2+uy*uy*A;bz=-uy}}
 out[0]=R/N;out[1]=G/N;out[2]=B/N}
async function bake(m){const my=++job,{pos,nor,idx,rays,passes}=m,n=idx.length;const acc=new Float32Array(n*3),o=[0,0,0],lampOut=[0,0,0];S=SKY[m.sky];const l=Math.hypot(...S.sun);for(let i=0;i<3;i++)sunD[i]=S.sun[i]/l;lampList=S.lamp?m.lamps.map(L=>[L[0],L[1],L[2],L[3]*S.lamp,L[4]*S.lamp,L[5]*S.lamp,L[6]]):[];lampGrid=new Map();for(const L of lampList){const r=L[6],a=x=>Math.max(0,Math.min(63,x+256>>3));for(let j=a(L[2]-r);j<=a(L[2]+r);j++)for(let i=a(L[0]-r);i<=a(L[0]+r);i++){const k=i+j*64;(lampGrid.get(k)||lampGrid.set(k,[]).get(k)).push(L)}}
 for(let p=0;p<passes;p++){const B=2500;for(let s=0;s<n;s+=B){const e=Math.min(n,s+B),res=new Float32Array((e-s)*3);for(let q=s;q<e;q++){const i=q*3;gather(pos[i],pos[i+1],pos[i+2],nor[i],nor[i+1],nor[i+2],rays,o,p);
    // lamps light the surface itself through the bake too (soft shadows from an area source); the sun stays real-time
    direct(pos[i],pos[i+1],pos[i+2],nor[i],nor[i+1],nor[i+2],lampOut,2);acc[i]+=o[0]+lampOut[0];acc[i+1]+=o[1]+lampOut[1];acc[i+2]+=o[2]+lampOut[2];const f=1/(p+1),r=i-s*3;res[r]=acc[i]*f;res[r+1]=acc[i+1]*f;res[r+2]=acc[i+2]*f}
   postMessage({t:'gi',job:m.job,part:m.part,s,e,p,res,done:e>=n&&p===passes-1},[res.buffer]);await new Promise(r=>setTimeout(r));if(my!==job)return}}}
// ---- A* ----
let G,F,P,V,ver=0,heap,hn;
const NN=NAVN*NAVN;
function hpush(i){let c=hn++;while(c){const p=c-1>>1;if(F[heap[p]]<=F[i])break;heap[c]=heap[p];c=p}heap[c]=i}
function hpop(){const r=heap[0],l=heap[--hn];let c=0;for(;;){let k=2*c+1;if(k>=hn)break;if(k+1<hn&&F[heap[k+1]]<F[heap[k]])k++;if(F[heap[k]]>=F[l])break;heap[c]=heap[k];c=k}heap[c]=l;return r}
function snap(i){if(nav[i])return i;const L=(i/NN|0)*NN,x=(i-L)%NAVN,z=(i-L)/NAVN|0;for(let r=1;r<9;r++)for(let a=-r;a<=r;a++)for(const[u,v]of[[a,-r],[a,r],[-r,a],[r,a]]){const X=x+u,Z=z+v;if(X>0&&Z>0&&X<NAVN-1&&Z<NAVN-1&&nav[L+Z*NAVN+X])return L+Z*NAVN+X}return -1}
function line(a,b){const L=(a/NN|0)*NN;let x=(a-L)%NAVN+.5,z=((a-L)/NAVN|0)+.5;const X=(b-L)%NAVN+.5,Z=((b-L)/NAVN|0)+.5,n=Math.ceil(Math.max(Math.abs(X-x),Math.abs(Z-z))*2)||1,dx=(X-x)/n,dz=(Z-z)/n;for(let i=0;i<n;i++){x+=dx;z+=dz;if(nav[L+(z|0)*NAVN+(x|0)]!==1)return false}return true}
function path(a,b,avoid){a=snap(a);b=snap(b);if(a<0||b<0)return null;if(!G){G=new Float32Array(NN*LAYERS);F=new Float32Array(NN*LAYERS);P=new Int32Array(NN*LAYERS);V=new Uint16Array(NN*LAYERS);heap=new Int32Array(1<<21)}
 ver=(ver+1)&65535;if(!ver){V.fill(0);ver=1}hn=0;const bx=b%NN%NAVN,bz=(b%NN)/NAVN|0,bl=b/NN|0,h=i=>{const j=i%NN,x=Math.abs(j%NAVN-bx),z=Math.abs((j/NAVN|0)-bz);return(x+z-.586*Math.min(x,z))*1.02+Math.abs((i/NN|0)-bl)*8};
 V[a]=ver;G[a]=0;F[a]=h(a);P[a]=-1;hpush(a);let best=a,bh=1e9,c=0;const D8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[-1,1,1.414],[1,-1,1.414],[-1,-1,1.414]];
 while(hn){const i=hpop();if(i===b){best=b;break}if(++c>160000)break;const q=F[i]-G[i];if(q<bh){bh=q;best=i}const L=(i/NN|0)*NN,j=i-L,x=j%NAVN,z=j/NAVN|0;
  const go=(k,w)=>{const g=G[i]+w;if(V[k]===ver&&G[k]<=g+1e-4)return;V[k]=ver;G[k]=g;F[k]=g+h(k);P[k]=i;if(hn<heap.length-1)hpush(k)};
  if(x>0&&z>0&&x<NAVN-1&&z<NAVN-1)for(const[u,v,w]of D8){const k=i+u+v*NAVN;if(!nav[k])continue;if(u&&v&&(!nav[i+u]||!nav[i+v*NAVN]))continue;let cost=w*(nav[k]===2?1.8:1);if(avoid){const dx=x+u-avoid[0],dz=z+v-avoid[1],d=dx*dx+dz*dz;if(d<avoid[2])cost*=1+3.5*(1-d/avoid[2])}go(k,cost)}
  const lk=links.get(i);if(lk)for(const k of lk)go(k,12)}
 const raw=[];for(let i=best;i>=0;i=P[i])raw.push(i);raw.reverse();const out=[];let s=0;out.push(raw[0]);while(s<raw.length-1){let e=s+1;const L=raw[s]/NN|0;if((raw[e]/NN|0)===L){while(e+1<raw.length&&e-s<90&&(raw[e+1]/NN|0)===L&&line(raw[s],raw[e+1]))e++}out.push(raw[e]);s=e}
 return{p:out.map(i=>{const j=i%NN;return[(j%NAVN+.5)*NAVC-HALF,((j/NAVN|0)+.5)*NAVC-HALF,i/NN|0]}),full:best===b,len:G[best]*NAVC}}
onmessage=e=>{const m=e.data;if(m.t==='world'){W=new Solid(m.h,m.n,m.box,m.flag);alb=m.alb}else if(m.t==='flag'){W.flag[m.i]=m.v}else if(m.t==='nav'){nav=m.nav;links=new Map(m.links)}else if(m.t==='set'){for(const i of m.cells)nav[i]=m.v}else if(m.t==='bake')bake(m);else if(m.t==='sculpt'){const r=m.heli?sculptHeli(m.cell):m.hand?sculptHand(m.hand,m.cell):sculpt(m.kit,m.cell);postMessage({t:'mesh',id:m.id,r},[r.pos.buffer,r.nor.buffer,r.col.buffer,r.mid.buffer,r.si.buffer,r.sw.buffer,r.idx.buffer])}else if(m.t==='stop')job++;else if(m.t==='path')postMessage({t:'path',id:m.id,r:path(m.a,m.b,m.avoid)})};
postMessage({t:'up'});
