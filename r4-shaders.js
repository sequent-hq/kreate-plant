// All GLSL. One material shader covers the plant, the polished floor has its own.
export const NMAT = 128;
export const LAYERS = ['paint', 'brushed', 'galv', 'plastic', 'wood', 'card', 'deck', 'quilt', 'diamond', 'hose', 'wall', 'belt', 'film', 'grime', 'stud', 'conc'];
export const ROWS = 4; // rows of the instance table that hold the shapes
const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler3D;
`;
// the hall lights. everyday shaders are built with DAY, which takes the dark hall out of them altogether; the full ones are built when somebody asks for it
const LIT = `
#ifdef DAY
#define litAt(x) 1.
#define LT vec4(0.,1.,0.,1.)
#define DAYK(x) (x)
#else
uniform vec4 uLt; float litAt(float x){ return uLt.z<.5?1.:uLt.z>1.5?0.:clamp((x-uLt.x)*uLt.y+.5,0.,1.); }
#define LT uLt
// dusk through the roof lights: the daylight picture, very faint and blue, so the room can still be read
#define DAYK(x) (vec3(x)+(1.-(x))*vec3(.0058,.0092,.0155))
#endif
`;
const TONE = `
uniform float uExp; uniform sampler2D uAO; uniform vec4 uAOp;
float max3(vec3 c){ return max(c.r,max(c.g,c.b)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 enc(vec3 c){ return (floor(c/(1.+max3(c))*1023.+fract(ign(gl_FragCoord.xy+31.)+uAOp.w*.61803399))+.25)/1023.; } // ten bits a colour, rounded up or down by chance: laid over each other the frames keep every shade
vec4 finish(vec3 c,float a,float w){ float h=exp(-.00075/gl_FragCoord.w); return vec4(enc(max(c*h+vec3(.150,.156,.162)*mix(.030,1.,w)*(1.-h),0.)*uExp),a); } // a trace of air in a ninety metre room
// contact shade: the four nearest texels of the half size map, weighted by how well their depth fits this surface
vec2 aoAt(){ if(uAOp.z<.5) return vec2(1.); vec2 p=gl_FragCoord.xy*uAOp.xy-.5,f=fract(p); ivec2 i=ivec2(floor(p)),m=textureSize(uAO,0)-1; vec2 s=vec2(0.); float w=0.,z=1./gl_FragCoord.w; for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); vec3 t=texelFetch(uAO,clamp(i+o,ivec2(0),m),0).rgb; float g=((o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)+.02)*(exp(-abs(t.g-z)/z*70.)+1e-4); s+=t.rb*g; w+=g; } return s/w; }
vec3 bounce(float a,vec3 c){ vec3 x=2.0404*c-.3324,y=-4.7951*c+.6417,z=2.7552*c+.6903; return max(vec3(a),((a*x+y)*a+z)*a); }
float specOcc(float nv,float a,float r){ return clamp(pow(nv+a,exp2(-16.*r-1.))-1.+a,0.,1.); }
`;
const PROBE = `
uniform sampler3D uProbe;
#ifndef DAY
uniform sampler3D uProbeN;
#endif
 uniform vec4 uPLo, uPHi;
float slab(float z){ return z<1.1?z<.6?clamp((z-.2)/.4,0.,1.):1.+(z-.6)/.5:z<2.9?z<1.8?2.+(z-1.1)/.7:3.+(z-1.8)/1.1:z<4.6?4.+(z-2.9)/1.7:5.+clamp((z-4.6)/2.4,0.,1.); }
vec3 probe(sampler3D T,vec3 p,vec3 n){ vec2 q=(clamp((p.xy-uPLo.xy)/(uPHi.xy-uPLo.xy),0.,1.)*(vec2(96.,60.)-1.)+.5)/vec2(96.,60.); float k=slab(p.z)+.5; vec3 w=n*n; vec3 s=vec3(n.x>0.?0.:7.,n.y>0.?14.:21.,n.z>0.?28.:35.)+k;
  return texture(T,vec3(q,s.x/42.)).rgb*w.x+texture(T,vec3(q,s.y/42.)).rgb*w.y+texture(T,vec3(q,s.z/42.)).rgb*w.z; }
`;
const ENV = `
#ifdef SMALL
#define ENVS 1.
#else
#define ENVS 0.
#endif
uniform sampler2DArray uEnv;
#ifndef DAY
uniform sampler2DArray uEnvN;
#endif
 uniform vec4 uEP[54];
vec3 octa(sampler2DArray T,float layer,vec3 d,float lod){ d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 u=d.z<0.?(1.-abs(d.yx))*vec2(d.x>=0.?1.:-1.,d.y>=0.?1.:-1.):d.xy; u=u*.5+.5; float a=floor(lod),b=min(a+1.,5.-ENVS); float ra=128.*exp2(-a-ENVS),rb=128.*exp2(-b-ENVS);
  return mix(textureLod(T,vec3((u*(ra-2.)+1.)/ra,layer),a).rgb,textureLod(T,vec3((u*(rb-2.)+1.)/rb,layer),b).rgb,lod-a); }
float roughLod(float r){ return r<.16?r/.16:r<.30?1.+(r-.16)/.14:r<.46?2.+(r-.30)/.16:r<.68?3.+(r-.46)/.22:4.+min(1.,(r-.68)/.32); }
int eI,eJ; float eF,eB=0.,eK=.55; // the two rooms of the last look and how they mix. how dull the thing is made: above .46 the room pictures hold the lamps too, below they come on top
vec3 room(vec3 p,vec3 r,float rough,float on){
  float row; vec2 by; vec2 bz=vec2(-.2,8.5);
  if(p.z>3.9&&p.y>17.9&&p.y<26.6&&p.x<1.5){row=5.;by=vec2(8.,36.);bz=vec2(3.95,8.5);} else if(p.y<-14.6){row=0.;by=vec2(-18.3,-8.);} else if(p.y<7.4){row=1.;by=vec2(-6.6,7.6);} else if(p.y<19.){row=2.;by=vec2(9.,26.);} else if(p.y<32.){row=3.;by=vec2(16.5,27.5);if(p.x<.6)bz.y=3.9;} else {row=4.;by=vec2(37.,50.6);}
  bool tr=p.x>24.9&&p.y>18.4&&p.y<38.3; if(tr){ row=3.; by=vec2(18.35,38.35); bz.y=8.5; }   // the tool room has walls of its own
  float fx=clamp((p.x+63.2)/12.45,0.,7.999),ix=floor(fx),f=smoothstep(.22,.78,fx-ix); eI=int(row*9.+ix); eJ=eI+1; if(tr){ eI=p.x<36.6?35:53; eJ=52; f=smoothstep(1.9,2.5,p.z); } eF=f; float lod=roughLod(rough),ln=max(lod-ENVS,0.); lod=max((eB<.46?min(lod,2.):max(lod,3.))-ENVS,0.); vec3 c=vec3(0.);   // with the lights out the pictures hold every lamp in every sharpness
  vec3 q=clamp(p,vec3(-68.,by.x+.05,bz.x+.02),vec3(41.,by.y-.05,bz.y-.02));
  for(int k=0;k<2;k++){ float w=k==0?1.-f:f; if(w<.004) continue; int id=k==0?eI:eJ; vec3 e=uEP[id].xyz; vec3 lo=vec3(tr?24.8:min(e.x-15.,q.x-3.),by.x,bz.x),hi=vec3(tr?41.45:max(e.x+15.,q.x+3.),by.y,bz.y); vec3 t=max((lo-q)/r,(hi-q)/r); float m=min(t.x,min(t.y,t.z)); vec3 d=q+r*m-e; d=normalize(d); 
#ifdef DAY
    c+=w*octa(uEnv,float(id),d,lod); }
#else
    if(on>.001) c+=w*on*octa(uEnv,float(id),d,lod); if(on<.999) c+=w*(1.-on)*octa(uEnvN,float(id),d,ln); }
#endif
  return c; }
// the ceiling panels (8.52 m) and the light lines (6.15 m) are not in the sharp room pictures: each hangs in a plane of its own, and a shiny thing shows them exactly where they are.
// r: where it looks, a and b: the edge of its lobe two ways round. the texture holds them in every sharpness
uniform sampler2DArray uLamp;
vec3 lamps(vec3 p,vec3 r,vec3 a,vec3 b,float g,float sk){ float k=smoothstep(.06,eK,r.z),c=0.; // low down, beams and ducts are in the way. where the hall or the mezzanine cuts through the lobe, only the share that gets past counts
  if(k<=0.) return vec3(0.); if(p.z<3.9){ float H=3.95-p.z; vec2 d=p.xy+r.xy*(H/r.z),fe=max(2.*(abs(p.xy+a.xy*(H/max(a.z,.05))-d)+abs(p.xy+b.xy*(H/max(b.z,.05))-d)),vec2(.02)),i=clamp((d-vec2(-36.6,18.3))/fe+.5,0.,1.)*clamp((vec2(0.,26.2)-d)/fe+.5,0.,1.); k*=1.-i.x*i.y; if(p.x>39.8&&p.y>20.3&&p.y<33.2) k*=p.z<1.6?.22:.5; }   // the mezzanine, and in the tool room the shelf above and the crane
  const vec2 s=1./vec2(110.0328,68.8848); for(int i=0;i<2;i++){ float h=(i==0?8.519:6.149)-p.z; if(h<.05) continue; vec2 q=p.xy+r.xy*(h/r.z),A=(p.xy+a.xy*(h/max(a.z,.05))-q)*s,B=(p.xy+b.xy*(h/max(b.z,.05))-q)*s; vec3 u=vec3((q-vec2(-68.58,-18.288))*s,float(i)); A*=2.; B*=2.; vec2 fe=max(abs(A)+abs(B),vec2(1e-5)),cv=clamp(u.xy/fe+.5,0.,1.)*clamp((1.-u.xy)/fe+.5,0.,1.); float w=cv.x*cv.y; if(w<.003) continue; u.xy=clamp(u.xy,0.,1.); c+=w*litAt(clamp(q.x,-68.,41.))*((1.-sk)*textureGrad(uLamp,u,A,B).r+sk*textureGrad(uLamp,u,A*3.4,B*g).r); }
  return vec3(14.,13.79,13.37)*(c*k); }
vec3 env(vec3 p,vec3 r,float rough,float on){ vec3 c=room(p,r,rough,on); if(eB<.46){ float q=eB>0.?mix(rough,eB,.7):rough,al=max(q*q,.0012)*2.; vec3 t=normalize(cross(r,abs(r.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.))); al*=.8; c+=lamps(p,r,normalize(r+t*al),normalize(r+cross(r,t)*al),3.4,.55); } return c; }
// what the rooms of that look send to a face on average. rough metal under a lamp of its own gets the difference on top
vec3 envMean(vec3 d,float on){ d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 u=d.z<0.?(1.-abs(d.yx))*vec2(d.x>=0.?1.:-1.,d.y>=0.?1.:-1.):d.xy; vec3 q=vec3((u+2.)*.25,float(eI)); vec3 c=vec3(0.);
#ifndef DAY
  if(on<.999) c+=(1.-on)*mix(textureLod(uEnvN,q,5.-ENVS).rgb,textureLod(uEnvN,vec3(q.xy,float(eJ)),5.-ENVS).rgb,eF); if(on>.001)
#endif
  c+=on*mix(textureLod(uEnv,q,5.-ENVS).rgb,textureLod(uEnv,vec3(q.xy,float(eJ)),5.-ENVS).rgb,eF); return c; }
vec2 brdf(float r,float nv){ vec4 a=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float x=min(a.x*a.x,exp2(-9.28*nv))*a.x+a.y; return vec2(-1.04,1.04)*x+a.zw; }
`;

// near reflections: the ray is followed over the picture itself, and what it meets there is taken from the frame before
const SSR = `
uniform highp sampler2D uZ; uniform sampler2D uPrev; uniform mat4 uVQ,uPV; uniform vec4 uSr; float uSm=40.; // the brightest thing a near reflection may bring: dull things would show it as single sparks
float zw(vec2 u){ return uSr.x/(uSr.z-textureLod(uZ,u,0.).r*uSr.y); }
vec4 ssr(vec3 P,vec3 R,float dist,float j){ float len=1.5+dist*.6; vec4 a=uVQ*vec4(P,1.),b=uVQ*vec4(P+R*len,1.); if(b.w<.2){ float k=(a.w-.2)/(a.w-b.w); len*=k; b=mix(a,b,k); } vec2 u0=a.xy/a.w*.5+.5,du=b.xy/b.w*.5+.5-u0; du+=vec2(equal(du,vec2(0.)))*1e-6; vec2 tm=(step(vec2(0.),du)-u0)/du; float sm=min(1.,min(tm.x,tm.y)); vec2 res=vec2(textureSize(uZ,0)); float px=length(du*res)*sm; if(px<3.) return vec4(0.);
  float ia=1./a.w,ib=1./b.w,s0=0.,w0=a.w,hit=-1.; for(int i=0;i<18;i++){ float s=sm*pow((float(i)+.35+.65*j)/18.,1.45); if(s*px/sm<1.6) continue; float wr=1./mix(ia,ib,s),ws=zw(u0+du*s),d=wr-ws; if(d>.0025*wr+.003&&d<abs(wr-w0)*1.5+.035+.012*wr){ hit=s; break; } s0=s; w0=wr; } if(hit<0.) return vec4(0.);
  float lo=s0,hi=hit; for(int i=0;i<5;i++){ float m=.5*(lo+hi); if(1./mix(ia,ib,m)-zw(u0+du*m)>.0) hi=m; else lo=m; } float s=hi,k=s*a.w/(b.w-s*(b.w-a.w)); vec2 u=u0+du*s; vec4 q=uPV*vec4(P+R*len*k,1.); if(q.w<=0.) return vec4(0.); vec2 p=q.xy/q.w*.5+.5,e=min(min(u,1.-u),min(p,1.-p)); float f=smoothstep(0.,.07,min(e.x,e.y))*(1.-smoothstep(.72,1.,s)); if(f<=0.) return vec4(0.); vec3 c=textureLod(uPrev,p,0.).rgb; return vec4(min(c/max(1.-max(c.r,max(c.g,c.b)),.0035)/uExp,vec3(uSm)),f); }
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
`;
// sun through the roof openings. every opening owns a tile of the shadow map, seen along the rays, so the bars of the roof draw their own shade
export const SUNG = { nx: 9, ny: 5, hx: 1.34, hy: .73, tx: 352, ty: 192 };
const SUN = `
uniform highp sampler2DShadow uSunC; uniform highp sampler2D uSunD; uniform vec4 uSg; uniform vec4 uSv,uSc; uniform float uSy[5];
float sunVis(vec3 P,vec3 N,float seed,int taps){ if(uSc.a<.5) return 0.; float h=uSg.w-P.z; if(h<0.) return 0.; P+=N*(.005+.0065*(1.-N.z*N.z))+uSv.xyz*.006; h=uSg.w-P.z; vec2 r=P.xy+uSv.xy/uSv.z*h; float k=floor((r.x-uSg.x)/uSg.y+.5); if(k<uSv.w||k>=uSg.z) return 0.; float x=r.x-uSg.x-k*uSg.y; if(abs(x)>1.29) return 0.; float y=9.,j=0.; for(int i=0;i<5;i++){ float d=r.y-uSy[i]; if(abs(d)<abs(y)){ y=d; j=float(i); } } if(abs(y)>.68) return 0.;
  float w=h*.0047+.003; vec2 e=smoothstep(vec2(w),vec2(-w),abs(vec2(x,y))-vec2(1.22,.61)); float a=e.x*e.y; if(a<=.001) return 0.;
  vec2 s=1./(2.*vec2(1.34,.73)*vec2(9.,5.)),q=vec2((k+.5)/9.,(j+.5)/5.)+vec2(x,y)*s; float H=uSg.w+.13,z=1.-(P.z+.1)/H; float t0=seed*6.2831853,zb=0.,n=0.;
  // the sun is a disc: a look that starts m beside the ray only meets it high up, so what stands lower there is not in its way. without this a steep face shades itself
  float C=.6/(.0047*H); for(int i=0;i<6;i++){ float g=t0+float(i)*2.399963,m=sqrt((float(i)+.5)/6.)*w; float d=textureLod(uSunD,q+vec2(cos(g),sin(g))*m*s,0.).r; if(d<z-.0006-m*C){ zb+=(1.-d)*H-.1; n+=1.; } } if(n<.5) return a;
  float rr=clamp((zb/n-P.z)*.0047,.0035,w),v=0.; for(int i=0;i<taps;i++){ float g=t0+float(i)*2.399963,m=sqrt((float(i)+.5)/float(taps))*rr; v+=textureLod(uSunC,vec3(q+vec2(cos(g),sin(g))*m*s,z-.0006-m*C),0.); } return a*v/float(taps); }
