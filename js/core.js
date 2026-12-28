// Shared by the page and its workers: maths, noise, the world grid, ray queries. No three.js in here.
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t, sm=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
export const damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt);
export function RNG(s){s=(s*2654435761)>>>0||1;const f=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
 f.r=(a,b)=>a+(b-a)*f();f.i=(a,b)=>Math.floor(a+(b-a+1)*f());f.pick=a=>a[Math.floor(f()*a.length)];f.g=()=>Math.sqrt(-2*Math.log(1-f()))*Math.cos(6.2831853*f());return f}
const h2=(x,y)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
export function noise2(x,y){const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return lerp(lerp(h2(i,j),h2(i+1,j),u),lerp(h2(i,j+1),h2(i+1,j+1),u),v)}
export function fbm(x,y,o=5){let s=0,a=.5;for(let i=0;i<o;i++){s+=a*noise2(x,y);const t=x*1.6-y*1.2;y=x*1.2+y*1.6;x=t;a*=.5}return s}

export const SIZE=512,HALF=256,STOREY=3.1,NAVC=.5,NAVN=SIZE/NAVC,LAYERS=5;

// ---------- The world as rays and bodies see it: a heightfield plus axis-aligned boxes in a hash grid ----------
const CS=4,GN=SIZE/CS;
export class Solid{
 constructor(h,n,box,flag){this.h=h;this.n=n;this.b=box;this.flag=flag;this.build()} // h: (SIZE+1)^2 heights, box: 6 floats min xyz max xyz, flag bits: 1 body, 2 shot/light, 4 floor, 8 glass, 16 thin
 build(){const cnt=new Uint32Array(GN*GN+1),b=this.b;const each=(f)=>{for(let i=0;i<this.n;i++){const o=i*6;const x0=clamp((b[o]+HALF)/CS|0,0,GN-1),x1=clamp((b[o+3]+HALF)/CS|0,0,GN-1),z0=clamp((b[o+2]+HALF)/CS|0,0,GN-1),z1=clamp((b[o+5]+HALF)/CS|0,0,GN-1);for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)f(z*GN+x,i)}};
  each(c=>cnt[c+1]++);for(let i=0;i<GN*GN;i++)cnt[i+1]+=cnt[i];const at=cnt.slice(),it=new Uint32Array(cnt[GN*GN]);each((c,i)=>it[at[c]++]=i);this.cs=cnt;this.it=it;this.stamp=new Uint32Array(this.n);this.tick=0;
  this.top=new Float32Array(GN*GN).fill(-99);each((c,i)=>{if(b[i*6+4]>this.top[c])this.top[c]=b[i*6+4]})}
 height(x,z){x=clamp(x+HALF,0,SIZE-.001);z=clamp(z+HALF,0,SIZE-.001);const i=x|0,j=z|0,u=x-i,v=z-j,h=this.h,o=j*(SIZE+1)+i;const a=h[o],b=h[o+1],c=h[o+SIZE+1],d=h[o+SIZE+2];return u+v<1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v)}
 normal(x,z,out){const e=.6,a=this.height(x-e,z)-this.height(x+e,z),b=this.height(x,z-e)-this.height(x,z+e),l=1/Math.hypot(a,2*e,b);out[0]=a*l;out[1]=2*e*l;out[2]=b*l;return out}
 // nearest hit along a ray; mask picks box flags, skip ignores one box. Result in this.hit
 ray(ox,oy,oz,dx,dy,dz,max,mask=2,skip=-1,terrain=true){
  const b=this.b,H=this.hit||(this.hit={t:0,id:-1,nx:0,ny:0,nz:0});let best=max,id=-1,ax=0,sg=1;const ix=1/(dx||1e-9),iy=1/(dy||1e-9),iz=1/(dz||1e-9);
  const tk=++this.tick,st=this.stamp;let cx=Math.floor((ox+HALF)/CS),cz=Math.floor((oz+HALF)/CS);const sx=dx>0?1:-1,sz=dz>0?1:-1;let tx=((cx+(dx>0?1:0))*CS-HALF-ox)*ix,tz=((cz+(dz>0?1:0))*CS-HALF-oz)*iz;const ddx=Math.abs(CS*ix),ddz=Math.abs(CS*iz);let t0=0;
  for(let g=0;g<400;g++){const t1=Math.min(tx,tz,best);
   if(cx>=0&&cz>=0&&cx<GN&&cz<GN){const c=cz*GN+cx;const ylo=Math.min(oy+dy*t0,oy+dy*t1);if(ylo<=this.top[c]){for(let k=this.cs[c],e=this.cs[c+1];k<e;k++){const i=this.it[k];if(st[i]===tk)continue;st[i]=tk;if(!(this.flag[i]&mask)||i===skip)continue;const o=i*6;
     let a=(b[o]-ox)*ix,d=(b[o+3]-ox)*ix,n,m,A=0;if(a>d){n=a;a=d;d=n}n=(b[o+1]-oy)*iy;m=(b[o+4]-oy)*iy;if(n>m){const q=n;n=m;m=q}if(n>a){a=n;A=1}if(m<d)d=m;if(a>d)continue;n=(b[o+2]-oz)*iz;m=(b[o+5]-oz)*iz;if(n>m){const q=n;n=m;m=q}if(n>a){a=n;A=2}if(m<d)d=m;
     if(a<=d&&a>1e-5&&a<best){best=a;id=i;ax=A}}}}
   if(t1>=best||(cx<0&&sx<0)||(cz<0&&sz<0)||(cx>=GN&&sx>0)||(cz>=GN&&sz>0))break;if(tx<tz){t0=tx;cx+=sx;tx+=ddx}else{t0=tz;cz+=sz;tz+=ddz}}
  if(terrain&&(dy<0||oy<34)){let t=0,py=oy-this.height(ox,oz),p=0;if(py<0){best=0;id=-2}else{const lim=best;let s=.5;while(t<lim){t=Math.min(t+s,lim);const x=ox+dx*t,z=oz+dz*t,y=oy+dy*t;if(y>60&&dy>=0)break;const q=y-this.height(x,z);if(q<0){let lo=p,hi=t;for(let k=0;k<9;k++){const m=(lo+hi)/2;(oy+dy*m-this.height(ox+dx*m,oz+dz*m)<0)?hi=m:lo=m}best=lo;id=-2;break}p=t;s=clamp(q*.6,.4,4+t*.03)}}}
  if(id===-1)return null;H.t=best;H.id=id;H.nx=H.ny=H.nz=0;if(id>=0){sg=(ax===0?dx:ax===1?dy:dz)>0?-1:1;if(ax===0)H.nx=sg;else if(ax===1)H.ny=sg;else H.nz=sg}else{const n=this.normal(ox+dx*best,oz+dz*best,_n);H.nx=n[0];H.ny=n[1];H.nz=n[2]}return H}
 // is the straight line between two points clear?
 clear(ax,ay,az,bx,by,bz,mask=2){let dx=bx-ax,dy=by-ay,dz=bz-az;const l=Math.hypot(dx,dy,dz)||1e-6;return !this.ray(ax,ay,az,dx/l,dy/l,dz/l,l-.02,mask)}
 near(x,z,r,f){const x0=clamp((x-r+HALF)/CS|0,0,GN-1),x1=clamp((x+r+HALF)/CS|0,0,GN-1),z0=clamp((z-r+HALF)/CS|0,0,GN-1),z1=clamp((z+r+HALF)/CS|0,0,GN-1);const tk=++this.tick;for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){const c=j*GN+i;for(let k=this.cs[c],e=this.cs[c+1];k<e;k++){const q=this.it[k];if(this.stamp[q]===tk)continue;this.stamp[q]=tk;f(q,q*6)}}}
 // highest surface a foot at height y can stand on
 ground(x,z,y,r=.22,step=.45){let g=this.height(x,z);const b=this.b;this.near(x,z,r,(i,o)=>{if(!(this.flag[i]&1))return;const t=b[o+4];if(t<=y+step&&t>g&&x>b[o]-r&&x<b[o+3]+r&&z>b[o+2]-r&&z<b[o+5]+r)g=t});return g}
 ceil(x,z,y,r=.22){let c=1e9;const b=this.b;this.near(x,z,r,(i,o)=>{if(!(this.flag[i]&1))return;const t=b[o+1];if(t>=y&&t<c&&x>b[o]-r&&x<b[o+3]+r&&z>b[o+2]-r&&z<b[o+5]+r)c=t});return c}
 // push an upright cylinder out of walls
 push(p,r,y0,y1){const b=this.b;let hit=false;for(let it=0;it<3;it++){let any=false;this.near(p.x,p.z,r,(i,o)=>{if(!(this.flag[i]&1)||b[o+1]>=y1||b[o+4]<=y0)return;const nx=clamp(p.x,b[o],b[o+3]),nz=clamp(p.z,b[o+2],b[o+5]);let dx=p.x-nx,dz=p.z-nz;const d=dx*dx+dz*dz;if(d>=r*r)return;any=hit=true;
   if(d>1e-10){const l=Math.sqrt(d);p.x=nx+dx/l*r;p.z=nz+dz/l*r}else{const a=p.x-b[o],c=b[o+3]-p.x,e=p.z-b[o+2],f=b[o+5]-p.z,m=Math.min(a,c,e,f);if(m===a)p.x=b[o]-r;else if(m===c)p.x=b[o+3]+r;else if(m===e)p.z=b[o+2]-r;else p.z=b[o+5]+r}});if(!any)break}return hit}
 inside(x,y,z){let r=false;const b=this.b;this.near(x,z,.01,(i,o)=>{if((this.flag[i]&2)&&!(this.flag[i]&8)&&x>b[o]&&x<b[o+3]&&y>b[o+1]&&y<b[o+4]&&z>b[o+2]&&z<b[o+5])r=true});return r}
}
const _n=[0,1,0];

