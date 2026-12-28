// HDR pipeline: shadowed PBR scene -> screen-space bounce light + AO -> water, fog, shafts -> particles/glass -> lens (DoF, bloom, distortion, grain, AgX) -> FXAA
import*as T from'three';
import{SKY}from'./core.js';
import{NOISE}from'./tex.js';
const HF=T.HalfFloatType;
const VS=`out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const SKYGL=`uniform vec3 uSun,uSunCol,uZen,uHor,uGnd,uFog;uniform float uFogD,uCloud,uStar,uTime;
${NOISE}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 sky(vec3 d,bool cl){float c=max(dot(d,uSun),0.);float t=pow(clamp(1.-max(d.y,0.),0.,1.),2.6);vec3 k=mix(uZen,uHor,t);k+=uSunCol*(pow(c,6.)*.021+pow(c,64.)*.09);
 if(d.y>.005&&cl){vec2 p=d.xz/(d.y+.09);vec2 w=p*.9+uTime*.004;float n=fb(w+fb(w*1.7)*.35);float cv=smoothstep(.62-.32*uCloud,.92-.25*uCloud,n)*smoothstep(.0,.16,d.y);float n3=fb(w+uSun.xz*.09);float li=clamp(.55+(n-n3)*3.,.12,1.);vec3 cc=mix(uZen*.6+uHor*.55,uSunCol*.15+uHor*.62,li);cc+=uSunCol*pow(c,8.)*.10*(1.-cv);k=mix(k,cc,cv*.9);k+=uSunCol*smoothstep(.99985,.99995,c)*8.*(1.-cv);
  if(uStar>0.){vec3 a=d*190.;vec3 i=floor(a);float s=h21(i.xy+i.z*37.);k+=uStar*step(.9965,s)*(1.-smoothstep(.0,.5,length(fract(a)-.5)))*vec3(.5,.6,.8)*.25*(1.-cv);}}
 return d.y<0.?mix(k,uFog,.75):k;}`;
export class Pipeline{
 constructor(R,q){this.R=R;this.q=q;this.cam0=new T.Camera();this.sc=new T.Scene();this.quad=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)).setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2)));this.quad.frustumCulled=false;this.sc.add(this.quad);
  const s=this.sky={uSun:{value:new T.Vector3()},uSunCol:{value:new T.Vector3()},uZen:{value:new T.Vector3()},uHor:{value:new T.Vector3()},uGnd:{value:new T.Vector3()},uFog:{value:new T.Vector3()},uFogD:{value:0},uCloud:{value:.5},uStar:{value:0},uTime:{value:0}};
  const cm=this.cm={iP:{value:new T.Matrix4()},P:{value:new T.Matrix4()},iV:{value:new T.Matrix4()},V:{value:new T.Matrix4()},uCam:{value:new T.Vector3()},uPx:{value:new T.Vector2()},uFr:{value:0},iPw:{value:new T.Matrix4()}};
  const REC=`uniform mat4 iP,P,iV,V;uniform vec3 uCam;uniform vec2 uPx;uniform float uFr;uniform sampler2D tD;
  vec3 vp(vec2 u,float d){vec4 p=iP*vec4(vec3(u,(d-.05)/.95)*2.-1.,1.);return p.xyz/p.w;}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p+5.588238*mod(uFr,8.),vec2(.06711056,.00583715))));}