vec3 sunSpec(vec3 N,vec3 V,vec3 F0,float ra,float nl,float nv){ vec3 H=normalize(V+uSv.xyz); float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.); ra=max(ra,.012); float a2=ra*ra,d=nh*nh*(a2-1.)+1.; float D=a2/(d*d),G=.5/(nl*(nv*(1.-ra)+ra)+nv*(nl*(1.-ra)+ra)+1e-4); return min((F0+(1.-F0)*pow(1.-vh,5.))*(D*G*nl),vec3(40.)); }
`;
// every shape is drawn from one big list. what stands where is read from two tables, so a whole pass is a single call: uVis holds one row with a number per draw (first
// entry, shape, light version) and below it the visible instances; uInst holds the shapes (place and size of the packing) and the 3x4 matrices of all instances
const INST = `
#ifdef MD
#define DID gl_DrawID
#else
uniform int uDid;
#define DID uDid
#endif
uniform highp sampler2D uInst; uniform highp usampler2D uVis; uniform float uClock; vec4 i0,i1,i2,i3,uSway; vec3 uLo,uEx; float uUS; int vFirst,iRow;
void inst(){ uint d=texelFetch(uVis,ivec2(DID,0),0).r; int a=int(d&65535u)+gl_InstanceID,id=int(texelFetch(uVis,ivec2(a&1023,1+(a>>10)),0).r),k=int((d>>16)&32767u)*3; iRow=id; ivec2 q=ivec2((id&255)<<2,${ROWS}+(id>>8));
  i0=texelFetch(uInst,q,0); i1=texelFetch(uInst,q+ivec2(1,0),0); i2=texelFetch(uInst,q+ivec2(2,0),0); i3=texelFetch(uInst,q+ivec2(3,0),0); if((d>>31)>0u&&i3.x>=0.) i3.x=-1.;
  vec4 e=texelFetch(uInst,ivec2(k&1023,k>>10),0),f=texelFetch(uInst,ivec2((k+1)&1023,(k+1)>>10),0); uLo=e.xyz; uUS=e.w; uEx=f.xyz; vFirst=int(f.w); uSway=texelFetch(uInst,ivec2((k+2)&1023,(k+2)>>10),0); uSway.w+=uClock; }
`;
// hung cloth moves a little in the air of the big fans. uSway: 1 banner held at both ends, 2 flag held at the top, 3 heavy vinyl held at the top; top; height; place in time
const SWAY = `
float swayX(vec2 q){ float h=clamp((uSway.y-q.y)/uSway.z,0.,1.),t=uSway.w,g=.55+.45*sin(t*.23+1.)*sin(t*.071); if(uSway.x>2.5) return .021*pow(h,1.35)*(sin(q.x*.9+h*2.2-t*.62)+.35*sin(q.x*2.3-h*3.+t*1.1+1.))*g; if(uSway.x<1.5) return .013*sin(h*3.14159)*(sin(t*.83+q.x*1.1)+.45*sin(t*1.9+q.x*2.6+h*3.))*g; return .050*pow(h,1.25)*(sin(q.x*1.9+h*3.2-t*1.05)+.42*sin(q.x*4.1-h*5.+t*1.73+1.)+.25*sin(q.x*7.3+h*2.-t*2.6))*g; }
`;
export const plantVS = HEAD + INST + SWAY + `
layout(location=0) in vec3 aP; layout(location=1) in uvec2 aMA; layout(location=2) in vec2 aN; layout(location=3) in vec2 aU;
#define aM aMA.x
uniform mat4 uVP; uniform vec3 uEye; uniform float uTime,uEM; layout(std140) uniform Mats { vec4 uMat[${NMAT * 2}]; }; uniform sampler2D uIrr; out vec3 vG;
#ifndef DAY
uniform sampler2D uIrrN;
#endif

invariant gl_Position;
out vec3 vP; out vec3 vN; out vec2 vU; out vec3 vE; flat out ivec2 vF; flat out float vS; // place, direction, picture place, light and two whole numbers. the rest is looked up per pixel
` + PROBE + LIT + `
vec3 hue(vec3 c,float y){ float r=1.+(c.g*2.-1.)*1.2,b=1.+(c.b*2.-1.)*2.4; return max(vec3(r,(1.-.2126*r-.0722*b)/.7152,b),0.)*y; }
void main(){ inst(); vec4 p=vec4(uLo+aP*uEx,1.); vec3 n=vec3(aN,1.-abs(aN.x)-abs(aN.y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); float wk=1.; if(uSway.x>.5&&uMat[int(aM)*2+1].w>2.5){ float s=swayX(p.yz); vec2 g=vec2(swayX(p.yz+vec2(.02,0.))-s,swayX(p.yz+vec2(0.,.02))-s)/.02; p.x+=s; n=normalize(normalize(n)-vec3(0.,g)*sign(n.x)); wk=1.-g.y*sign(n.x)*.9; } vP=vec3(dot(i0,p),dot(i1,p),dot(i2,p)); vN=normalize(vec3(dot(i0.xyz,n),dot(i1.xyz,n),dot(i2.xyz,n)));
  vF=ivec2(int(aM)|(i3.x<0.?256:0)|(i3.y!=0.||i3.z!=0.||i3.w!=0.?512:0)|((uSway.x>.5||i3.x<0.)&&i3.z>-.2?1024:0),iRow); vU=uMat[int(aM)*2+1].w>2.5?aU:aU*uUS; vS=i3.x<0.?fract(i3.z*7.13):fract(sin(i0.w*12.9898+i1.w*78.233+i2.w*37.7)*43758.547);
  float on=litAt(vP.x); vE=vec3(0.);
  if(i3.x>=0.||i3.w<0.){ int id=int(i3.x>=0.?i3.x:-1.-i3.w)+gl_VertexID-vFirst; ivec2 q=ivec2(id&2047,id>>11); { vec3 c=texelFetch(uIrr,q,0).rgb; vE+=hue(c,c.r*c.r*uEM)*DAYK(on); } 
#ifndef DAY
    if(on<1.){ vec3 c=texelFetch(uIrrN,q,0).rgb; vE+=hue(c,c.r*c.r*c.r*2.)*(1.-on); }
#endif
  }
  else { vE+=probe(uProbe,vP+vN*.12,vN)*DAYK(on);
#ifndef DAY
    if(on<1.) vE+=probe(uProbeN,vP+vN*.12,vN)*(1.-on);
#endif
    if(aMA.y>0u){ float a=float(aMA.y-1u)/254.; vec3 c=uMat[int(aM)*2].rgb; vE*=max(vec3(a),((a*(2.0404*c-.3324)-4.7951*c+.6417)*a+2.7552*c+.6903)*a); }
  }
  vE*=wk;
  { vec3 up=vec3(0.,0.,mix(.66,-.40,smoothstep(7.4,9.,vP.z))); float d=distance(vP,uEye); vG=up; if(d<13.){ vec2 q=(clamp((vP.xy-uPLo.xy)/(uPHi.xy-uPLo.xy),0.,1.)*(vec2(96.,60.)-1.)+.5)/vec2(96.,60.); float k=slab(vP.z)+.5; float L[6]; for(int i=0;i<6;i++){ vec3 c=vec3(0.); float z=(float(i)*7.+k)/42.; if(on>0.) c+=texture(uProbe,vec3(q,z)).rgb*on;
#ifndef DAY
    if(on<1.) c+=texture(uProbeN,vec3(q,z)).rgb*(1.-on);
#endif
    L[i]=dot(c,vec3(.2126,.7152,.0722)); } vec3 a=.5*vec3(L[0]-L[1],L[2]-L[3],L[4]-L[5]); float m=(L[0]+L[1]+L[2]+L[3]+L[4]+L[5])/6.; vG=mix(clamp(a/max(m+dot(a,vN),.3*m+1e-5),-1.4,1.4)*1.15,up,smoothstep(8.,13.,d)); } }
  gl_Position=uVP*vec4(vP,1.); }`;
// kind: 0 solid, 1 card, 2 decal, 3 clear. refl renders linear colour for the mirror pass
const BEAM = `vec3 beam(vec3 a,float v,float z){ float y=fract(uTime*.9+z),d=abs(v-y); return a*(.05+.55*exp(-d*60.)+.10*step(v,y)*exp(-(y-v)*5.)+.03*step(.5,fract(v*46.))); }`;
export const beamFS = HEAD + `in vec2 vU; flat in ivec2 vF; out vec4 o; layout(std140) uniform Mats { vec4 uMat[${NMAT * 2}]; }; uniform float uTime;\n` + BEAM + `\nvoid main(){ int m=(vF.x&255)*2; float k=uMat[m+1].w; if(k<1.25||k>1.35) discard; o=vec4(beam(uMat[m].rgb,vU.y,0.),0.); }`; // for the mirror picture
export const plantFS = (kind, refl, det = 1, { ssr = 1, sun = 1, mic = 1, taps = 10 } = {}) => HEAD + `

#ifdef DAY
#define vW 1.
#else
float vW;
#endif
in vec3 vP; in vec3 vN; in vec2 vU; in vec3 vE; in vec3 vG; flat in ivec2 vF; out vec4 o; layout(std140) uniform Mats { vec4 uMat[${NMAT * 2}]; }; uniform highp sampler2D uInst; vec4 vA,vB,vI;
uniform vec3 uEye; uniform float uTime,uGlow,uBias; uniform sampler2DArray uDet,uCol,uMic; uniform sampler2D uAtlas,uAtl2,uLive; flat in float vS;` + (kind === 1 ? ` uniform float uA2c;` : ``) + `
vec3 ink(vec3 c){ float q=max(c.b-max(c.r,c.g),0.); c+=q*vec3(.055,.135,0.); return mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.88)*.90+.0045; }   // no pigment is as pure as the colours of a screen
vec4 atl(vec2 u){ return u.x<0.?texture(uAtl2,vec2(-u.x,u.y),uBias):texture(uAtlas,u,uBias); } // two sheets of graphics, the second is reached with a negative u
const vec4 MK[${MIC.length}]=vec4[${MIC.length}](${MIC.map(m => `vec4(${m.slice(0, 4).map(x => x.toFixed(3)).join(',')})`).join(',')}); const vec3 MD[${MIC.length}]=vec3[${MIC.length}](${MIC.map(m => `vec3(${m[4].toFixed(3)},${m[5].toFixed(3)},${(m[6] / 1000).toFixed(5)})`).join(',')});
const float SC[16]=float[16](.8,2.6,1.7,4.,.98,1.,1.6667,.36454,5.,85.,.6667,9.,.8,.31,5.,.31); const float AM[16]=float[16](.045,.15,.085,.085,1.,1.,1.,1.,.9,.7,1.,.6,1.,1.,1.,1.);
` + LIT + TONE + ENV + (kind === 3 ? '' : SUN) + (!refl && ssr && (kind === 0 && det || kind === 3) ? SSR : '') + `
float gridCov(vec2 p,vec2 w,vec2 f){ f=max(f,1e-4); vec2 a=p+.5*f,b=p-.5*f; vec2 i=((floor(a)-floor(b))*w+min(fract(a),w)-min(fract(b),w))/f; i=clamp(i,0.,1.); return 1.-(1.-i.x)*(1.-i.y); }
` + (kind === 0 && det && !refl ? `// the light bars over the three benches in the tool room, as steel close under them shows them: added up along the bar. where the stored light says something is in the way, less of it
vec3 bars(vec3 p,vec3 n,vec3 v,vec3 t,vec3 b,float ax,float ay,vec3 E){ float nv=max(dot(n,v),.03),s=0.,e0=0.; const float w=1.95/8.; float gx=w*.5*t.x,gy=w*.5*b.x; for(int k=0;k<3;k++){ vec3 c=vec3(k==2?34.9:31.5,k==1?30.96:27.76,2.03); vec2 o=abs(p.xy-c.xy); if(o.x>1.5||o.y>1.3) continue;
    for(int i=0;i<8;i++){ vec3 l=c+vec3((float(i)-3.5)*w,0.,0.)-p; float d2=dot(l,l); l*=inversesqrt(d2); float nl=dot(n,l); if(nl<=0.||l.z<=0.) continue; float g=l.z*w*.15/d2; e0+=nl*g; vec3 h=normalize(l+v); float hz=max(dot(h,n),.05),q=.25/d2,X=ax*ax+gx*gx*q,Y=ay*ay+gy*gy*q,hx=dot(h,t)/hz,hy=dot(h,b)/hz,m=1.+hx*hx/X+hy*hy/Y; s+=g*nl/(3.14159*sqrt(X*Y)*m*m*hz*hz*hz*hz*2.*(nl*sqrt(nv*nv*(1.-Y)+Y)+nv*sqrt(nl*nl*(1.-Y)+Y))); } }
  return vec3(5.3,5.6,6.)*s*clamp(E.g/max(e0*5.6*.3183*.8,1e-5),0.,1.); }
` : '') + `vec3 screen(vec2 u){ // the video wall runs its own picture under the text
  if(vB.w>4.05&&u.y<.5){ vec2 p=vec2(u.x*4.44,u.y*2.); vec3 c=mix(vec3(.0022,.0022,.0025),vec3(.0135,.0052,.0020),smoothstep(-.2,1.6,p.y*.6+p.x*.16)); for(int i=0;i<9;i++){ float k=float(i); float x=p.x+k*.03; float w=.5+.30*sin(x*(.75+.05*k)+uTime*(.16+.012*k)+k*.42)+.13*sin(x*2.1-uTime*.23+k*.9); float d=abs(p.y-w); float f=fract(x*.21-uTime*(.05+.007*k)+k*.137),run=pow(f,18.)*smoothstep(1.,.945,f)*1.75; float q=.0030/(d+.0030); c+=mix(vec3(1.,.13,.008),vec3(1.,.42,.12),k/8.)*(q*(.16+1.5*run)+.0016*exp(-d*16.)); } vec2 g=abs(fract(p*vec2(9.,9.))-.5); c+=vec3(.022,.0085,.0032)*step(.485,max(g.x,g.y))*.35; vec4 t=texture(uLive,vec2(u.x,1.-u.y),uBias); return mix(c*1.15,t.rgb*.80,t.a); }
  return vB.w>4.05?texture(uLive,vec2(u.x,1.-u.y),uBias).rgb*1.05:atl(u).rgb*(1.05+.08*sin(uTime*2.+u.x*60.)); }