// ---------- Sky radiance used by the light bake and by the renderer ----------
export const SKY={
 golden:{sun:[.62,.33,.38],sunCol:[13.5,9.4,5.4],zen:[.17,.33,.64],hor:[.93,.80,.66],gnd:[.22,.18,.14],fog:[.72,.68,.62],fogD:.00125,cloud:.55,exp:1,lamp:.0,star:0},
 noon:{sun:[.35,.78,.30],sunCol:[14.5,13,11],zen:[.16,.34,.72],hor:[.66,.80,.98],gnd:[.24,.22,.18],fog:[.62,.72,.84],fogD:.0010,cloud:.5,exp:.82,lamp:0,star:0},
 storm:{sun:[-.4,.62,.35],sunCol:[1.9,2.0,2.1],zen:[.34,.38,.43],hor:[.56,.59,.61],gnd:[.15,.15,.14],fog:[.50,.53,.55],fogD:.0042,cloud:1,exp:1.25,lamp:.35,star:0},
 night:{sun:[-.35,.55,-.5],sunCol:[.085,.115,.19],zen:[.0035,.006,.014],hor:[.012,.017,.028],gnd:[.004,.005,.006],fog:[.010,.014,.022],fogD:.0032,cloud:.45,exp:5.2,lamp:1,star:1}};
export function skyRad(S,x,y,z,o){const t=Math.pow(clamp(1-Math.max(y,0)),2.6),s=S.sun,l=Math.hypot(s[0],s[1],s[2]),c=Math.max(0,(x*s[0]+y*s[1]+z*s[2])/l),g=Math.pow(c,6)*.35;for(let i=0;i<3;i++)o[i]=y<0?S.gnd[i]:lerp(S.zen[i],S.hor[i],t)+S.sunCol[i]*g*.06;return o}