`;this.REC=REC;
  const M=(fs,u,o={})=>new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:VS,fragmentShader:'precision highp float;in vec2 vUv;layout(location=0)out vec4 o;\nbool bad1(float x){return (floatBitsToUint(x)&0x7F800000u)==0x7F800000u;}vec3 ok3(vec3 c){return bad1(c.x)||bad1(c.y)||bad1(c.z)?vec3(0.):clamp(c,0.,400.);}\n'+fs,uniforms:u,depthTest:false,depthWrite:false,...o});
  this.mGI=M(REC+`uniform sampler2D tC;uniform float uRad;
  void main(){float d=textureLod(tD,vUv,0.).r;if(d<.051||d>.99999){o=vec4(0.,0.,0.,1.);return;}vec3 p=vp(vUv,d);vec2 e=uPx;
   vec3 r=vp(vUv+vec2(e.x,0.),textureLod(tD,vUv+vec2(e.x,0.),0.).r)-p,l=p-vp(vUv-vec2(e.x,0.),textureLod(tD,vUv-vec2(e.x,0.),0.).r),t=vp(vUv+vec2(0.,e.y),textureLod(tD,vUv+vec2(0.,e.y),0.).r)-p,b=p-vp(vUv-vec2(0.,e.y),textureLod(tD,vUv-vec2(0.,e.y),0.).r);
   vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));float R=uRad;float sr=min(R*P[1][1]*.5/-p.z,.22);float a0=ign(gl_FragCoord.xy)*6.2831853,j=ign(gl_FragCoord.yx+31.);float ao=0.;vec3 gi=vec3(0.);
   for(int i=0;i<NS;i++){float k=(float(i)+j)/float(NS);float an=a0+float(i)*2.3999632;vec2 u=vUv+vec2(cos(an)*P[1][1]/P[1][1]*uPx.x/uPx.y,sin(an))*sr*k;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;float ds=textureLod(tD,u,0.).r;if(ds<.051||ds>.99999)continue;vec3 v=vp(u,ds)-p;float L=length(v)+1e-4;float c=max(dot(n,v)/L-.06,0.);float f=1./(1.+(L*L)/(R*R*.35));ao+=c*f;gi+=min(ok3(textureLod(tC,u,0.).rgb),vec3(6.))*c*f*smoothstep(R*2.2,R*.8,L);}
   o=vec4(gi*1.5/float(NS),clamp(1.-ao*2.1/float(NS),0.,1.));}`,{...cm,tD:{value:null},tC:{value:null},uRad:{value:1.1}},{defines:{NS:q.gi||8}});
  this.mBlur=M(REC+`uniform sampler2D tC;uniform vec2 uDir;float lz(float d){return -vp(vec2(.5),max(d,.0501)).z;}
  void main(){float d=lz(textureLod(tD,vUv,0.).r);vec4 s=textureLod(tC,vUv,0.);float w=1.;for(int i=1;i<=3;i++)for(int g=-1;g<=1;g+=2){vec2 u=vUv+uDir*float(i*g)*1.6;float q=lz(textureLod(tD,u,0.).r);float k=exp(-abs(q-d)*(9./(d*.12+.6)))*(1.-float(i)*.2);s+=textureLod(tC,u,0.)*k;w+=k;}o=s/w;}`,{...cm,tD:{value:null},tC:{value:null},uDir:{value:new T.Vector2()}});
  this.mVol=M(REC+`#include <packing>
  uniform sampler2D tS;uniform mat4 uSM;uniform vec3 uSun,uSunCol;uniform float uFogD,uVol;
  void main(){float d=textureLod(tD,vUv,0.).r;vec3 p=vp(vUv,max(d,.0501));vec3 w=(iV*vec4(p,1.)).xyz-uCam;float L=d<.051?60.:length(w);vec3 rd=normalize((iV*vec4(vp(vUv,.9),0.)).xyz);L=min(L,58.);float j=ign(gl_FragCoord.xy);float a=0.;
   for(int i=0;i<NV;i++){float t=(float(i)+j)/float(NV);t=t*t;float s=t*L;float ds=2.*sqrt(t)*L/float(NV);vec3 x=uCam+rd*s;vec4 q=uSM*vec4(x,1.);vec3 c=q.xyz/q.w;float li=1.;if(c.x>0.&&c.y>0.&&c.x<1.&&c.y<1.&&c.z<1.)li=step(c.z-.0015,unpackRGBAToDepth(textureLod(tS,c.xy,0.)));a+=li*ds*exp(-max(x.y-4.,0.)*.03);}
   float c=dot(rd,uSun),g=.62;float ph=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5));o=vec4(uSunCol*a*uFogD*uVol*(ph+.012),1.);}`,{...cm,tD:{value:null},tS:{value:null},uSM:{value:new T.Matrix4()},uSun:s.uSun,uSunCol:s.uSunCol,uFogD:s.uFogD,uVol:{value:.75}},{defines:{NV:q.vol||12}});
  this.mRes=M(REC+SKYGL+`uniform sampler2D tC,tG,tV;uniform float uAO,uGIk,uRain;
  float wave(vec2 p){float t=uTime;return sin(p.x*.21+t*.9)*.12+sin(p.y*.33-p.x*.12+t*1.2)*.08+(fb(p*.55+t*.22)+fb(p.yx*.8-t*.18)-1.)*.42+(n2(p*3.1+t*.9)-.5)*.05;}
  vec3 fogc(vec3 rd){return mix(uFog,sky(vec3(rd.x,max(rd.y,.02),rd.z),false),.45)+uSunCol*pow(max(dot(rd,uSun),0.),10.)*.012;}
  float cau(vec2 p){float t=uTime*.8;vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.7+t),cos(q.x*1.5-t*1.1))*.55;c+=1./(.35+6.*abs(sin(q.x*1.1+q.y*.7)*cos(q.y*1.3-q.x*.4)));}return c*.33;}
  void main(){float d=textureLod(tD,vUv,0.).r;vec3 c=ok3(textureLod(tC,vUv,0.).rgb);vec4 v=textureLod(tV,vUv,0.);if(d<.051){o=vec4(c,1.);return;}
   vec4 g=textureLod(tG,vUv,0.);vec3 p=(iV*vec4(vp(vUv,d),1.)).xyz;vec3 rd=normalize(p-uCam);bool isSky=d>.99999;float L=isSky?6000.:length(p-uCam);
   if(!isSky){c=c*mix(1.,g.a,uAO)+g.rgb*uGIk;}
   float tw=rd.y<-.0005?-uCam.y/rd.y:1e9;
   if(tw>0.&&tw<L){vec3 w=uCam+rd*tw;float e=.08+tw*.004;float h0=wave(w.xz);float am=1./(1.+tw*.012);vec3 n=normalize(vec3((h0-wave(w.xz+vec2(e,0.)))/e*am,1.,(h0-wave(w.xz+vec2(0.,e)))/e*am));
    float th=min(L-tw,40.);vec4 q=P*V*vec4(w+rd*min(th,2.)+vec3(n.x,0.,n.z)*min(th,1.5)*.5,1.);vec2 ru=q.xy/q.w*.5+.5;float rdp=textureLod(tD,ru,0.).r;vec3 rp=(iV*vec4(vp(ru,rdp),1.)).xyz;if(rp.y>0.||rdp<.051){ru=vUv;rp=p;}else th=min(length(rp-w),40.);
    vec3 un=textureLod(tC,ru,0.).rgb;if(!isSky||rdp<.9999)un+=uSunCol*.022*pow(cau(rp.xz*1.2),2.)*exp(-th*.4)*un;vec3 ab=exp(-vec3(.42,.14,.10)*th*1.25);vec3 deep=(uHor+uZen)*vec3(.020,.075,.085)+uSunCol*vec3(.0006,.002,.002);un=un*ab+deep*(1.-ab);
    vec3 rr=reflect(rd,n);rr.y=abs(rr.y)+.01;vec3 rf=sky(normalize(rr),true);
    {vec3 a=(V*vec4(w,1.)).xyz,b=(V*vec4(normalize(rr),0.)).xyz;float st=.6;for(int i=0;i<14;i++){a+=b*st;st*=1.32;vec4 z=P*vec4(a,1.);vec2 u=z.xy/z.w*.5+.5;if(z.w<0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float dz=textureLod(tD,u,0.).r;if(dz<.051)continue;float vz=vp(u,dz).z;if(a.z<vz&&a.z>vz-st*2.5&&dz<.9999){vec2 f=smoothstep(vec2(0.),vec2(.1),u)*smoothstep(vec2(0.),vec2(.1),1.-u);rf=mix(rf,textureLod(tC,u,0.).rgb,f.x*f.y);break;}}}
    float fr=.02+.98*pow(clamp(1.-dot(-rd,n),0.,1.),5.);c=mix(un,rf,fr);float sp=pow(max(dot(normalize(uSun-rd),n),0.),420.);c+=uSunCol*sp*2.5;
    float fo=smoothstep(1.1,.0,th+.45*fb(w.xz*1.7+uTime*.25)-.2+.22*sin(uTime*.7+w.x*.12));fo*=.35+.8*fb(w.xz*5.+uTime*.2);c=mix(c,(uSunCol*.2+uHor*.75),clamp(fo,0.,.85));L=tw;p=w;isSky=false;}
   if(!isSky){float hd=exp(-max((uCam.y+p.y)*.5,0.)*.018);float f=1.-exp(-L*uFogD*hd);c=mix(c,fogc(rd),f);}
   c+=ok3(v.rgb);o=vec4(ok3(c),1.);}`,{...cm,...s,tD:{value:null},tC:{value:null},tG:{value:null},tV:{value:null},uAO:{value:.85},uGIk:{value:.55},uRain:{value:0}});
  this.mDof=M(REC+`uniform sampler2D tC;uniform float uF,uN,uFoc,uH,uMx;uniform mat4 iPw;
  float coc(vec2 u){float d=textureLod(tD,u,0.).r;float z;if(d<.051){vec4 p=iPw*vec4(u*2.-1.,d/.05*2.-1.,1.);z=-p.z/p.w;}else z=-vp(u,d).z;z=max(z,.08)*1000.;float D=uFoc*1000.;float A=uF/uN;return clamp(A*uF/(D-uF)*(z-D)/z/24.*uH*.5,-uMx,uMx*.7);}
  void main(){float c=coc(vUv);vec3 s=ok3(textureLod(tC,vUv,0.).rgb);float w=1.;float mx=uMx;for(int i=0;i<26;i++){float r=sqrt((float(i)+.5)/26.)*mx;float a=float(i)*2.3999632;vec2 u=vUv+vec2(cos(a),sin(a))*r*uPx;float k=coc(u);float q=smoothstep(r-1.,r+.5,min(abs(k),k>c+1.?abs(c)*1.5+.01:abs(k)));if(k<-1.)q=max(q,smoothstep(r-1.,r+.5,-k));s+=min(ok3(textureLod(tC,u,0.).rgb),vec3(40.))*q;w+=q;}o=vec4(s/w,1.);}`,{...cm,tD:{value:null},tC:{value:null},uF:{value:20},uN:{value:8},uFoc:{value:10},uH:{value:720},uMx:{value:7}});
  this.mDown=M(`uniform sampler2D tC;uniform vec2 uT;uniform float uTh;vec3 s(float x,float y){return min(ok3(textureLod(tC,vUv+vec2(x,y)*uT,0.).rgb),vec3(60.));}
  void main(){vec3 c=s(0.,0.)*.125+(s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.))*.03125+(s(0.,2.)+s(-2.,0.)+s(2.,0.)+s(0.,-2.))*.0625+(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.125;if(uTh>0.){float l=max(c.r,max(c.g,c.b));c*=1./(1.+l*.05);}o=vec4(c,1.);}`,{tC:{value:null},uT:{value:new T.Vector2()},uTh:{value:0}});
  this.mUp=M(`uniform sampler2D tC;uniform vec2 uT;vec3 s(float x,float y){return textureLod(tC,vUv+vec2(x,y)*uT,0.).rgb;}void main(){o=vec4((s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))/16.*.62,1.);}`,{tC:{value:null},uT:{value:new T.Vector2()}},{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,transparent:true});
  this.mExp=M(`uniform sampler2D tC,tP;uniform float uK,uMin,uMax,uTg;void main(){float l=0.;for(int y=0;y<6;y++)for(int x=0;x<6;x++){vec2 u=(vec2(x,y)+.5)/6.;u=mix(vec2(.5),u,.85);l+=log(max(dot(textureLod(tC,u,0.).rgb,vec3(.2126,.7152,.0722)),1e-5));}l=exp(l/36.);float t=clamp(uTg/l,uMin,uMax);float p=textureLod(tP,vec2(.5),0.).r;if(bad1(p)||p<1e-4)p=t;o=vec4(p+(t-p)*uK);}`,{tC:{value:null},tP:{value:null},uK:{value:.05},uMin:{value:.1},uMax:{value:4},uTg:{value:.23}});
  this.mFin=M(NOISE+`uniform sampler2D tC,tB,tE;uniform vec2 uRes;uniform float uT,uFlash,uHurt,uCA,uDist,uGrain,uNV,uBloom,uDark,uScope,uGray,uSup,uFlW;
  vec3 agx(vec3 v){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=A*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
   float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.2));v=l+1.34*(v-l);const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);v=B*v;return clamp(v,0.,1.);}
  void main(){vec2 q=vUv-.5;float as=uRes.x/uRes.y;float r2=dot(q*vec2(as,1.),q*vec2(as,1.));vec2 u=.5+q*(1.+uDist*(r2-.35));vec2 ca=q*uCA*r2;vec3 c=ok3(vec3(textureLod(tC,u+ca,0.).r,textureLod(tC,u,0.).g,textureLod(tC,u-ca,0.).b));
   if(uSup>0.||uDark>0.){float k=uSup*.0016+uDark*.005;c=(c+textureLod(tC,u+vec2(k,0.),0.).rgb+textureLod(tC,u-vec2(k,0.),0.).rgb+textureLod(tC,u+vec2(0.,k),0.).rgb+textureLod(tC,u-vec2(0.,k),0.).rgb)*.2;}
   c+=ok3(textureLod(tB,u,0.).rgb)*uBloom;float e=textureLod(tE,vec2(.5),0.).r;float g=h21(gl_FragCoord.xy+fract(uT)*917.)-.5;
   if(uNV>0.){float l=dot(c,vec3(.45,.45,.25));l=l*uNV;l+=g*.10*(.35+sqrt(l));l=1.-exp(-l*1.5);vec3 k=mix(vec3(.02,.06,.05),vec3(.62,1.,.86),l)*l;vec2 z=q*vec2(as,1.);float m=smoothstep(.60,.555,min(length(z-vec2(.27,0.)),length(z+vec2(.27,0.))));o=vec4(pow(k*mix(.02,1.,m),vec3(1./2.2)),1.);}
   else{c=agx(c*e);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(c,vec3(l),clamp(uGray,0.,1.));c=mix(c,c*vec3(1.02,1.,.965)+vec3(.0,.002,.006)*(1.-l),1.);c+=g*uGrain*(1.-.6*l);c*=1.-smoothstep(.3,1.3,r2*1.1)*.34;
    float hv=smoothstep(.12,.75,r2);c=mix(c,vec3(.32,.01,.01)*l,hv*uHurt*.8);c*=1.-uDark*(.35+.65*smoothstep(.0,.6,r2));o=vec4(c,1.);}
   if(uScope>0.){float R=length(q*vec2(as,1.));o.rgb*=smoothstep(.47,.455,R);o.rgb=mix(o.rgb,o.rgb*.6,smoothstep(.36,.46,R));}
   o.rgb=mix(o.rgb,vec3(uFlW),clamp(uFlash,0.,1.));o.a=dot(o.rgb,vec3(.299,.587,.114));}`,{tC:{value:null},tB:{value:null},tE:{value:null},uRes:{value:new T.Vector2()},uT:{value:0},uFlW:{value:1},uFlash:{value:0},uHurt:{value:0},uCA:{value:.0035},uDist:{value:.028},uGrain:{value:.045},uNV:{value:0},uBloom:{value:.055},uDark:{value:0},uScope:{value:0},uGray:{value:0},uSup:{value:0}});
  this.mAA=M(`uniform sampler2D tC;uniform vec2 uPx;void main(){vec3 m=textureLod(tC,vUv,0.).rgb;float M=textureLod(tC,vUv,0.).a,a=textureLod(tC,vUv+vec2(-1.,-1.)*uPx,0.).a,b=textureLod(tC,vUv+vec2(1.,-1.)*uPx,0.).a,c=textureLod(tC,vUv+vec2(-1.,1.)*uPx,0.).a,d=textureLod(tC,vUv+vec2(1.,1.)*uPx,0.).a;float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));if(hi-lo<max(.03,hi*.10)){o=vec4(m,1.);return;}
   vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float r=max((a+b+c+d)*.03125,.0078);D=clamp(D/(min(abs(D.x),abs(D.y))+r),-8.,8.)*uPx;vec3 A=.5*(textureLod(tC,vUv+D*(1./3.-.5),0.).rgb+textureLod(tC,vUv+D*(2./3.-.5),0.).rgb);vec4 q1=textureLod(tC,vUv-D*.5,0.),q2=textureLod(tC,vUv+D*.5,0.);vec3 B=A*.5+.25*(q1.rgb+q2.rgb);float l=dot(B,vec3(.299,.587,.114));o=vec4(l<lo||l>hi?A:B,1.);}`,{tC:{value:null},uPx:cm.uPx});
  this.mSky=new T.ShaderMaterial({glslVersion:T.GLSL3,side:T.BackSide,depthWrite:false,uniforms:s,vertexShader:`out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*500.,1.);gl_Position=p.xyww;}`,fragmentShader:`precision highp float;in vec3 vD;layout(location=0)out vec4 o;`+SKYGL+`void main(){o=vec4(sky(normalize(vD),true),1.);}`});
  this.dome=new T.Mesh(new T.SphereGeometry(1,24,16),this.mSky);this.dome.frustumCulled=false;this.dome.renderOrder=999;
  this.exp=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:HF,depthBuffer:false}));this.eI=0;this.fr=0;this.dofOn=q.dof;this.post={};
 }
 setSky(name){const S=SKY[name],u=this.sky;this.S=S;const v=k=>new T.Vector3(...k);u.uSun.value.copy(v(S.sun).normalize());u.uSunCol.value.copy(v(S.sunCol));u.uZen.value.copy(v(S.zen));u.uHor.value.copy(v(S.hor));u.uGnd.value.copy(v(S.gnd));u.uFog.value.copy(v(S.fog));u.uFogD.value=S.fogD;u.uCloud.value=S.cloud;u.uStar.value=S.star;
  const pm=new T.PMREMGenerator(this.R);const sc=new T.Scene();const m=this.mSky.clone();m.uniforms={...u};m.depthTest=false;m.vertexShader=`out vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;m.fragmentShader=m.fragmentShader.replace('sky(normalize(vD),true)','min(sky(normalize(vD),true),vec3(30.))');const d=new T.Mesh(new T.SphereGeometry(10,24,16),m);sc.add(d);if(this.env)this.env.dispose();this.env=pm.fromScene(sc,0,.1,100);pm.dispose();const n=S.star;this.mExp.uniforms.uMin.value=n?.5:.16;this.mExp.uniforms.uMax.value=n?7.5:2.4;this.mExp.uniforms.uTg.value=n?.115:name==='storm'?.215:.23;this.reset=true;return this.env.texture}
 resize(w,h,ms){for(const k of['rA','rB','rC','g1','g2','v1','v2','rF'])this[k]?.dispose();this.bl?.forEach(b=>b.dispose());this.w=w;this.h=h;const D=new T.DepthTexture(w,h,T.UnsignedIntType);const lin={type:HF,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false};
  this.rA=new T.WebGLRenderTarget(w,h,{...lin,depthBuffer:true,depthTexture:D,samples:ms});this.rB=new T.WebGLRenderTarget(w,h,lin);this.rC=new T.WebGLRenderTarget(w,h,lin);const hw=w>>1,hh=h>>1;this.g1=new T.WebGLRenderTarget(hw,hh,lin);this.g2=new T.WebGLRenderTarget(hw,hh,lin);this.v1=new T.WebGLRenderTarget(hw,hh,lin);this.v2=new T.WebGLRenderTarget(hw,hh,lin);this.rF=new T.WebGLRenderTarget(w,h,{depthBuffer:false});this.bl=[];let a=hw,b=hh;for(let i=0;i<6&&a>8&&b>8;i++){this.bl.push(new T.WebGLRenderTarget(a,b,lin));a>>=1;b>>=1}}
 pass(m,t,clear=true){this.quad.material=m;this.R.setRenderTarget(t);this.R.autoClear=false;this.R.render(this.sc,this.cam0)}
 // one full frame
 frame(scene,cam,vcam,sun,trans,time,dt,p){const R=this.R,cm=this.cm,gl=R.getContext();this.fr++;cm.uFr.value=this.fr;this.sky.uTime.value=time;
  cam.updateMatrixWorld();cm.P.value.copy(cam.projectionMatrix);cm.iP.value.copy(cam.projectionMatrixInverse);cm.V.value.copy(cam.matrixWorldInverse);cm.iV.value.copy(cam.matrixWorld);cm.uCam.value.setFromMatrixPosition(cam.matrixWorld);cm.uPx.value.set(1/this.w,1/this.h);
  R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=p.shadow!==false;R.autoClear=false;R.setRenderTarget(this.rA);R.setClearColor(0,1);R.clear();gl.depthRange(.05,1);this.shadowRange=true;R.render(scene,cam);
  if(vcam){R.shadowMap.needsUpdate=false;gl.depthRange(0,.05);R.render(scene,vcam);cm.iPw.value.copy(vcam.projectionMatrixInverse)}gl.depthRange(0,1);
  const D=this.rA.depthTexture;let u;
  u=this.mGI.uniforms;u.tD.value=D;u.tC.value=this.rA.texture;this.pass(this.mGI,this.g1);
  u=this.mBlur.uniforms;u.tD.value=D;for(let i=0;i<2;i++){const s=i?1.7:1;u.tC.value=this.g1.texture;u.uDir.value.set(2/this.w*s,0);this.pass(this.mBlur,this.g2);u.tC.value=this.g2.texture;u.uDir.value.set(0,2/this.h*s);this.pass(this.mBlur,this.g1)}
  u=this.mVol.uniforms;u.tD.value=D;u.tS.value=sun.shadow.map?.texture||null;u.uSM.value.copy(sun.shadow.matrix);this.pass(this.mVol,this.v1);u=this.mBlur.uniforms;u.tC.value=this.v1.texture;u.uDir.value.set(2/this.w,0);this.pass(this.mBlur,this.v2);u.tC.value=this.v2.texture;u.uDir.value.set(0,2/this.h);this.pass(this.mBlur,this.v1);
  u=this.mRes.uniforms;u.tD.value=D;u.tC.value=this.rA.texture;u.tG.value=this.g1.texture;u.tV.value=this.v1.texture;this.pass(this.mRes,this.rB);
  if(trans){trans.setInputs(this.rA.texture,D,cm);R.setRenderTarget(this.rB);R.render(trans.scene,cam)}
  let src=this.rB;const f=12/Math.tan(cam.fov*Math.PI/360);
  if(this.dofOn&&!p.scope){u=this.mDof.uniforms;u.tD.value=D;u.tC.value=this.rB.texture;u.uF.value=f;u.uN.value=p.N||9;u.uFoc.value=Math.max(p.focus||20,.6);u.uH.value=this.h;u.uMx.value=p.maxB||Math.max(3,this.h*.0065);this.pass(this.mDof,this.rC);src=this.rC}
  u=this.mDown.uniforms;let t=src;this.bl.forEach((b,i)=>{u.tC.value=t.texture;u.uT.value.set(1/t.width,1/t.height);u.uTh.value=i?0:1;this.pass(this.mDown,b);t=b});
  const x=this.mExp.uniforms;x.tC.value=this.bl[Math.min(3,this.bl.length-1)].texture;x.tP.value=this.exp[this.eI].texture;x.uK.value=this.reset?1:1-Math.exp(-dt*2.2);this.reset=false;this.eI^=1;this.pass(this.mExp,this.exp[this.eI]);
  u=this.mUp.uniforms;for(let i=this.bl.length-1;i>0;i--){u.tC.value=this.bl[i].texture;u.uT.value.set(1/this.bl[i].width,1/this.bl[i].height);this.pass(this.mUp,this.bl[i-1])}
  u=this.mFin.uniforms;u.tC.value=src.texture;u.tB.value=this.bl[0].texture;u.tE.value=this.exp[this.eI].texture;u.uRes.value.set(this.w,this.h);u.uT.value=time%10;for(const k of['uFlash','uHurt','uNV','uDark','uScope','uGray','uSup'])u[k].value=p[k]||0;if(p.uCA!=null)u.uCA.value=p.uCA;
  this.pass(this.mFin,this.rF);this.mAA.uniforms.tC.value=this.rF.texture;this.pass(this.mAA,null);
 }
}
// ---------- Materials ----------
export function patchWorld(mat,TX,U,o={}){ // o.dyn: object-space texturing with probe light, o.terrain: splatted ground
 mat.defines={...(mat.defines||{}),...(o.dyn?{DYN:1}:{}),...(o.terrain?{TERR:1}:{})};mat.customProgramCacheKey=()=>'w'+(o.dyn?1:0)+(o.terrain?1:0);
 mat.onBeforeCompile=s=>{Object.assign(s.uniforms,{tA:{value:TX.A},tB:{value:TX.B}},U,o.u||{});
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
  attribute vec3 gi;attribute vec3 tint;
  #ifdef TERR
  attribute vec4 spl;varying vec4 vS;
  #else
  attribute vec3 loc,hlf;attribute float mid;varying vec3 vL,vH;flat varying float vM;
  #endif
  varying vec3 vG,vT,vW,vN0;`).replace('#include <begin_vertex>',`#include <begin_vertex>
  vG=gi*gi*4.;vT=tint;vW=position;vN0=normal;
  #ifdef TERR
  vS=spl;
  #else
  vL=loc;vH=hlf;vM=mid;
  #endif`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
  uniform highp sampler2DArray tA,tB;uniform vec3 uAmbU,uAmbD;uniform float uWet,uTime,uGIscale;varying vec3 vG,vT,vW,vN0;
  #ifdef TERR
  varying vec4 vS;
  #else
  varying vec3 vL,vH;flat varying float vM;
  #endif
  vec3 gNw;float gR,gM,gC;vec3 gA;
  float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y);}
  const float SC[16]=float[16](.42,.4,.55,.7,.5,.5,.38,.42,.33,.42,.32,.6,2.,.6,.8,.6);
  void lay(int l,vec2 u,out vec4 a,out vec4 b){vec3 c=vec3(u*SC[l],float(l));a=texture(tA,c);b=texture(tB,c);a.rgb=pow(a.rgb,vec3(2.2));}
  void frame3(vec3 n,out vec3 t,out vec3 b){vec3 a=abs(n);if(a.y>a.x&&a.y>a.z){t=vec3(1.,0.,0.);b=vec3(0.,0.,-1.);}else if(a.x>a.z){t=vec3(0.,0.,-sign(n.x));b=vec3(0.,1.,0.);}else{t=vec3(sign(n.z),0.,0.);b=vec3(0.,1.,0.);}t=normalize(t-n*dot(n,t));b=normalize(b-n*dot(n,b));}
  void surf(vec3 p,vec3 n){vec4 a,b;vec3 t,bt;frame3(n,t,bt);vec2 u=vec2(dot(p,t),dot(p,bt));
  #ifdef TERR
   vec4 w=vS;float br=vn(p.xz*.9)*.6+vn(p.xz*3.1)*.4;vec4 a1,b1;vec2 q=p.xz;float bw=0.;a=vec4(0.);b=vec4(0.);float big=vn(p.xz*.045);
   {vec4 W=w+.0;float h[4];vec4 A[4],B[4];lay(7,q,A[0],B[0]);vec4 a7,b7;lay(7,q.yx*.31+3.7,a7,b7);A[0].rgb=mix(A[0].rgb,a7.rgb,.45);lay(vT.r>.5?9:6,q,A[1],B[1]);lay(8,q,A[2],B[2]);lay(10,abs(n.y)>.72?q:u,A[3],B[3]);float ma=0.;for(int i=0;i<4;i++){h[i]=W[i]>.004?A[i].a*.55+W[i]*1.6+(br-.5)*.5*step(W[i],.98):0.;ma=max(ma,h[i]);}float s=0.;for(int i=0;i<4;i++){float k=W[i]>.004?max(h[i]-ma+.22,0.):0.;a+=A[i]*k;b+=B[i]*k;s+=k;}a/=s;b/=s;a.rgb*=mix(vec3(.82,.86,.72),vec3(1.16,1.08,.98),big);}
   vec3 tt=vec3(1.,0.,0.),bb=vec3(0.,0.,-1.);if(w.w>.6&&abs(n.y)<.72){tt=t;bb=bt;}vec2 m=b.xy*2.-1.;gNw=normalize(n+tt*m.x*1.1+bb*m.y*1.1);gA=a.rgb;gR=b.z;gC=b.w<.5?b.w*2.:(b.w-.5)*2.;gM=0.;float ed=0.;
   float sh=smoothstep(.55,.0,p.y+br*.25);gA*=1.-.45*sh;gR=mix(gR,.35,sh);
  #else
   int l=int(vM+.5);lay(l,u,a,b);vec2 m=b.xy*2.-1.;vec3 nn=n;
   vec3 e=vH-abs(vL);float ed=0.;{vec3 s=sign(vL);float R=min(.022,min(vH.x,min(vH.y,vH.z))*.35);vec3 k=clamp(1.-e/R,0.,1.)*(1.-abs(n));nn=normalize(n+s*k*k*.95);ed=max(k.x,max(k.y,k.z));vec3 k2=clamp(1.-e/.07,0.,1.)*(1.-abs(n));ed=max(ed,max(k2.x,max(k2.y,k2.z))*.55);}
   gNw=normalize(nn+(t*m.x+bt*m.y)*(l==12?.6:1.));gA=a.rgb*vT*1.55;gR=b.z;bool me=b.w<.5;gC=me?b.w*2.:(b.w-.5)*2.;gM=me?1.:0.;
   float wn=vn(u*9.)*.6+vn(u*31.)*.4;float wear=smoothstep(.42,.72,ed*(.45+.8*wn));
   if(l==4||l==15){gA=mix(gA,vec3(.33,.31,.29),wear);gM=mix(gM,.85,wear);gR=mix(gR,.4,wear);}else if(l==14||l==3){gA=mix(gA,gA*1.9+.03,wear*.6);gR=mix(gR,.8,wear);}else if(l<3){gA=mix(gA,gA*1.25+.02,wear*.55);}
   #ifndef DYN
   if(abs(n.y)<.5&&l<3){float gr=smoothstep(1.3,.0,vH.y+vL.y+(vn(u*1.7)-.5)*1.3)*.5+smoothstep(.55,.85,vn(vec2(u.x*2.6,u.y*.25))*.7+vn(u*.6)*.45)*.4*smoothstep(3.,.0,vH.y-vL.y);gA*=mix(vec3(1.),vec3(.52,.46,.38),clamp(gr,0.,1.));}
   #endif
   if(n.y>.6&&l!=11)gA=mix(gA,gA*.8+vec3(.05,.042,.032),.35*vn(p.xz*2.3));
  #endif
   if(uWet>0.){float up=smoothstep(.3,.95,n.y);float pu=smoothstep(.52,.66,vn(p.xz*.35)*.65+vn(p.xz*1.3)*.35)*up;
  #ifndef TERR
   pu*=.6;
  #endif
   float w2=uWet*(.35+.65*up);gA*=1.-.38*w2;gR=mix(gR,.32,w2*.6);gR=mix(gR,.05,pu*uWet);vec2 rp=p.xz*5.;vec2 ri=floor(rp);float ph=fract(uTime*1.3+hh(ri));float rd=length(fract(rp)-.5);float rg=sin((rd-ph*.5)*50.)*smoothstep(.08,.0,abs(rd-ph*.5))*(1.-ph);gNw=normalize(mix(gNw,n+vec3(rg,0.,rg)*.25,pu*uWet));}
  }`)
  .replace('#include <map_fragment>',`vec3 Ng=normalize(vN0)*(gl_FrontFacing?1.:-1.);surf(vW,Ng);diffuseColor.rgb=gA;`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(gR,.04,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=gM;')
  .replace('#include <normal_fragment_maps>',`
  #ifdef DYN
  normal=normalize((viewMatrix*vec4(mat3(modelM)*gNw,0.)).xyz);
  #else
  normal=normalize((viewMatrix*vec4(gNw,0.)).xyz);
  #endif`)
  .replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
  {vec3 G;
  #ifdef DYN
   vec3 Nw=normalize(mat3(modelM)*gNw);G=mix(uAmbD,uAmbU,Nw.y*.5+.5);
  #else
   G=vG*uGIscale;
  #endif
   iblIrradiance=G*PI*(.35+.65*gC);vec3 so=min(G/max(uAmbU0,vec3(1e-4)),vec3(50.));radiance*=mix(min(so*so,so),vec3(1.),.02)*(.3+.7*gC);}`)
  .replace('void main() {','uniform vec3 uAmbU0;\n#ifdef DYN\nuniform mat4 modelM;\n#endif\nvoid main() {');
  if(o.dyn){s.fragmentShader=s.fragmentShader.replace('uniform mat4 modelM;','in mat4 vMM;').replace(/modelM\b/g,'vMM');s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nout mat4 vMM;').replace('#include <begin_vertex>',`#include <begin_vertex>
  vMM=modelMatrix;
  #ifdef USE_INSTANCING
  vMM=modelMatrix*instanceMatrix;
  #endif`)}
 };return mat}