vec3 lights(){ // cycle bar round each press, pulses that follow the product, column rings
  if(vB.w>.15){ float d=abs(fract((vU.x-vI.w-uTime*.43)/vI.z+.5)-.5)*vI.z; float a=exp(-d*d*2.6); return mix(vec3(.85,.16,.004),vec3(1.,.27,.018),a)*(.40+.95*a)*1.35; }
  float c=fract((uTime-vI.w)/14.)*14.; float open=smoothstep(4.,4.6,c)*(1.-smoothstep(9.2,9.9,c)); float run=c>9.9?(c-9.9)/8.1:(c+4.1)/8.1; float u=1.-abs(vU.x*2.-1.); float on=smoothstep(run+.004,run-.004,u); float head=exp(-abs(u-run)*34.); vec3 a=mix(vec3(.62,.115,.004),vec3(1.,.27,.018),on)*(.34+.72*on)+vec3(1.,.62,.26)*head*1.5; vec3 b=vec3(1.,.80,.58)*(.75+.5*sin(uTime*5.)*sin(uTime*5.)); return mix(a,b,open)*1.5; }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.9898,78.233)),dot(i+vec2(1.,0.),vec2(12.9898,78.233)),dot(i+vec2(0.,1.),vec2(12.9898,78.233)),dot(i+1.,vec2(12.9898,78.233))))*43758.547); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
vec3 outside(vec3 d){ // what the high windows look out on: haze over the tree tops, a sky with thin cloud, far enough away to stay put as you walk
  float el=d.z,az=atan(d.y,d.x)*6.; float c=vn2(vec2(az*.7+3.,el*9.))*.55+vn2(vec2(az*1.7+9.,el*21.))*.30+vn2(vec2(az*4.1,el*43.))*.15; vec3 s=mix(vec3(1.,.985,.955)*1.9,vec3(.44,.67,1.)*1.45,smoothstep(.02,.60,el)); s=mix(s,vec3(1.,1.,.99)*2.3,smoothstep(.46,.70,c)*.75);
  float t=.050+.050*vn2(vec2(az*2.3,1.))+.030*vn2(vec2(az*7.1,2.))+.012*vn2(vec2(az*29.,3.)),w=max(fwidth(el)*1.5,.003); float l=vn2(vec2(az*34.,el*110.))*.6+vn2(vec2(az*83.,el*240.))*.4; vec3 g=mix(vec3(.030,.052,.020),vec3(.24,.31,.13),l*l)*(.6+5.*max(el,0.)); g=mix(g,vec3(.70,.78,.82),.20); return mix(s,g,smoothstep(t+w,t-w,el)); }
void look(){ int m=(vF.x&255)*2; vA=uMat[m]; vB=uMat[m+1]; vI=vec4((vF.x&256)!=0?-1.:0.,0.,0.,0.); if((vF.x&512)!=0) vI.yzw=texelFetch(uInst,ivec2(((vF.y&255)<<2)+3,${ROWS}+(vF.y>>8)),0).yzw;
  if(vB.z>0.&&vI.x<0.&&vI.w>0.&&vB.w<.05) vB.z*=vI.w; // faces brighten when someone comes close
  if(vB.z>0.&&vI.z>0.&&vB.w<.05){ float s=fract(uTime*(.35+.4*fract(vI.z*7.3))+vI.z); vB.z*=mix(.12,1.,step(.28,s)); }
#ifndef DAY
  vW=litAt(vP.x);
#endif
}
` + (kind === 3 ? BEAM : '') + `
void main(){ look();
` + (kind === 3 ? '  if(vI.y>0.&&vP.z>vI.y) discard;\n' : '') + `  vec3 bt=vec3(0.),Nq=vec3(0.); float rel=1.; vec3 N=normalize(vN),V=uEye-vP; float dist=length(V); V/=dist;` + (kind === 3 ? ' if(dot(N,V)<0.) N=-N;' : '') + ` vec3 base=vA.rgb; float rough=vA.a,metal=vB.x,alpha=1.; vec3 emit=vec3(0.);
` + (kind === 1 ? `
  if(dot(N,V)<0.) N=-N; vec2 fu=fwidth(vU),qe=vec2(vU.x/.085+vU.y/.040,vU.x/.085-vU.y/.040),fq=fwidth(qe);
  if(vB.w<2.05){ // open web of the bar joists, a filtered zigzag
    float per=.62,h=.60,x=abs(fract(vU.x/per)*2.-1.)*h,sl=2.*h/per,d=abs(vU.y-x)/sqrt(1.+sl*sl),fw=max(fu.x,fu.y); float r=.0135; float c=clamp((r-d)/max(fw,.0005)+.5,0.,1.)*min(1.,2.*r/max(fw,.0005)+.0); alpha=mix(c,.085,smoothstep(.10,.32,fw)); base*=.93; }
  else if(vB.w<2.15) alpha=gridCov(vU/vec2(.05,.10),vec2(.085,.045),fu/vec2(.05,.10));
  else alpha=gridCov(qe,vec2(.22),fq);
  if(alpha<.02) discard;` : '') + (kind === 2 ? `
  vec4 t=atl(vU); base=ink(t.rgb); alpha=t.a; vec2 ts=vec2(4096.,vU.x<0.?4096.:4864.); float tx=max(length(dFdx(vU)*ts),length(dFdy(vU)*ts)); if(tx<1.&&!(vU.x<0.&&vU.y<.285)){ float w=max(fwidth(alpha)*.75,.02); alpha=mix(alpha,clamp((alpha-.5)/w+.5,0.,1.),smoothstep(1.,.45,tx)); }` + (refl ? '' : `
  if(dist<16.){ vec3 a=abs(N); vec2 q=a.z>.7?vP.xy:a.x>.7?vP.yz:vP.xz; vec4 m=texture(uMic,vec3(q*15.6,0.),uBias),g=texture(uDet,vec3(q*.9,13.)); base*=1.+(m.b-.5)*1.4+(g.b-.5)*.10; rough=clamp(rough+(m.a-.5)+(g.a-.5)*.30,.1,1.); vec3 T=a.z>.7?vec3(1.,0.,0.):normalize(cross(vec3(0.,0.,1.),N)); vec3 B=cross(N,T); vec2 mn=(m.rg*2.-1.)*.7; N=normalize(N+T*mn.x+B*mn.y); }`) + ` if(vB.w>3.05){ emit=vec3(.66,.095,.004)*mix(.55,1.,vW); base=vec3(.72,.12,.008)*.25; alpha*=.62; } if(alpha<` + (refl ? '.5' : '.01') + `) discard;` : '') + (kind === 0 && det ? `
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vU),d2=dFdy(vU);
  if(vB.w>3.5){ emit=screen(vU)*mix(.36,1.,vW); base=vec3(.006); rough=.16; }
  else if(vB.w>2.95){ base=ink(atl(vU).rgb); rough=vB.w>3.01?vA.a:.72; }
  else { int K=int(vB.y/32.+.01); float Lf=vB.y-float(K)*32.; int L=int(Lf+.5); bool sw=MK[K].y<0.; vec2 uv=(sw?vU.yx:vU)*SC[L]; if(L==4) uv+=vec2(vS*3.7,floor(vS*7.99)*.125); else if(L==5) uv+=vS*vec2(5.3,2.9);
    vec4 t; if(L==7){ float bn=floor(uv.x*3.)+vS*31.; uv.y+=floor(fract(sin(bn*12.9898)*43758.547)*6.)/6.; float k_=SC[7]*exp2(uBias); t=textureGrad(uDet,vec3(uv,7.),d1*k_,d2*k_); } else t=texture(uDet,vec3(uv,Lf),uBias); if(L==4) base=texture(uCol,vec3(uv,0.),uBias).rgb; else if(L==5) base*=texture(uCol,vec3(uv,1.),uBias).rgb/vec3(.553,.381,.215); else { float tw=K==5?.9:K>16?.42:2.0078; base*=1.-tw*.49805+tw*t.b; } rough=clamp(rough+(t.a-.5)*(K==5||K>16?.2:.5),.04,1.);
    // boards stacked or lying singly: two sides show the flutes, the other two only the folds between the liners
    if(K==16&&abs(vN.z)<.6){ bool op=abs(vN.y)>abs(vN.x); float zz=vP.z/.0072,id=floor(zz),f=zz-id,fz=fwidth(zz),u=vP.x/.0078,fu=op?fwidth(u):0.,r1=fract(sin(id*12.9898)*43758.547); float me=smoothstep(.11,.05,abs(f-.5-.29*sin(u*6.2831853+r1*571.))),li=max(smoothstep(.13,.06,f),smoothstep(.87,.94,f)); float tn=op?mix(.62,mix(.26,1.,max(me,li)),1.-smoothstep(.16,.5,max(fz,fu))):mix(.94,1.-.42*smoothstep(.10,.02,min(f,1.-f)),1.-smoothstep(.16,.5,fz)); base*=tn*(1.+(r1-.5)*.16*(1.-smoothstep(.6,1.6,fz))); }
    vec3 a=cross(dp2,N),b=cross(N,dp1); vec3 T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20))*step(1e-12,dot(T,T)); float even=smoothstep(.05,.17,vA.a); vec2 nn=(t.rg*2.-1.)*AM[L]*smoothstep(.08,.34,vA.a+vB.x)*even*(K==5?.25:K>16?.12:1.); if(sw) nn=nn.yx; float mb=.5;
` + (mic ? `    if(K>0&&dist<26.){ vec4 k=MK[K]; float sk=abs(k.y); vec2 mu=(sw?vU.yx:vU)*sk+vS*vec2(7.31,3.17); vec2 e1=(sw?d1.yx:d1)*sk*exp2(uBias),e2=(sw?d2.yx:d2)*sk*exp2(uBias); vec4 m=textureGrad(uMic,vec3(mu,k.x),e1,e2); vec2 mn=(m.rg*2.-1.)*k.z; nn+=sw?mn.yx:mn; mb=m.b; base*=1.+(m.b-.5)*2.*k.w; rough=clamp(rough-MD[K].y*smoothstep(1.3,.25,sqrt(.5*(dot(dp1,dp1)+dot(dp2,dp2)))*2.4/MD[K].z)+(m.a-.5)*MD[K].x*(K==13?.55:1.),.04,1.); }
` : '') + `    float cv=0.; vec4 us=vec4(.5);   // glass and polished steel keep only a slow bend
    // sheet metal is never quite flat, and every surface keeps a little of its use: wipe marks, dust on ledges, a darker foot
    vec4 g1=texture(uDet,vec3(vU*.31+vS*vec2(3.1,5.7),13.)),g2=texture(uDet,vec3(vU.yx*1.13+vS*2.3,13.)); if(L==0||L==1){ nn+=(g1.rg*2.-1.)*(L==0?.030:.012)*(.08+.92*even); rough=clamp(rough+((g1.a-.5)*.26+(g2.a-.5)*.18)*(.25+.75*even),.05,1.); base*=1.+(g1.b-.5)*.09+(vS-.5)*.035*float(L==0); }
` + (mic ? `    if((K>0&&K<8||K==12||K>16)&&dist<18.){ mat2 M=mat2(.9553,.2955,-.2955,.9553)*(2.222*(vS<.5?1.:.87)); us=textureGrad(uMic,vec3(M*vU+vS*vec2(3.7,9.1),11.),M*d1*exp2(uBias),M*d2*exp2(uBias)); float ho=smoothstep(.44,.66,g2.b*.6+g1.b*.4+vS*.06-.03)*(K==3?.75:K==5||K>16?.10:K>3?.55:.62)*(vI.x<0.&&K<3?.42:1.); nn+=(us.rg*2.-1.)*vec2(1.)*ho; base*=1.+(us.b-.5)*2.*ho*(K==3&&us.b<.5?-.9:1.); rough=clamp(rough+(us.a-.5)*(.30+.45*ho),.04,1.); }
` : '') + `    float led=smoothstep(.55,.95,N.z)*step(.3,vP.z)*(.35+.65*g1.b); if(vI.x>=0.&&metal<.5&&L!=7){ led*=K>18?.2:1.; base=mix(base,vec3(.30,.285,.26),led*.20); rough=mix(rough,.85,led*.30); float ft=exp(-vP.z*7.)*(.3+g2.b*.9); base*=1.-.34*ft; }
    // paint wears first on its edges: tight outward bends lose it in patches, more so low down where things get knocked
    if(L==0&&metal<.5&&K!=13&&K!=2&&K<19&&vI.x>=0.){ vec3 N0=N,n1=dFdx(N0),n2=dFdy(N0); float pp=dot(dp1,dp1)+dot(dp2,dp2); cv=(dot(n1,dp1)+dot(n2,dp2))/max(pp,1e-10); float w=smoothstep(38.,90.,cv)*smoothstep(.0060,.0018,sqrt(pp)); float q=g2.b*.62+g1.b*.30+(mb-.5)*.5+vS*.05-smoothstep(.2,1.6,vP.z)*.045; float ch=w*smoothstep(.545,.60,q); float lu=dot(base,vec3(.3,.6,.1)); base=mix(base,lu>.35?base*vec3(.60,.585,.56):vec3(.33,.33,.325),ch*.85); rough=mix(rough,.46,ch*.7); base*=1.+w*.05; }
    if(metal>.5&&K!=13){ nn*=.34; rough=mix(rough,vA.a,L==1&&vA.a>.11?.85:.5); } vec3 Ng=N; N=normalize(N*sqrt(max(1.-dot(nn,nn),.05))+(T*nn.x+B*nn.y)*iv); rel=clamp(1.+dot(N-Ng,vG),.35,1.8); if(L==1){ vec2 lo=(g1.rg*2.-1.)*.007; Nq=normalize(Ng+(T*lo.x+B*lo.y)*iv); if(vA.a>.11) bt=T*inversesqrt(max(dot(T,T),1e-20))*(K==5&&vA.a>.3?.75:1.); } if(L==7) base*=1.+(g1.b-.5)*vec3(.10,.115,.16)+(g2.b-.5)*.05; }` : '') + (kind === 0 && !det ? `
  if(vB.w>3.5){ emit=screen(vU)*mix(.36,1.,vW); base=vec3(.006); } else if(vB.w>2.95){ base=ink(atl(vU).rgb); rough=vB.w>3.01?vA.a:.72; }` : '') + `
  if(vB.w<.05) emit+=vA.rgb*(vB.z<0.?-vB.z*(vB.z<-15.?max(LT.w,.004):smoothstep(.42,.58,vW)):vB.z); else if(vB.w<.25) emit+=lights()` + (refl ? `*mix(1.3,1.3,vW)` : ``) + `; else if(vB.w<.5){ emit=outside(-V)*mix(vec3(.008,.011,.018),vec3(1.),LT.w); base=vec3(0.); }
  vec3 E=vE*rel; float ly=dot(E,vec3(.2126,.7152,.0722));` + (kind === 3 ? ' E=mix(E,vec3(ly),.8);' : '') + `
  vec3 dx=dFdx(N),dy=dFdy(N); float al0=rough*rough,fn=dot(dx,dx)+dot(dy,dy),th=smoothstep(.015,.20,fn),w2=min((metal>.3?.15:.5)*fn,.16),wr=min(mix(.15,.9,th)*fn,.45),ra=min(1.,sqrt(al0*al0+w2)); rough=sqrt(ra);
  float nv=max(dot(N,V),.02); vec3 F0=mix(vec3(.04),base,metal); vec3 Nr=dot(Nq,Nq)>0.?Nq:N,Rs=reflect(-V,Nr),R=dot(bt,bt)>.5?reflect(-V,normalize(mix(Nr,normalize(V-bt*dot(V,bt)+Nr*1e-3),dot(bt,bt)>.9?.5:.10))):Rs; vec2 ab=brdf(rough,nv); float so=clamp(ly*mix(70.,3.1,vW)+.10,0.,1.); so=mix(so,1.,metal);
` + (refl || kind === 3 ? '' : `
  vec2 ao=aoAt(); E*=bounce(ao.x,base); so*=specOcc(nv,metal>.3?mix(ao.y,ao.x,.45):ao.y,rough);`) + `
  vec3 sp; eB=vA.a; if(metal>.3){ eK=.32; // bare metal. where it is brushed the shine is sharp round the grain and long across it. light from lamps close by that no picture holds comes as a streak too
    float an=dot(bt,bt),k=an>.9?1.:an>.5?.75:0.,cu=length(fwidth(normalize(vN)))/max(length(fwidth(vP)),1e-5),gr=mix(1.15,k>0.?.75:1.,smoothstep(3.,12.,cu)),wl=k>0.?w2:wr,a2=al0*al0*mix(1.,.1156,k),ax=min(1.,sqrt(a2+wl)),ay=min(1.,sqrt(al0*al0*mix(1.,4.41,k)+wl)),rn=sqrt(min(1.,sqrt(a2+wr)));   // a pipe only a few dots wide gets a softer look at the room, or it would sparkle while you walk
     float rl=mix(max(rn,mix(.45,.72,smoothstep(.10,.24,vA.a))),rn,vW);   // with the lights out the few lamps would draw hard white lines on every pipe
     vec3 T1=k>0.?normalize(bt-Nr*dot(bt,Nr)):normalize(cross(abs(Nr.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.),Nr)),B1=cross(Nr,T1);
    if(k>0.){ float j=mix(fract(ign(gl_FragCoord.xy+11.)+uAOp.w*.61803399),.5,th); sp=vec3(0.);   // a pipe a few dots wide keeps still
      const int NB=5-2*int(ENVS); const float wb=1./float(NB); for(int i=0;i<NB;i++){ float u=((float(i)+j)*2.*wb-1.)*.96,q=1./sqrt(1.-u*u),x=ay*u*q; vec3 h=normalize(Nr+B1*x),r=reflect(-V,h); r-=min(dot(r,Nr),0.)*2.*Nr; sp+=room(vP,r,rl*mix(1.,.5,vW),vW)*(gr*wb); sp+=1.25*wb*lamps(vP,r,reflect(-V,normalize(h+T1*(ax*q*.6))),reflect(-V,normalize(h+B1*(ay*q*q*q*.5*wb))),1.,.5); } }
    else { sp=room(vP,Rs,rl,vW)*gr+1.25*lamps(vP,Rs,reflect(-V,normalize(Nr+T1*(ax*.8))),reflect(-V,normalize(Nr+B1*(ay*.8))),3.4,.55); }
` + (kind === 0 && det && !refl ? `    vec3 bar=vP.x>29.5&&vP.x<36.9&&vP.y>26.6&&vP.y<32.&&vP.z<1.98?bars(vP,Nr,V,T1,B1,ax,ay,E):vec3(0.);
` : '') + `    vec3 em=envMean(N,vW); float er=ly/max(dot(em,vec3(.2126,.7152,.0722)),1e-4); if(er<1.) sp*=mix(pow(max(er,.004),.45),sqrt(max(er,.004))*mix(.28,1.,smoothstep(.30,.62,er)),vW);
#ifndef DAY
    else { float n=mix(9.,1.5,smoothstep(.15,.55,rn)),q=(n+1.)*.5*pow(max(dot(Rs,normalize(vG+Nr*.02)),0.),n); sp+=E*((1.-vW)*(1.-1./er)*mix(q,1.,k>0.?.6:.25)*mix(.42,.75,smoothstep(.5,6.,cu))); }   // it comes from where most of the light there comes from
#endif
` + (kind === 0 && det && !refl ? `    sp+=bar/max(ab.x+ab.y,.3);
` : '') + `  }   // shut away inside a machine it has little to show
  else sp=env(vP,R,rough,vW)` + (kind === 3 ? `*mix(.35,1.,vW)` : ``) + `; sp*=(F0*ab.x+ab.y)*so;
` + (!refl && ssr && (kind === 0 && det || kind === 3) ? `
  float rs=mix(vA.a,rough,.25),rm=metal>.3?.56:.38; if(uSr.w>.5&&rs<rm&&dist<20.` + (kind === 3 ? '&&vB.w<1.15' : '') + `){ vec3 wt=F0*ab.x+ab.y; if(max3(wt)>.028+.30*dot(base,vec3(.2126,.7152,.0722))*(1.-metal)){ vec2 g=gl_FragCoord.xy+uAOp.w*vec2(5.588238,3.71); vec3 r3=h3(g)-.5; uSm=mix(40.,3.,smoothstep(.10,.24,rs)); vec4 sr=ssr(vP+N*.004,normalize(Rs+r3*rough*rough*1.7+cross(Nr,bt)*r3.x*.14),dist,fract(ign(gl_FragCoord.xy)+uAOp.w*.61803399)); float dl=smoothstep(.30,.42,rs); sr.a*=smoothstep(rm,rm-.16,rs)*smoothstep(mix(20.,11.,dl),mix(14.,6.,dl),dist)*(dot(bt,bt)>.5?.7:1.); if(metal>.3) sr.a*=.7*smoothstep(1.5,.3,length(fwidth(normalize(vN)))/max(length(fwidth(vP)),1e-5)); sp=mix(sp,sr.rgb*wt*mix(1.,so,.35),sr.a); } }
` : '') + `
` + (kind === 3 ? `
  float hz=0.; if(vB.w<1.15&&dist<14.){ vec4 g=texture(uDet,vec3(vU*.62+vS*vec2(3.1,5.7),13.)),us=textureGrad(uMic,vec3(vU*2.1+vS*vec2(5.7,1.3),11.),dFdx(vU)*2.1*exp2(uBias),dFdy(vU)*2.1*exp2(uBias)); hz=smoothstep(.50,.80,g.b)*.022+smoothstep(.56,.90,us.b)*.16*smoothstep(.40,.65,g.a+.1); hz*=smoothstep(14.,8.,dist); sp*=1.-smoothstep(.50,.80,g.b)*.35; }   // wipe marks and hairlines only show on the pane when the light catches them
  float f=ab.y+.04*ab.x; vec3 c; if(vB.w>1.35){ c=vec3(0.);   // the shade a humanoid lays on the floor: what its body takes from the light of the hall, and the narrow dark line where a sole stands
    if(vI.z<-.5){ float q=length(vU),D=q*1.6; alpha=.138/(max(D,.17)*(D*D+2.56))*(1.-smoothstep(.45,1.,q)); }
    else if(vI.w<-.5){ vec2 e=abs(vU),p=e*vec2(.58,.40); float s=max(length(max(p-vec2(.315,.205),0.))-.040,0.); alpha=s<=0.?1.:.46*(1.-s/sqrt(s*s+vI.z*vI.z))*(1.-smoothstep(.72,1.,max(e.x,e.y))); }   // goods on the belts
    else { vec2 p=vU*vec2(.47,.39),k=clamp(p,vec2(-.092,-.008),vec2(.092,.008)); float s=max(length(p-k)-.040,0.),h=mix(vI.z,vI.w,smoothstep(-.09,.06,k.x)),h2=h*h+1e-6,u=h+.11,a1=.46*(s/sqrt(s*s+h2)-s/sqrt(s*s+u*u))*.26/(.26+s*1.3),g=h2/(h2+s*s),a2=g*sqrt(g)/(1.+pow(h/.045,1.6)); vec2 e=abs(vU); alpha=(1.-(1.-max(a1,0.))*(1.-a2))*(1.-smoothstep(.7,1.,max(e.x,e.y))); } }
  else if(vB.w>1.25){ c=beam(vA.rgb,vU.y,vI.z); alpha=0.; } else if(vB.w>1.15){ vec4 t=texture(uDet,vec3(vU*vec2(.62,.80)+vS*vec2(3.7,0.),12.),uBias); vec2 nn=(t.rg*2.-1.)*1.5; vec3 H=normalize(cross(vec3(0.,0.,1.),N)+vec3(1e-4,0.,0.)),n2=normalize(N+H*nn.x+vec3(0.,0.,1.)*nn.y); vec3 r2=reflect(-V,n2); vec2 ab2=brdf(.13,max(dot(n2,V),.02)); float w=clamp(t.b*2.2-.5,0.,1.); vec3 sR=env(vP,r2,.13,vW); sR=mix(vec3(dot(sR,vec3(.2126,.7152,.0722))),sR,.4); c=base*E*(.035+.13*w*w)+min(sR,vec3(9.))*(F0*ab2.x+ab2.y)*1.7*so; alpha=.05+.13*w*w+f*.4; } else if(vB.w>1.05){ c=base*E*(.05+hz)+sp*1.2; alpha=.50+hz; } else { c=base*E*(.02+hz)+sp; alpha=.02+hz; }
  vec3 s=enc(c*uExp); if(vB.w>1.25&&vB.w<1.35) o=vec4(s*.8,0.); else o=vec4(s,1.-(1.-alpha)*(1.-max3(s)));` : `
` + (sun ? `  { float nl=dot(N,uSv.xyz); if(nl>0.){ float sv=sunVis(vP,normalize(vN),`+(refl?'.3,1':'fract(ign(gl_FragCoord.xy)+uAOp.w*.61803399),'+taps)+`); if(sv>0.) { sp+=sunSpec(N,V,F0,ra,nl,nv)*uSc.rgb*sv; E+=uSc.rgb*nl*sv; } } }
` : '') + `  vec3 c=base*(1.-metal)*E+sp+emit; ` + (refl ? `o=vec4(c,1./(1.+max(vP.z,0.)));` : `
  o=finish(c,1.,vW);` + (kind === 2 ? ` o.a=alpha;` : kind === 1 ? ` o.a=uA2c>0.?floor(alpha/uA2c+fract(ign(gl_FragCoord.xy+3.)+uAOp.w*.61803399))*uA2c:alpha;` : ` o.a=(vF.x&1024)!=0?1.:0.;`))) + ` // what moves is marked for the pass that lays the frames over each other
}`;
// way of the floor scrubber: middle, half sizes, radius of the corners, speed. motion.js drives it, the floor below knows from the clock where it is wet
export const SCRUB = [-34.2, 9.35, 7.6, 1.7, 1.3, .75];
const WET = (([x, y, hx, hy, r, v]) => { const f = q => { const t = String(q); return /[.e]/.test(t) ? t : t + '.'; }, A = +(hx - r).toFixed(4), B = +(hy - r).toFixed(4), H = +(2 * A + 2 * B + Math.PI * r).toFixed(5); return `{ vec2 k=vP-vec2(${f(x)},${f(y)}); if(abs(k.x)<${f(+(hx + .6).toFixed(3))}&&abs(k.y)<${f(+(hy + .6).toFixed(3))}){ const float A=${f(A)},B=${f(B)},R=${f(r)},H=${f(H)}; vec2 e=abs(k)-vec2(A,B); float d=abs(length(max(e,0.))+min(max(e.x,e.y),0.)-R),s0=uTime*${f(v)}-.8; if(k.x<0.){ k=-k; s0-=H; } float cy=clamp(k.y,-B,B),s=k.x<A?(k.y<0.?k.x:H-k.x):A+B+R*1.570796+cy+R*atan(k.y-cy,k.x-A),g=mod(s0-s,2.*H),w=exp(-g/7.5)*1.25-(tl.g*.5+fine.r*.3+mc.g*.3-.42); w=smoothstep(0.,.34,w)*smoothstep(.478,.446,d+(fine.b-.5)*.012)*smoothstep(0.,.03,g); base*=1.-.30*w; rough=mix(rough,.125+(tl.g-.5)*.05,w*.9); gls=mix(gls,1.15,w*.7); mw*=1.-.6*w; } }`; })(SCRUB);
export const floorVS = HEAD + `layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uRect; invariant gl_Position; out vec2 vP; void main(){ vP=mix(uRect.xy,uRect.zw,aP); gl_Position=uVP*vec4(vP,0.,1.); }`;
export const floorFS = (mirror, taps = 14) => HEAD + `
in vec2 vP; out vec4 o; uniform vec3 uEye; uniform vec4 uRect,uLens; uniform vec2 uRes; uniform mat4 uVP;
#ifndef DAY
uniform sampler2D uLyN,uLcN;
#endif
uniform sampler2D uLy,uLc,uMacro,uTile,uMarks,uCrack,uRefl; uniform sampler2DArray uMic; uniform vec4 uBox[36]; uniform int uNB; uniform float uTime,uBias; uniform vec4 uFl[3]; uniform vec3 uCur;
` + LIT + TONE + ENV + SUN + `
float line(float x,float w,float f){ return clamp((w-abs(x))/f+.5,0.,1.)*min(1.,2.*w/f); } float px(float x){ return max(length(vec2(dFdx(x),dFdy(x))),1e-4); }
void main(){
  vec2 q=(vP-uRect.xy)/(uRect.zw-uRect.xy); vec3 P=vec3(vP,0.),V=uEye-P; float dist=length(V); V/=dist; float nv=max(V.z,.012);
  // concrete: one slab texture laid in two directions, mixed by the wide map so it never repeats
  vec3 mc=texture(uMacro,q).rgb; vec2 u=vP*.31,u2=mat2(.788,-.616,.616,.788)*vP*.273+.37; vec3 t1=texture(uTile,u,uBias).rgb,t2=texture(uTile,u2,uBias).rgb; float mx=smoothstep(.46,.54,mc.b+(t1.b-.5)*.25); vec3 tl=mix(t1,t2,mx); vec3 fine=texture(uTile,vP*1.27,uBias).rgb;
  float tone_=(mc.r-.5)*.42+(tl.r-.5)*1.75+(fine.r-.5)*.55; vec3 base=vec3(.200,.198,.187)*exp(tone_*1.25); base*=mix(vec3(1.),vec3(1.035,1.,.94),mc.b);
  float rough=.262+(mc.g-.5)*.20+(tl.g-.5)*.30+(fine.g-.5)*.10; float gls=clamp(1.-(tl.g-.5)*1.5-(fine.g-.5)*.7,.25,1.5);   // pores and hairlines take the shine out of a reflection
  vec2 mw=vec2(0.); if(dist<30.){ vec2 a=mat2(.974,-.225,.225,.974)*vP*5.56,b=mat2(.565,.825,-.825,.565)*vP*2.13; vec2 dx=dFdx(vP),dy=dFdy(vP); float bi=exp2(uBias); vec4 m1=textureGrad(uMic,vec3(a,7.),mat2(.974,-.225,.225,.974)*dx*5.56*bi,mat2(.974,-.225,.225,.974)*dy*5.56*bi),m2=textureGrad(uMic,vec3(b,7.),mat2(.565,.825,-.825,.565)*dx*2.13*bi,mat2(.565,.825,-.825,.565)*dy*2.13*bi); base*=max(1.+(m1.b-.5)*1.15+(m2.b-.5)*1.05,.15); rough+=(m1.a-.5)*.16+(m2.a-.5)*.14; gls*=clamp(1.-(m1.a-.5)*1.1-(m2.a-.5)*.9,.3,1.5); mw=(m1.rg+m2.rg-1.); }
  vec2 j=mod(vP-vec2(-60.96,-18.288)+3.048,6.096)-3.048; float jw=.0028+.0016*fine.r; float jn=max(line(j.x+(tl.b-.5)*.004,jw,px(vP.x)),line(j.y+(tl.b-.5)*.004,jw,px(vP.y))); float je=exp(-min(abs(j.x),abs(j.y))*34.); base*=1.-.78*jn; base*=1.-.10*je; rough+=.25*jn;
  vec2 ck=texture(uCrack,q).rg; float cd=(ck.r-.50196)*.3542,cn=line(cd+(fine.b-.5)*.004,.0009+.0016*ck.g,px(cd))*smoothstep(.02,.30,ck.g); base*=1.-.70*cn*ck.g; base*=1.-.07*ck.g*exp(-abs(cd)*70.); rough+=.2*cn;
  vec2 mk=texture(uMarks,q).rg; float fm=max(fwidth(q.x)*3521./12.*.5,.012); float wear=smoothstep(.30,.60,tl.g*.55+fine.r*.45+(mc.g-.5)*.4); vec2 me=(mk-.5)*.375+(fine.b-.5)*.0035; fm*=.375; float wt=smoothstep(-fm,fm,me.r)*mix(.66,.97,wear),cb=smoothstep(-fm,fm,me.g)*mix(.70,.97,wear);
  // painted lines are driven over: small chips, most of them along the edges, rubber streaks across, dirt that settles on the rim of the paint
  float grime=1.; vec2 wx=dFdx(vP),wy=dFdy(vP); if(max(wt,cb)>.004){ vec3 pf=textureGrad(uTile,vP*3.7+.17,wx*3.7,wy*3.7).rgb; const vec2 A=vec2(.42,7.),B=vec2(7.,.42); float s1=textureGrad(uTile,vP*A+.4,wx*A,wy*A).r,s2=textureGrad(uTile,vP*B+.7,wx*B,wy*B).r,ed=exp(-max(max(me.r,me.g),0.)/.010),ch=smoothstep(.105,.145,(pf.g-.5)*.62+(fine.g-.5)*.5+(mc.g-.5)*.45+ed*.055),sc=max(smoothstep(.535,.60,s1),smoothstep(.535,.60,s2)); wt*=1.-.92*ch; cb*=1.-.92*ch; grime=(1.-.42*sc)*(1.-.15*ed)*(.75+.5*pf.r); }
  base=mix(base,vec3(.66,.66,.63)*(.80+.40*tl.r)*grime,wt); base=mix(base,vec3(.735,.205,.012)*(.72+.56*tl.r)*grime,cb); float tape=max(wt,cb); rough=mix(rough,.34+(tl.g-.5)*.2,tape*.8);
  // the floor scrubber leaves a thin film of water behind it that dries in patches
  ` + WET + `
  float on=litAt(vP.x),y=0.; vec3 E=vec3(0.); { float l=texture(uLy,q).r+(fract(ign(gl_FragCoord.xy)+uAOp.w*.61803399)-.5)/255.; l*=l*4.; y+=l*on; vec2 c2=texture(uLc,q).rg*2.-1.; float r=1.+c2.x*1.2,b=1.+c2.y*2.4; E+=vec3(r,(1.-.2126*r-.0722*b)/.7152,b)*l*DAYK(on)*mix(` + (mirror ? '.35' : '4.') + `,1.,on); } 
#ifndef DAY
  if(on<1.){ float l=max(texture(uLyN,q).r+(fract(ign(gl_FragCoord.xy)+uAOp.w*.61803399)-.5)/255.,0.); l*=l*l*2.*(1.-on); y+=l; vec2 c2=texture(uLcN,q).rg*2.-1.; float r=1.+c2.x*1.2,b=1.+c2.y*2.4; E+=max(vec3(r,(1.-.2126*r-.0722*b)/.7152,b),0.)*l; }
#endif
 
  vec3 glow=vec3(0.); vec2 fp=fwidth(vP); float cr=length(vP-uCur.xy),cf=fwidth(cr)+.002;
  // glow of the conveyor light ribbons, then guide lights set in the mover lanes
  for(int i=0;i<2;i++){ vec4 f=uFl[i]; if(vP.x<f.y&&vP.x>-43.9){ float dy=(vP.y-f.x)*uFl[2][i]; float d=abs(fract((f.y-vP.x-f.w-uTime*.43)/f.z+.5)-.5)*f.z; glow+=vec3(.0105,.0030,.0005)*(1.5*exp(-d*d*.8)-.45)*smoothstep(-.35,.45,dy)/(1.+dy*dy*2.); } }
  if(vP.y>42.&&vP.x>-63.&&vP.x<22.){ for(int i=0;i<2;i++){ float ly=i==0?43.3:46.3,s=i==0?-1.:1.; vec2 k=vec2(mod(vP.x,1.5)-.75,vP.y-ly); float ph=fract((floor(vP.x/1.5)*1.5*s-uTime*4.2)/18.); float b=.35+2.6*pow(1.-ph,6.); float r=length(k),fw=fp.y+fp.x*.3; float in_=clamp((.042-r)/fw+.5,0.,1.)*min(1.,.08/fw); glow+=vec3(1.,.42,.12)*b*(in_*4.2+.04*exp(-r*r*30.)); base=mix(base,vec3(.05),clamp((.055-r)/fw+.5,0.,1.)*(1.-in_)*.8); } }
  if(uCur.z>0.){ float r=cr,f=cf; glow+=vec3(1.,.50,.20)*uCur.z*(smoothstep(f,0.,abs(r-.23)-.014)*2.4+smoothstep(f,0.,r-.035)*2.+exp(-r*r*14.)*.10); }
  vec2 a2=aoAt(); float ao=1.; for(int i=0;i<uNB;i++){ vec4 a=uBox[i*3],d=uBox[i*3+1],g=uBox[i*3+2]; vec2 l=vP-a.xy; if(dot(l,l)>9.) continue; vec2 k=vP-g.xy; glow+=vec3(1.,.30,.05)*g.z*mix(.4,.5,on)*(exp(-dot(k,k)*26.)*1.2+exp(-dot(k,k)*3.)*.14); l=vec2(d.x*l.x+d.y*l.y,-d.y*l.x+d.x*l.y); vec2 e=abs(l)-a.zw; float s=length(max(e,0.))+min(max(e.x,e.y),0.); float in_=smoothstep(.10,-.16,s); float o_=max(s,0.); ao*=1.-d.z*max(.90*in_,.22*exp(-o_*8.)); ao*=1.-d.w*.45*exp(-o_*1.3); glow+=vec3(.62,.27,.10)*exp(-o_*5.)*(1.-in_)*mix(.12,.16,on); }
  E*=bounce(ao*mix(1.,a2.x,.45),base); rough=clamp(rough,.12,.8);
  vec3 L; ` + (mirror && taps > 8 ? `
  // the mirrored room, spread over the gloss lobe: long along the view, narrow across it. every ray looks for what it meets first, low things, then what is as high as a machine, then the roof, so a light close by draws a narrow streak and the roof a wide one
  float al=rough*rough,aq=al*al,gv=sqrt(aq+(1.-aq)*nv*nv),wS=0.,sc=uLens.x*uRes.y*uLens.z; vec2 Vh=V.xy/max(length(V.xy),1e-4),tw=(tl.bb-.5)*.006+mw*.03; float n0=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))+uLens.y*.61803399); L=vec3(0.); vec4 c0=uVP*vec4(P,1.); const int NT=${taps};
#define SEEN(t) (c0.xy+c1.xy*(t))/(c0.w+c1.w*(t))*.5+.5
#define LOW(q,l) textureLod(uRefl,clamp(q,.002,.998),l).a
#define FAR(e,t) clamp(1./max(e,.05)-1.,.03,t)
  for(int i=0;i<NT;i++){ float u=((float(i)+n0)/float(NT)*2.-1.)*.98,x=al*1.6*u/sqrt(1.-u*u),q3=(2.56*aq+x*x)/(aq+x*x); vec3 hN=normalize(vec3(Vh*x+tw,1.)),r=reflect(-V,hN); float vh=dot(V,hN); if(r.z<.004||vh<=0.) continue; float w=q3*sqrt(q3)*vh/hN.z*2.*r.z/(r.z*gv+nv*sqrt(aq+(1.-aq)*r.z*r.z)),lt=2.*sqrt(x*x+al*al)*nv*sc,gp=1.6*al*sc/float(NT)*2./max((1.-u*u)*sqrt(1.-u*u),.06),left=1.; vec4 c1=uVP*vec4(r.xy/r.z,-1.,0.);
    for(int f=0;f<3;f++){ float t=f==0?1.15:f==1?3.4:9.2,e=LOW(SEEN(t),3.),a=f==0?smoothstep(.24,.40,e):f==1?smoothstep(.15,.215,e):1.; if(a<.01) continue; float H=FAR(e,t); H=FAR(LOW(SEEN(H),2.),t); vec2 p=SEEN(H); float ray=H/r.z,k=ray/(ray+dist); p.y=abs(p.y); if(p.y>1.) p.y=2.-p.y;
      L+=min(textureLod(uRefl,clamp(p,.002,.998),clamp(log2(max(max(lt*.75,gp)*k,1.)),0.,6.)).rgb,vec3(18.))*(w*left*a); left*=1.-a; if(left<.01) break; } wS+=w; } L/=max(wS,1e-4);` : mirror ? `
  // the mirrored room, spread over the gloss lobe: long along the view, narrow across it, tighter close to contact
  vec2 s=gl_FragCoord.xy/uRes; float al=rough*rough,h=1./max(textureLod(uRefl,s,4.).a,.05)-1.; float ray=max(h,.04)/max(nv,.035),k=ray/(ray+dist); float n0=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))+uLens.y*.61803399); vec2 wob=((tl.bb-.5)*vec2(.006,.02)+mw*vec2(.05,.10))*k; L=vec3(0.); const int NT=${taps}; for(int i=0;i<NT;i++){ float u=((float(i)+n0)/float(NT)*2.-1.)*.97,x=al*u/sqrt(1.-u*u); float dv=2.*atan(x)*k*uLens.x,lat=2.*sqrt(x*x+al*al)*nv*k*uLens.x*uRes.y*uLens.z; float gap=al*k*uLens.x*uRes.y*uLens.z/float(NT)*2./max((1.-u*u)*sqrt(1.-u*u),.08); vec2 p=s+wob+dv*vec2(sin(uLens.w)*uRes.y/uRes.x,cos(uLens.w)); p.y=abs(p.y); if(p.y>1.) p.y=2.-p.y; L+=min(textureLod(uRefl,clamp(p,.002,.998),clamp(log2(max(max(lat*.75,gap),1.)),0.,6.)).rgb,vec3(18.)); } L/=float(NT);` : `
  vec3 n=normalize(vec3((tl.bb-.5)*.01,1.)); L=env(vec3(vP,.02),reflect(-V,n),max(rough,.2),on);`) + `
  vec2 ab=brdf(rough,nv); float F=(.042*ab.x+ab.y)*1.05; float so=` + (mirror ? '1.' : 'clamp(y*mix(60.,2.6,on)+.25,0.,1.)*mix(1.,ao*a2.y,.7)') + `;
  float sv=sunVis(P,vec3(0.,0.,1.),fract(ign(gl_FragCoord.xy)+uAOp.w*.61803399),${taps}); vec3 Sd=uSc.rgb*(uSv.z*sv);
  vec3 c=base*(E+glow+Sd)+glow*.04+L*F*so*gls*(1.-.7*jn)*(1.-.6*cn); o=finish(c,1.,on); o.a=0.; }`;
export const quadVS = HEAD + `out vec2 vU; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; vU=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
export const downFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec4 uPx; void main(){ vec2 h=uPx.xy; float l=uPx.z; // 13 tap filter for the mirror chain
  vec4 a=textureLod(uT,vU,l)*.2; a+=(textureLod(uT,vU+h*vec2(1.,0.),l)+textureLod(uT,vU-h*vec2(1.,0.),l)+textureLod(uT,vU+h*vec2(0.,1.),l)+textureLod(uT,vU-h*vec2(0.,1.),l))*.12; a+=(textureLod(uT,vU+h,l)+textureLod(uT,vU-h,l)+textureLod(uT,vU+h*vec2(1.,-1.),l)+textureLod(uT,vU-h*vec2(1.,-1.),l))*.08; o=a; }`;
// ---- camera ----
// first pass for contact shade: view depth and surface direction
export const preVS = HEAD + INST + SWAY + `layout(location=0) in vec3 aP; layout(location=2) in vec2 aN; uniform mat4 uVP; invariant gl_Position; out vec3 vN; flat out float vI;
void main(){ inst(); vec4 p=vec4(uLo+aP*uEx,1.); bool cl=uSway.x>.5; if(cl) p.x+=swayX(p.yz); vec3 P=vec3(dot(i0,p),dot(i1,p),dot(i2,p)); vec3 n=vec3(aN,1.-abs(aN.x)-abs(aN.y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); vN=vec3(dot(i0.xyz,n),dot(i1.xyz,n),dot(i2.xyz,n)); vI=(cl||i3.x<0.)&&i3.z>-.2?1.:0.; gl_Position=uVP*vec4(P,1.); }`;
export const preFS = HEAD + `in vec3 vN; flat in float vI; layout(location=0) out vec4 o; layout(location=1) out vec4 m; void main(){ o=vec4(normalize(vN)*.5+.5,vI); m=vec4(9.,9.,0.,0.); }`;
// where a moving part was one frame ago, as a step across the screen. drawn on top of the first pass, into the same picture
export const velVS = preVS.replace('uniform mat4 uVP;', 'uniform mat4 uVP,uNow,uWas; uniform int uOld; out vec4 vA; out vec4 vB;').replace(/}$/, `int o=uOld+int(-1.-i3.x); ivec2 q=ivec2((o&255)<<2,${ROWS}+(o>>8)); vA=uNow*vec4(P,1.); vB=uWas*vec4(dot(texelFetch(uInst,q,0),p),dot(texelFetch(uInst,q+ivec2(1,0),0),p),dot(texelFetch(uInst,q+ivec2(2,0),0),p),1.); }`);
export const velFS = preFS.replace('flat in float vI;', 'flat in float vI; in vec4 vA; in vec4 vB;').replace('m=vec4(9.,9.,0.,0.);', 'm=vec4((vA.xy/vA.w-vB.xy/vB.w)*.5,0.,1.);');
// the depth of the fixed parts, put back over one tile
export const depthFS = HEAD + `uniform sampler2D uT; void main(){ gl_FragDepth=texelFetch(uT,ivec2(gl_FragCoord.xy),0).r; }`;
export const sunVS = HEAD + INST + `layout(location=0) in vec3 aP; layout(location=1) in uint aM; layout(location=3) in vec2 aU; uniform mat4 uVP; layout(std140) uniform Mats { vec4 uMat[${NMAT * 2}]; }; out vec2 vU; flat out float vK;
void main(){ inst(); vec4 p=vec4(uLo+aP*uEx,1.); vec3 P=vec3(dot(i0,p),dot(i1,p),dot(i2,p)); vU=aU*uUS; vK=uMat[int(aM)*2+1].w; gl_Position=uVP*vec4(P,1.); }`;
export const sunFS = (card) => HEAD + `in vec2 vU; flat in float vK; out vec4 o; void main(){ ` + (card ? `if(vK<2.05){ float x=abs(fract(vU.x/.62)*2.-1.)*.60,sl=1.2/.62; if(abs(vU.y-x)/sqrt(1.+sl*sl)>.0135) discard; } else if(vK<2.15){ vec2 f=fract(vU/vec2(.05,.10)); if(f.x>.085&&f.y>.045) discard; } else { vec2 q=fract(vec2(vU.x/.085+vU.y/.040,vU.x/.085-vU.y/.040)); if(q.x>.22&&q.y>.22) discard; } ` : '') + `o=vec4(1.); }`;
export const topVS = HEAD + INST + `layout(location=0) in vec3 aP; uniform mat4 uVP; out float vZ; void main(){ inst(); vec4 p=vec4(uLo+aP*uEx,1.); vec3 P=vec3(dot(i0,p),dot(i1,p),dot(i2,p)); vZ=P.z; gl_Position=uVP*vec4(P,1.); }`;
export const topFS = HEAD + `in float vZ; out vec4 o; void main(){ o=vec4(vZ,-vZ,vZ,-vZ); }`; // red green: goods and movers. blue alpha: robots and what they carry
export const prefloorFS = HEAD + `in vec2 vP; layout(location=0) out vec4 o; layout(location=1) out vec4 m; void main(){ o=vec4(.5,.5,1.,0.); m=vec4(9.,9.,0.,0.); }`;
const VIEWZ = `uniform sampler2D uD,uN; uniform vec4 uPj; float zAt(vec2 u){ float d=textureLod(uD,u,0.).r; return uPj.z*uPj.w/(uPj.w-d*(uPj.w-uPj.z)); } vec3 vpos(vec2 u,float z){ return vec3((u*2.-1.)*uPj.xy,-1.)*z; }
`;
// horizon based contact shade with a cosine weight
export const aoFS = (AOS, AOT) => HEAD + `in vec2 vU; out vec4 o; uniform vec4 uPx,uAp,uTR; uniform mat3 uV3; uniform vec3 uEy; uniform sampler2D uTop;
` + VIEWZ + `
// share of the ceiling light that moving parts take away here: two turned slices, both ways, three steps out
float below(vec3 P,vec3 N,float a,float j){ if(uTR.w<.5) return 1.; P+=N*.035; vec2 c=(P.xy-uTR.xy)*uTR.z+.5; vec2 e=abs(c-.5); if(max(e.x,e.y)>.49) return 1.; float s=0.,w=0.; for(int i=0;i<4;i++){ float t=a+1.5707963*float(i); vec2 d=vec2(cos(t),sin(t)); float k=max(.8*N.z+.6*dot(d,N.xy),0.); w+=k; if(k<=0.) continue; vec2 lo=vec2(1.),hi=vec2(0.); for(int q=0;q<4;q++){ float r=(float(q)+j)/4.; r=.03+1.75*r*r; vec4 h=textureLod(uTop,c+d*r*uTR.z,0.); vec2 up=h.xz-P.z,dn=max(-h.yw-P.z,0.),u2=up*up,d2=dn*dn; bvec2 b=greaterThan(up,vec2(.03)); hi=mix(hi,max(hi,u2/(u2+r*r)),b); lo=mix(lo,min(lo,d2/(d2+r*r)),b); } vec2 w2=max(hi-lo,0.); s+=k*(w2.x+w2.y-(w2.x*w2.y>0.?max(min(hi.x,hi.y)-max(lo.x,lo.y),0.):0.)); } return 1.-(w>0.?s/w:0.)*uTR.w*mix(.42,1.,clamp(N.z*1.4,0.,1.)); }
float arc(float h0,float h1,float n,float cn){ float a0=-acos(clamp(h1,-1.,1.)),a1=acos(clamp(h0,-1.,1.)); a0=n+clamp(a0-n,-1.5707963,1.5707963); a1=n+clamp(a1-n,-1.5707963,1.5707963); return (cn+2.*a0*sin(n)-cos(2.*a0-n)+cn+2.*a1*sin(n)-cos(2.*a1-n))*.25; }
void main(){ float z=zAt(vU); if(z>90.){ o=vec4(1.,z,1.,1.); return; } vec3 P=vpos(vU,z*.998),V=normalize(-P),N=normalize(uV3*(textureLod(uN,vU,0.).rgb*2.-1.)); bool fx=textureLod(uN,vU,0.).a<.5; float R=uAp.x,rp=min(R/(z*uPj.y*2.),.22); vec2 as=vec2(uPx.x/uPx.y,1.); ivec2 g=ivec2(gl_FragCoord.xy); float n0=fract(52.9829189*fract(dot(vec2(g),vec2(.06711056,.00583715)))),n1=fract(n0+uAp.y*.75487767),n2=fract(.25*float((g.y-g.x)&3)+n0*.25+uAp.y*.56984029); float vis=0.,vi2=0.; const int S=${AOS},T=${AOT}; // for shine a thing well in front counts as thin: a rail does not black out what is seen past it
  for(int s=0;s<S;s++){ float ph=(float(s)+n1)*3.14159265/float(S); vec2 dr=vec2(cos(ph),sin(ph)); vec3 D=vec3(dr,0.),O=D-dot(D,V)*V,A=normalize(cross(O,V)),pn=N-A*dot(N,A); float sg=sign(dot(O,pn)),pl=max(length(pn),1e-4),cn=clamp(dot(pn,V)/pl,0.,1.),n=sg*acos(cn); float l0=cos(n+1.5707963),l1=cos(n-1.5707963),h0=l0,h1=l1,g0=l0,g1=l1;
    for(int t=0;t<T;t++){ float q=(float(t)+n2)/float(T); q=q*q*.985+.015; vec2 du=dr*as*q*rp; for(int k=0;k<2;k++){ vec2 u=vU+(k==0?du:-du); vec3 d=vpos(u,zAt(u))-P; float L=length(d); float w=clamp(1.-(L-R*.35)/(R*.65),0.,1.),c=dot(d,V)/max(L,1e-4),m=fx?mix(uAp.w,1.,textureLod(uN,u,0.).a):1.,wt=clamp(1.-(length(vec3(d.xy,d.z*4.))-R*.35)/(R*.65),0.,1.); if(k==0){ h0=max(h0,mix(l0,c,wt)); g0=max(g0,mix(l0,mix(l0,c,w),m)); } else { h1=max(h1,mix(l1,c,wt)); g1=max(g1,mix(l1,mix(l1,c,w),m)); } } }
    vis+=pl*arc(g0,g1,n,cn); vi2+=pl*arc(h0,h1,n,cn); }
  vec2 v2=mix(vec2(1.),pow(clamp(vec2(vis,vi2)/float(S),0.,1.),vec2(uAp.z)),smoothstep(80.,45.,z)); if(z<48.) v2*=mix(below(uEy+P*uV3,textureLod(uN,vU,0.).rgb*2.-1.,n1*1.5707963,n2),1.,smoothstep(34.,48.,z)); o=vec4(v2.x,z,v2.y,1.); }`;
export const aoblurFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT; void main(){ ivec2 g=ivec2(gl_FragCoord.xy),m=textureSize(uT,0)-1; vec3 c=texelFetch(uT,g,0).rgb; vec2 s=vec2(0.); float w=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec3 t=texelFetch(uT,clamp(g+ivec2(x,y),ivec2(0),m),0).rgb; float k=exp(-abs(t.g-c.g)/c.g*55.)*exp(-float(x*x+y*y)*.18); s+=t.rb*k; w+=k; } s/=w; o=vec4(s.x,c.g,s.y,1.); }`;
// frames are laid over each other: still parts keep gaining detail, moving parts follow at once
export const taaFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT,uH,uD,uV; uniform mat4 uRe; uniform vec4 uPx,uJ; // uPx 1/w 1/h of the screen, frames kept, history ok. uJ shift of this frame and its own size
vec3 yc(vec3 c){ return vec3(.25*c.r+.5*c.g+.25*c.b,.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b); } vec3 rg(vec3 c){ float t=c.x-c.z; return vec3(t+c.y,c.x+c.z,t-c.y); }
vec4 hist(vec2 u){ vec2 s=1./uPx.xy,p=u*s,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2; vec2 t0=(c-1.)*uPx.xy,t3=(c+2.)*uPx.xy,t12=(c+w2/w12)*uPx.xy; vec4 r=textureLod(uH,vec2(t12.x,t0.y),0.)*w12.x*w0.y+textureLod(uH,vec2(t0.x,t12.y),0.)*w0.x*w12.y+textureLod(uH,t12,0.)*w12.x*w12.y+textureLod(uH,vec2(t3.x,t12.y),0.)*w3.x*w12.y+textureLod(uH,vec2(t12.x,t3.y),0.)*w12.x*w3.y; float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(r/w,0.); }
void main(){ // every screen pixel gathers the samples that fell near it. frames may be smaller than the screen, the shifts fill in what lies between
  ivec2 m=textureSize(uT,0)-1; vec2 pi=vU*uJ.zw,c0=floor(pi+uJ.xy); ivec2 g=ivec2(c0); float r=1./(uPx.x*uJ.z); vec3 a=vec3(0.),b=vec3(0.),s=vec3(0.); float ws=0.,zd=1.,dy=0.; ivec2 zq=g;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 q=clamp(g+ivec2(x,y),ivec2(0),m); vec4 t4=texelFetch(uT,q,0); vec3 c=yc(min(t4.rgb,.9965)); a+=c; b+=c*c; vec2 d=(c0+vec2(x,y)+.5-uJ.xy-pi)*r; float w=exp(-2.2*dot(d,d))+1e-6; s+=c*w; ws+=w; float z=texelFetch(uD,q,0).r; if(z<zd){ zd=z; zq=q; } dy=max(dy,t4.a); } dy=step(.1,dy); s/=ws; a/=9.; b=sqrt(max(b/9.-a*a,0.)); float cf=clamp(ws/1.43,.04,1.);
  vec4 p=uRe*vec4(vec3(vU,zd)*2.-1.,1.); vec2 u=p.xy/p.w*.5+.5,ve=texelFetch(uV,zq,0).rg; float mo=step(ve.x,4.); if(mo>.5){ u=vU-ve; p.w=1.; dy=0.; } if(uPx.w<.5||p.w<=0.||any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))){ o=vec4(rg(s),mo>.5?-cf:cf); return; }
  float ha=texelFetch(uH,min(ivec2(u/uPx.xy),textureSize(uH,0)-1),0).a; if((ha<0.)!=(mo>.5)){ o=vec4(rg(s),mo>.5?-cf:cf); return; }   // just uncovered: what was here belonged to something else
  vec4 h=hist(u); vec3 k=yc(h.rgb); float n=min(abs(ha),mix(uPx.z,min(uPx.z,12.),mo*smoothstep(.05,.4,length(ve/uPx.xy)))); n=mix(n,min(n,3.),dy); float gm=mix(1.35,.9,dy)+(uPx.z>24.?.5:0.)*(1.-dy)*(1.-mo); vec3 e=b*gm+.0012; vec3 d=k-a,rr=abs(d)/e; float q=max(rr.x,max(rr.y,rr.z)); if(q>1.){ k=a+d/q; n=min(n,mix(uPx.z,6.,clamp((q-1.)*.5,0.,1.))); }
  o=vec4(max(rg(mix(k,s,cf/(n+cf))),0.),mo>.5?-(n+cf):n+cf); }`;
const DEC = `float max3(vec3 c){ return max(c.r,max(c.g,c.b)); } vec3 dec(vec3 c){ return c/max(1.-max3(c),.0035); }
`;
// the lens. zoomed in, what lies well before or behind the point looked at goes soft, as it does behind a long lens. sizes are radii in pixels of the half picture, further away counts positive
const LENS = `uniform vec4 uPj,uLn; float lz(float d){ return (uPj.w-d*(uPj.w-uPj.z))/(uPj.z*uPj.w); }
`;
export const focusFS = HEAD + LENS + `out vec4 o; uniform sampler2D uD,uB; uniform vec4 uPx; void main(){ float s=0.,w=0.; for(int i=0;i<25;i++){ float r=sqrt((float(i)+.5)/25.)*.06,a=float(i)*2.3999632; float q=lz(textureLod(uD,.5+vec2(cos(a)*uPx.x,sin(a))*r,0.).r),g=exp(-r*r*500.)*q; s+=q*g; w+=g; } float e=s/max(w,1e-6),p=texelFetch(uB,ivec2(0),0).r; o=vec4(p>0.?mix(p,e,uLn.z):e); }`;
export const softFS = HEAD + DEC + LENS + `in vec2 vU; out vec4 o; uniform sampler2D uT,uD,uB; uniform vec4 uPx; void main(){ float f=texelFetch(uB,ivec2(0),0).r; vec3 c[4]; vec4 s; for(int i=0;i<4;i++){ vec2 u=vU+(vec2(i&1,i>>1)-.5)*uPx.xy; c[i]=min(dec(min(textureLod(uT,u,0.).rgb,.9965)),vec3(18.)); s[i]=(f-lz(textureLod(uD,u,0.).r))*uLn.x; } float r=s.x; for(int i=1;i<4;i++) if(abs(s[i])>abs(r)) r=s[i]; vec3 a=vec3(0.); float w=0.; for(int i=0;i<4;i++){ float k=exp(-abs(s[i]-r)*1.2)/(1.+max3(c[i])*.08); a+=c[i]*k; w+=k; } o=vec4(a/w,clamp(r,-uLn.y,uLn.y)); }`;
export const bokehFS = HEAD + DEC + LENS + `in vec2 vU; out vec4 o; uniform sampler2D uT; vec3 en(vec3 c){ return c/(1.+max3(c)); }
void main(){ vec2 px=1./vec2(textureSize(uT,0)); vec4 c=texelFetch(uT,ivec2(gl_FragCoord.xy),0); float sc=abs(c.a),m=sc,a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uLn.w*.61803399)*6.2831853;
  for(int i=0;i<8;i++){ float a=a0+float(i)*.7853982,r=uLn.y*((i&1)==0?.45:.9),t=textureLod(uT,vU+vec2(cos(a),sin(a))*r*px,0.).a; if(t<c.a-.4) m=max(m,abs(t)*step(r-1.5,abs(t))); }   // something nearer and out of focus may reach over this point
  if(m<.34){ o=vec4(en(c.rgb),0.); return; } float R=min(m+.6,uLn.y); int N=int(clamp(R*R*.42+8.,8.,
#ifdef SMALL
18.
#else
30.
#endif
)); vec3 s=c.rgb; float w=1.,nr=0.;
  for(int i=0;i<N;i++){ float r=sqrt((float(i)+.5)/float(N))*R,a=a0+float(i)*2.3999632; vec4 t=textureLod(uT,vU+vec2(cos(a),sin(a))*r*px,0.); float ss=abs(t.a); if(t.a>c.a) ss=min(ss,sc); float k=smoothstep(r-.7,r+.7,ss); s+=t.rgb*k; w+=k; if(t.a<-.5&&t.a<c.a-.5) nr+=k; }
  o=vec4(en(s/w),clamp(nr/float(N)*1.6,0.,1.)); }`;
export const lensFS = HEAD + LENS + `in vec2 vU; out vec4 o; uniform sampler2D uT,uD,uB; void main(){ vec2 e=.62/vec2(textureSize(uT,0)); vec4 g=.25*(texture(uT,vU+e)+texture(uT,vU-e)+texture(uT,vU+vec2(e.x,-e.y))+texture(uT,vU+vec2(-e.x,e.y))); float f=texelFetch(uB,ivec2(0),0).r,a=0.; ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(uD,0)-1; for(int i=0;i<5;i++){ ivec2 d=i==0?ivec2(0):i<3?ivec2(i*2-3,0):ivec2(0,i*2-7); a+=smoothstep(.35,1.1,abs(f-lz(texelFetch(uD,clamp(c+d,ivec2(0),m),0).r))*uLn.x)*(i==0?.36:.16); } a=max(a,g.a); if(a<.004) discard; o=vec4((floor(g.rgb*1023.+fract(52.9829189*fract(dot(gl_FragCoord.xy+31.,vec2(.06711056,.00583715)))+uLn.w*.61803399))+.25)/1023.,a); }`;
export const glareFS = HEAD + DEC + `in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec4 uPx; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; vec3 c=min(dec(min(texture(uT,vU+d*uPx.xy).rgb,.9965)),vec3(40.)); float k=1./(1.+max3(c)*.15); s+=c*k; w+=k; } o=vec4(s/w,1.); }`;
export const blurFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec4 uPx; void main(){ vec2 h=uPx.xy; vec3 a=texture(uT,vU).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; a+=texture(uT,vU+d*h).rgb*2.+texture(uT,vU+(i<2?vec2(d.x,0.):vec2(0.,d.x))*h*2.).rgb; } o=vec4(a/16.*uPx.z,uPx.w); }`;
// the eye of the camera: middle weighted brightness, eased over time
export const meterFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT,uB; uniform vec4 uPx; uniform float uLo; void main(){ float s=0.,w=0.; for(int j=0;j<10;j++) for(int i=0;i<16;i++){ vec2 p=(vec2(i,j)+.5)/vec2(16.,10.),q=(p-vec2(.5,.45))*vec2(1.5,1.7); float l=dot(textureLod(uT,p,0.).rgb,vec3(.2126,.7152,.0722)),g=exp(-dot(q,q)*1.6); s+=g*log(clamp(l,uLo,2.2)); w+=g; } float e=clamp(pow(uPx.y/exp(s/w),.62),uPx.z,uPx.w),p=texelFetch(uB,ivec2(0),0).r; o=vec4(p>0.?mix(p,e,uPx.x):e); }`;
export const finalFS = HEAD + DEC + `in vec2 vU; out vec4 o; uniform sampler2D uT,uB,uE; uniform vec4 uPx,uFm; uniform vec3 uWb; uniform vec2 uFk; uniform float uTime,uDim;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 film(vec3 c){ // sensor to print: rolls highlights off to white, keeps shade deep
  c=mat3(.842479062,.042328242,.042375655,.0784336,.878468636,.0784336,.079223745,.079166127,.879142974)*max(c,0.); c=clamp((log2(max(c,1e-7))+uFm.x)/uFm.y,0.,1.); vec3 a=c*c,b=a*a; c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(uFm.z)); l=pow(max(l,0.),uFm.z); c=l+(c-l)*uFm.w; c=mix(c,mat3(1.196879005,-.052896852,-.052971636,-.098020881,1.15190313,-.09804345,-.099029744,-.098961177,1.151073673)*c,uFk.x); return clamp(c,0.,1.); }
void main(){ vec2 q=vU-.5,as=vec2(uPx.y/uPx.x,1.); float r2=dot(q*as,q*as)/(.25*(1.+as.x*as.x)); vec2 ca=q*r2*uPx.w; vec3 c=texture(uT,vU).rgb,n=texture(uT,vU+vec2(0.,uPx.y)).rgb+texture(uT,vU-vec2(0.,uPx.y)).rgb+texture(uT,vU+vec2(uPx.x,0.)).rgb+texture(uT,vU-vec2(uPx.x,0.)).rgb; float sl=.030+.036*uPx.z; vec3 sh=clamp((c-n*.25)*uPx.z,-sl,sl); c.r=texture(uT,vU+ca).r; c.b=texture(uT,vU-ca).b; c=clamp(c+sh,0.,.9965);
  float ex=texelFetch(uE,ivec2(0),0).r; vec3 L=mix(dec(c),texture(uB,vU).rgb,uFk.y)*ex; L*=1./(1.+r2*.34); vec3 s=film(L*uWb); float l=dot(s,vec3(.3,.6,.1)); vec2 g=gl_FragCoord.xy; float t=fract(uTime)*61.; float gr=(h(g+t)+h(g+t+17.)-1.); s+=gr*mix(.017,.006,smoothstep(.05,.8,l)); s+=(h(g*1.3+t+5.)-.5)/255.; o=vec4(s*uDim,1.); }`;
export const mergeFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT,uB; vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); } void main(){ vec2 u=vec2(vU.x,1.-vU.y); o=vec4(lin(texture(uT,u).rgb),texture(uB,u).r); }`;
// surface detail: rg normal, b tone, a roughness. drawn once into a texture array, every layer tiles
export const detailFS = l => HEAD + `#define L ${l}
in vec2 vU; out vec4 o;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p,vec2 n){ p*=n; vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); float a=h1(mod(i,n)+n.x*7.),b=h1(mod(i+vec2(1,0),n)+n.x*7.),c=h1(mod(i+vec2(0,1),n)+n.x*7.),d=h1(mod(i+1.,n)+n.x*7.); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fb(vec2 p,vec2 n){ return vn(p,n)*.5+vn(p,n*2.)*.27+vn(p,n*4.)*.15+vn(p,n*8.)*.08; }
vec3 lay(vec2 u){ // height, tone, roughness
#if L==0
  return vec3(vn(u,vec2(150.))*.0004+vn(u,vec2(60.))*.0009+fb(u,vec2(3.))*.03,.5+(fb(u,vec2(5.))-.5)*.035,.5+(fb(u+.3,vec2(7.))-.5)*.30);
#endif
#if L==1
  { float s=vn(u,vec2(2.,460.))*.55+vn(u,vec2(5.,260.))*.45; return vec3(s*.0015,.5+(s-.5)*.05,.5+(s-.5)*.16+(fb(u,vec2(4.))-.5)*.22); }
#endif
#if L==2
  { float s=vn(u,vec2(26.))*.5+vn(u,vec2(55.,48.))*.5; return vec3(s*.004,.5+(s-.5)*.12,.5+(vn(u+.2,vec2(30.))-.5)*.16); }
#endif
#if L==3
  return vec3(vn(u,vec2(120.))*.007+vn(u,vec2(47.))*.004,.5+(fb(u,vec2(6.))-.5)*.10,.5+(fb(u,vec2(9.))-.5)*.35);
#endif
#if L==4
  { float w=vn(u,vec2(2.,9.))*.03; float g=vn(u+vec2(0.,w),vec2(4.,90.)),k=vn(u+vec2(0.,w*2.),vec2(2.,22.)); return vec3(g*.02,.5+(g-.5)*.34+(k-.5)*.36+(vn(u,vec2(2.,3.))-.5)*.2,.5+(g-.5)*.2); }
#endif
#if L==5
  { float f=.5+.5*sin(u.x*6.28318*64.); return vec3(f*.0024+vn(u,vec2(40.))*.004,.5+(f-.5)*.05+(fb(u,vec2(8.))-.5)*.14,.5); }
#endif
#if L==6
  { float x=fract(u.x*4.); float p=smoothstep(.06,.20,x)-smoothstep(.56,.70,x); float w=smoothstep(.0,.13,x)*(1.-smoothstep(.13,.26,x))+smoothstep(.50,.63,x)*(1.-smoothstep(.63,.76,x)); return vec3(p*.10,.5-.17*(1.-p)-.10*w+(fb(u,vec2(3.))-.5)*.08,.5); }
#endif
#if L==8
  { vec2 g=u*8.; vec2 c=fract(g)-.5; float s=mod(floor(g.x)+floor(g.y),2.); vec2 r=s<.5?mat2(.7071,-.7071,.7071,.7071)*c:mat2(.7071,.7071,-.7071,.7071)*c; float d=length(r*vec2(1.,3.8)); float b=smoothstep(.40,.26,d); return vec3(b*.045+vn(u,vec2(70.))*.003,.5+b*.10-.02,.5-b*.22+(fb(u,vec2(6.))-.5)*.3); }
#endif
#if L==9
  { float r=.5+.5*sin(u.y*6.28318); return vec3(r*.55,.5-.18*(1.-r),.5); }
#endif
#if L==10
  return vec3(fb(u,vec2(24.))*.035+vn(u,vec2(150.))*.004,.5+(fb(u,vec2(5.))-.5)*.10,.5+(fb(u,vec2(12.))-.5)*.2);
#endif
#if L==14
  { vec2 g=u*8.; g.x+=.5*mod(floor(g.y),2.); vec2 c=fract(g)-.5; float r=length(c),d=smoothstep(.30,.13,r),e=smoothstep(.36,.30,r)*(1.-smoothstep(.30,.24,r)); return vec3(d*.0085-e*.0008+vn(u,vec2(90.))*.0010,.5+d*.06-e*.10+(fb(u,vec2(5.))-.5)*.06,.5-d*.16+(fb(u,vec2(9.))-.5)*.22); }
#endif
#if L==13
  { float w=fb(u,vec2(3.,4.)),m=fb(u+.37,vec2(9.,7.)),st=vn(u,vec2(5.,120.))*.6+vn(u,vec2(11.,260.))*.4,sw=vn(u+.2,vec2(60.,7.)); float sm=smoothstep(.52,.74,m); return vec3((w-.5)*.055,.5+(w-.5)*.5+(m-.5)*.25-(st-.5)*.05,.5+(m-.5)*.55+sm*.22+(st-.5)*.16*sm+(sw-.5)*.08); }
#endif
#if L==11
  float b=.5+.25*sin(u.x*6.28318*28.)+.25*sin(u.y*6.28318*28.); return vec3(b*.010,.5+(b-.5)*.12+(fb(u,vec2(5.))-.5)*.16,.5+(fb(u,vec2(7.))-.5)*.3);
#endif
}
void main(){ o=vec4(lay(vU),1.); }`;

// the concrete: tone in full size over dullness and height in half size, put together into one colour texture
export const tileFS = HEAD + `out vec4 o; uniform sampler2D uT; float g(ivec2 b,vec2 u,int m){ vec2 f=fract(u); ivec2 i=ivec2(floor(u)); float s=0.; for(int k=0;k<4;k++){ ivec2 c=ivec2(k&1,k>>1); vec2 w=mix(1.-f,f,vec2(c)); s+=w.x*w.y*texelFetch(uT,b+((i+c+m)&(m-1)),0).r; } return s; } void main(){ int m=textureSize(uT,0).x; vec2 h=gl_FragCoord.xy*.5-.5; o=vec4(texelFetch(uT,ivec2(gl_FragCoord.xy),0).r,g(ivec2(0,m),h,m/2),g(ivec2(m/2,m),h,m/2),1.); }`;
// what a surface looks like from a hand's width: paint, moulded plastic, brushed and galvanised metal, castings, paper, belting, concrete, wood, rubber, and the scratches and finger marks on polished things
export const MICRO = ['powder', 'grain', 'brush', 'spangle', 'cast', 'fibre', 'belt', 'sand', 'pores', 'rubber', 'scratch', 'use', 'mould', 'tread'];
export const microFS = (l, lean = 0) => HEAD + `#define L ${l}
#define uL ${l}.
in vec2 vU; out vec4 o; uniform int uMore; vec2 tilt=vec2(0.),gId=vec2(0.),gD=vec2(0.);
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float gd(vec2 i,vec2 f){ float a=h1(i+uL*17.)*6.2831853; return dot(vec2(cos(a),sin(a)),f); }
float pn(vec2 u,float n){ vec2 p=u*n,i=floor(p),f=fract(p),w=f*f*f*(f*(f*6.-15.)+10.); return 1.5*mix(mix(gd(mod(i,n)+n,f),gd(mod(i+vec2(1.,0.),n)+n,f-vec2(1.,0.)),w.x),mix(gd(mod(i+vec2(0.,1.),n)+n,f-vec2(0.,1.)),gd(mod(i+1.,n)+n,f-1.),w.x),w.y); }
float vn(vec2 p,vec2 n){ p*=n; vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float k=n.x*7.+n.y; float a=h1(mod(i,n)+k),b=h1(mod(i+vec2(1,0),n)+k),c=h1(mod(i+vec2(0,1),n)+k),d=h1(mod(i+1.,n)+k); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
vec4 cell(vec2 u,vec2 n,float j){ vec2 p=u*n,i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.),dv=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,n),d=g+.5+(h2(c+n+uL*3.)-.5)*j-f; float q=dot(d,d); if(q<a){ b=a; a=q; id=c; dv=d; } else b=min(b,q); } gId=id+n; gD=-dv; return vec4(sqrt(a),sqrt(b),h1(id+n+31.),h1(id+n+77.)); }
float lines(vec2 u,int n,float w,float len,float bend){ float m=0.; for(int k=0;k<n+uMore;k++){ vec2 a=h2(vec2(float(k),uL+5.)),b=h2(vec2(float(k)+90.,uL+9.)); float t=b.x*6.2831853,l=len*(.25+b.y*b.y); vec2 d=fract(u-a+.5)-.5,e=vec2(cos(t),sin(t)); float x=dot(d,e),y=dot(d,vec2(-e.y,e.x))-bend*(b.y-.5)*(x*x-l*l*.3); m=max(m,smoothstep(w*1.6,w*.4,abs(y))*smoothstep(l,l*.75,abs(x))*(.35+.65*h1(vec2(float(k),3.)))*(.6+.4*vn(vec2(x*3.+a.x,.5),vec2(40.,1.)))); } return m; }
vec3 lay(vec2 u){ // height in metres, tone, dullness
#if L==0
  { vec4 c=cell(u,vec2(13.),1.); float nib=step(.90,c.z)*smoothstep(.13,.03,c.x*(.7+c.w)); float a=pn(u,34.)*.45+pn(u+.37,55.)*.33+pn(u+.71,16.)*.30; return vec3(a*46e-6+pn(u+.13,130.)*4e-6+nib*30e-6,.5+pn(u+.2,11.)*.018+pn(u+.4,150.)*.022-nib*.08,.5+pn(u+.5,23.)*.09+pn(u,5.)*.06); }
#endif
#if L==1
  { vec4 c=cell(u+vec2(pn(u,24.),pn(u+.5,24.))*.004,vec2(50.),.95); float d=c.y-c.x,q=smoothstep(.0,.46,d); float sc=lines(u,16,.0011,.24,1.2); return vec3(q*30e-6*(.6+.8*c.z)+pn(u,120.)*5e-6-sc*10e-6,.5-.10*(1.-smoothstep(0.,.28,d))+(c.w-.5)*.04+sc*.12,.5+(.55-q)*.20-sc*.10); }
#endif
#if L==2
  { float a=vn(u,vec2(3.,512.)),b=vn(u+.31,vec2(8.,256.)),c=vn(u+.73,vec2(14.,96.)),q=a*.5+b*.3+c*.2; float sc=lines(u,11,.0007,.30,.3); return vec3(q*13e-6-sc*8e-6,.5+(q-.5)*.24+sc*.06+pn(u,6.)*.03,.5+(q-.5)*.30+pn(u,7.)*.08+sc*.05); }
#endif
#if L==3
  { vec2 w=u+vec2(pn(u,11.),pn(u+.5,11.))*.010+vec2(pn(u,34.),pn(u+.5,34.))*.0035; vec4 c=cell(w,vec2(19.),1.); vec2 id=gId,d=gD; float g=h1(id+11.)*6.2831853; vec2 q=mat2(cos(g),-sin(g),sin(g),cos(g))*d; float r=length(d),bd=smoothstep(.0,.22,c.y-c.x); float fe=(sin(abs(q.y)*70.+q.x*20.*sign(q.y)+pn(u,40.)*3.)*.5+pn(u,160.)*.7)*bd; vec2 t=h2(id+53.)-.5; tilt=(t*.013+normalize(q+1e-4)*r*.010)*bd; return vec3(fe*1.4e-6,.5+(c.z-.5)*.10*bd+dot(q,vec2(.05,.03))*bd+fe*.022+pn(u,8.)*.07+pn(u+.2,26.)*.03,.5+(c.w-.5)*.20*bd+fe*.04+pn(u+.4,6.)*.12); }
#endif
#if L==4
  { float a=pn(u,20.)*.45+pn(u+.3,47.)*.35+pn(u+.6,105.)*.28; vec4 c=cell(u,vec2(19.),1.); float p=step(.88,c.z)*smoothstep(.22*(.4+c.w),.03,c.x); return vec3(a*105e-6-p*60e-6,.5+a*.14-p*.13,.5+a*.14+p*.08); }
#endif
#if L==5
  { float a=vn(vec2(dot(u,vec2(1.,-2.)),dot(u,vec2(2.,1.))),vec2(90.,5.))+vn(vec2(dot(u,vec2(2.,1.)),dot(u,vec2(-1.,2.))),vec2(84.,4.))+vn(vec2(dot(u,vec2(3.,-1.)),dot(u,vec2(1.,3.))),vec2(70.,3.))+vn(vec2(dot(u,vec2(1.,3.)),dot(u,vec2(-3.,1.))),vec2(66.,3.))+vn(u,vec2(220.,14.)); a=a/5.-.5; vec4 c=cell(u,vec2(34.),1.); float p=step(.93,c.z)*smoothstep(.22,.08,c.x); return vec3(a*40e-6+pn(u,60.)*8e-6,.5+a*.34-p*.12+pn(u,8.)*.03+pn(u+.3,180.)*.04,.5+a*.2); }
#endif
#if L==6
  { vec2 p=u*30.; float k=mod(floor(p.x)+floor(p.y),2.); vec2 f=fract(p)-.5; float a=pow(max(1.-4.*f.x*f.x,0.),.7),b=pow(max(1.-4.*f.y*f.y,0.),.7); float q=k<.5?a*(.55+.45*b):b*(.55+.45*a); float th=k<.5?sin(p.y*31.4):sin(p.x*31.4); float du=smoothstep(.1,.9,pn(u,6.)*.5+.5); return vec3(q*.070e-3+th*3e-6+pn(u,110.)*7e-6,.5+.05*(q-.6)+.12*(1.-q)*du+pn(u,40.)*.05+pn(u+.5,5.)*.05,.5+(1.-q)*.12); }
#endif
#if L==7
  { vec4 e=cell(u+.43,vec2(52.),1.),g=cell(u+.19,vec2(74.),1.),c=cell(u+.71,vec2(31.),1.); float p=step(.86,e.z)*smoothstep(.30*(.35+e.w),.04,e.x),st=smoothstep(.62,.9,g.z)*smoothstep(.42*(.5+.5*g.w),.10,g.x)*(g.w-.42),bg=step(.72,c.z)*smoothstep(.40*(.5+.5*c.w),.16,c.x)*(c.w-.5); float sc=lines(u,20,.0006,.30,.6); float a=pn(u,95.)*.42+pn(u+.4,230.)*.42+pn(u+.8,41.)*.30; return vec3(a*30e-6-p*150e-6,.5+a*.20+st*.42+bg*.26-p*.30+sc*.06,.5+pn(u,34.)*.13+a*.10+p*.25-sc*.12); }
#endif
#if L==8
  { vec4 c=cell(u,vec2(8.,120.),.8); vec2 d=gD; float p=step(.40,c.z)*smoothstep(.36,.05,length(d*vec2(.80,1.)))*(.4+.6*c.w); float g=vn(u,vec2(2.,230.)),q=vn(u+.4,vec2(3.,70.)); return vec3(-p*34e-6+(g-.5)*15e-6,.5-p*.13+(g-.5)*.14+(q-.5)*.10,.5+p*.1); }
#endif
#if L==9
  { vec4 c=cell(u,vec2(30.),1.); float p=step(.90,c.z)*smoothstep(.16,.05,c.x); return vec3(pn(u,62.)*10e-6+pn(u+.3,170.)*8e-6,.5+pn(u,24.)*.06+p*.10+pn(u+.2,150.)*.03,.5+pn(u+.6,40.)*.14); }
#endif
#if L==10
  { float sc=lines(u,26,.0006,.42,1.6),hz=lines(u+.37,30,.0004,.10,3.),sm=smoothstep(.05,.85,pn(u,3.)*.6+pn(u+.5,7.)*.4+.25),fp=0.; for(int k=0;k<4+uMore;k++){ vec2 a=h2(vec2(float(k)+7.,21.)),b=h2(vec2(float(k)+3.,45.)); float t=b.x*6.28; vec2 d=mat2(cos(t),-sin(t),sin(t),cos(t))*(fract(u-a+.5)-.5)*.160; float e=length(d/vec2(.0076,.0108)); vec2 q=d-vec2(.0010,-.0024); float rd=sin(length(q*vec2(1.,.72))*13200.+2.4*pn(u,16.)); fp=max(fp,smoothstep(1.,.72,e)*smoothstep(-.1,.7,rd)*(.55+.45*pn(u+a,26.))*step(.12,b.y)); }
      vec4 c=cell(u,vec2(28.),1.); float du=step(.72,c.z)*smoothstep(.10*c.w+.03,.02,c.x); return vec3(-sc*2e-6,.5+sc*.22+hz*.10+sm*.05+fp*.10+du*.16,.5+sc*.12+hz*.08+sm*.16+fp*.30+du*.1); }
#endif
#if L==13
  // the raised tread on the pads of a lid: lenses, one lying, one standing, 1.27 mm high
  { vec2 p=u*vec2(33.02,38.10); float h=0.; for(int k=0;k<4;k++){ vec2 c=vec2(float(k&1)*16.51,float(k>>1)*19.05),d=abs(mod(p-c+vec2(16.51,19.05),vec2(33.02,38.10))-vec2(16.51,19.05)); if(k==1||k==2) d=d.yx; float q=1.-pow(min(d.x/13.1,2.),2.1)-d.y/2.9,t=max(pow(min(d.x/8.75,2.),2.1)+d.y-1.,0.); if(q>0.) h=max(h,q*2.9/(q*2.9+t)); } h=mix(h,h*h*(3.-2.*h),.65); float a=pn(u,72.)*.46+pn(u+.37,121.)*.40+pn(u+.71,40.)*.24; return vec3(h*1.27e-3+a*15e-6,.5+a*.05+.05*h,.5+a*.05); }
#endif
#if L==12
  // the eroded steel of a mould, printed into the plastic: fine even grain, no leather
  { float a=pn(u,104.)*.46+pn(u+.37,176.)*.40+pn(u+.71,58.)*.24; return vec3(a*15e-6,.5+a*.055+pn(u+.2,7.)*.015,.5+pn(u+.5,6.)*.07+a*.05); }
#endif
#if L==11
  // use: what a machine picks up in a few years. hair scratches, scuffs, shallow dings, wipe marks, dust
  float a=lines(u,46,.00080,.20,1.5),b=lines(u+.61,12,.0019,.13,2.),k=0.,g=0.; for(int i=0;i<7+uMore;i++){ vec2 q=h2(vec2(float(i)+2.,33.)),z=h2(vec2(float(i)+9.,57.)); vec2 d=fract(u-q+.5)-.5; float rr=.012+.022*z.x*z.x; k-=smoothstep(rr,0.,length(d))*(.3+.7*z.y)*step(.35,z.y); }
  for(int i=0;i<5+uMore;i++){ vec2 q=h2(vec2(float(i)+5.,71.)),z=h2(vec2(float(i)+8.,83.)); float t=(z.x-.5)*1.1; vec2 d=mat2(cos(t),-sin(t),sin(t),cos(t))*(fract(u-q+.5)-.5); float w=smoothstep(.085,.02,abs(d.x))*smoothstep(.020*(.4+z.y),.003,abs(d.y)); g=max(g,w*smoothstep(.42,.72,vn(vec2(d.x*2.+q.x,d.y+q.y),vec2(24.,300.)))); }
  vec4 c=cell(u,vec2(44.),1.); float du=step(.80,c.z)*smoothstep(.09*c.w+.03,.02,c.x),wp=vn(u+vec2(pn(u,3.),0.)*.05,vec2(3.,46.))-.5; float sm=pn(u,4.)*.6+pn(u+.3,9.)*.4;
  return vec3(k*.34e-3-b*22e-6-a*5e-6,.5+a*.10*(h1(floor(u*9.))>.4?1.:-1.2)-b*.20-g*.26+du*(c.w>.45?-.20:.14)+sm*.035,.5+a*.10+b*.12+g*.22+wp*.16+sm*.18+du*.1);
#endif
}
void main(){ vec3 a=lay(vU); o=${lean ? 'vec4(tilt*4.+.5,0.,1.)' : 'vec4(a.x*2000.,clamp(a.yz,0.,1.),1.)'}; }`;
export const MICM = [.064, .048, .080, .200, .060, .050, .048, .180, .060, .040, .160, .450, .048, .03302]; // metres one tile covers
// slope of a height map, taken between its texels. uK: how much height one step is worth
export const slopeFS = HEAD + `out vec4 o; uniform sampler2D uT,uB; uniform float uK,uW; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int m=textureSize(uT,0).x-1; vec4 a=texelFetch(uT,p,0),b=texelFetch(uT,(p+ivec2(1,0))&m,0),c=texelFetch(uT,(p+ivec2(0,1))&m,0),d=texelFetch(uT,(p+1)&m,0); vec2 g=vec2(b.x+d.x-a.x-c.x,c.x+d.x-a.x-b.x)*.5*uK; vec2 tl=uW>0.?(texelFetch(uB,p,0).rg-.5)*.25:vec2(0.); vec3 n=normalize(vec3(-g+tl,1.)); o=vec4(n.xy*.5+.5,clamp(a.yz,0.,1.)); }`;
// which of them a material shows: layer, tiles per metre (negative: turned a quarter), relief, tone, dullness, how much glossier its skin is, size of its bumps in millimetres
export const MIC = [[0, 1, 0, 0, 0, 0, 1], [0, 15.6, 1, 1, 1, .13, 1.7], [0, 8, .45, .5, .55, .05, 3], [1, 20.8, 1.1, 1, 1, .17, .95], [2, 12.5, 1, 1, 1, .05, .4], [2, 12.5, .8, .7, 1, .04, .4], [3, 5, 1, 1, 1, .06, 1], [4, 16.7, 1, 1, 1, .16, 2.2], [5, 20, 1, 1, 1, .05, 1], [6, 20.8, 1, 1, 1, .20, 1.6], [7, 5.56, 1, 1, 1, .08, 1.5], [8, 16.7, 1, 1, 1, .10, .5], [9, 25, 1, 1, 1, .20, .7], [10, 6.25, 1, .35, 1, 0, 1], [0, 5.2, 1.5, 1.2, 1, .16, 5], [5, 27, .7, .35, .5, .10, .8], [5, 20, 1, 1, 1, .05, 1], [4, 14, .055, .28, .7, .02, .6], [2, 21, .16, .30, .7, .03, .3], [12, 20.8, 1, 1, 1, .11, .45], [2, -12.5, .10, .16, .45, 0, .4], [13, 30.285, 1, 1, 1, .08, .45]];
const MICOF = { 1: 'white white2 offwhite ice lgray mgray dgray charcoal cobalt navy steelblue kblk kpan kred pipeair conv convleg joist jst dock safety red trailer pipewhite pipered pipedark pipeblue exp stripe screen_', 2: 'robot logo', 3: 'plasticgray black handle', 19: 'tote lid toted', 20: 'toteg lidg', 21: 'lidp', 4: 'steel darksteel moldsteel hot thread', 5: 'roller rollerdark', 17: 'zinc brass', 18: 'stainless alu chrome', 6: 'galv', 7: 'castgray orangecast', 8: 'card', 16: 'cardlt', 9: 'belt', 10: 'concrete', 11: 'wood', 12: 'rubber hose hosegray clearhose bristle', 13: 'glass glassblue mirror screen live visor', 14: 'wall sage wainscot kband', 15: 'quilt' };
export const micOf = name => { for (const k in MICOF) if (MICOF[k].split(' ').includes(name)) return +k; return 0; };
// the same concrete as a surface layer: slope, tone, dullness
export const concFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT; void main(){ vec2 e=vec2(1./1024.,0.); vec3 c=textureLod(uT,vU,1.).rgb; vec2 g=vec2(textureLod(uT,vU+e.xy,1.).b-textureLod(uT,vU-e.xy,1.).b,textureLod(uT,vU+e.yx,1.).b-textureLod(uT,vU-e.yx,1.).b)*.10; o=vec4(normalize(vec3(-g,1.)).xy*.5+.5,clamp(.5+(c.r-.5)*1.25,0.,1.),c.g); }`;
export const quarterFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT; void main(){ vec2 u=vU*.5; o=vec4(textureLod(uT,u,0.).r,textureLod(uT,u+vec2(.5,0.),0.).r,textureLod(uT,u+vec2(0.,.5),0.).r,textureLod(uT,u+.5,0.).r); }`;
export const linearFS = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D uT; void main(){ vec3 c=textureLod(uT,vU,0.).rgb; o=vec4(mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)),1.); }`;
