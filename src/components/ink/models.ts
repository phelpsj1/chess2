/**
 * The pieces as solid shapes, for the ink cut scenes. Each part has a name, which says how it is inked
 * (see KIND in renderer.ts). `Ink` is the name of a piece's body, so either side can be any piece.
 */
import * as T from "three";

export type Ink = "white" | "black";
type Points = number[][];
interface Eyes { w?: number; h?: number; gap?: number; slant?: number; fz?: number }
let ID=0;const ids:Record<string,number>={};
const reg=(m:T.Mesh,name:string)=>{ids[name]??=++ID;m.userData.id=ids[name];m.userData.name=name;m.castShadow=m.receiveShadow=true;return m};
export const idMap=ids;
export const M=(geo:T.BufferGeometry,name:string)=>reg(new T.Mesh(geo),name);
const lathe=(pts:Points,name:string)=>{const c:T.Vector2[]=[];pts.forEach(([r,y])=>c.push(new T.Vector2(r,y)));return M(new T.LatheGeometry(c,40),name)};
const curve=(pts:Points,n=160,closed=true,ten=.5)=>new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],p[1],0)),closed,'catmullrom',ten).getPoints(n).map(p=>[p.x,p.y]);
// puff: turn a flat outline into a rounded solid. thick(d,x,y) gives half depth at distance d from the edge
const puff=(poly:Points,name:string,thick:(d:number,x:number,y:number)=>number,res=170)=>{let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const[x,y]of poly){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const h=Math.max(x1-x0,y1-y0)/res,nx=Math.ceil((x1-x0)/h)+5,ny=Math.ceil((y1-y0)/h)+5;x0-=2*h;y0-=2*h;
  const info=(px:number,py:number)=>{let inside=false,bd=1e9,bx=0,by=0;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[ax,ay]=poly[i],[cx,cy]=poly[j];if((ay>py)!==(cy>py)&&px<(cx-ax)*(py-ay)/(cy-ay)+ax)inside=!inside;
      const dx=cx-ax,dy=cy-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1))),qx=ax+t*dx,qy=ay+t*dy,d=(px-qx)**2+(py-qy)**2;if(d<bd){bd=d;bx=qx;by=qy}}return{d:Math.sqrt(bd)*(inside?1:-1),bx,by}};
  const P:ReturnType<typeof info>[]=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)P.push(info(x0+i*h,y0+j*h));
  const pos:number[]=[],idx:number[]=[],at=(i:number,j:number)=>j*nx+i;
  for(const s of[1,-1])for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const p=P[at(i,j)],x=x0+i*h,y=y0+j*h;if(p.d<=0)pos.push(p.bx,p.by,0);else pos.push(x,y,s*thick(p.d,x,y))}
  const N=nx*ny;for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const a=at(i,j),b=a+1,c=a+nx,d=c+1;if(P[a].d>0||P[b].d>0||P[c].d>0||P[d].d>0){idx.push(a,b,d,a,d,c);idx.push(N+a,N+d,N+b,N+a,N+c,N+d)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return M(g,name)};
const dome=(R:number,T0:number)=>(d:number)=>T0*Math.sqrt(Math.max(0,1-(1-Math.min(1,d/R))**2));
const BASE=[[0,0],[.5,0],[.52,.05],[.5,.13],[.44,.17],[.45,.22],[.4,.29],[.3,.36]];
const almond=(w:number,h:number,slant=0)=>curve([[-w,0-slant],[-w*.4,h*.9],[w*.3,h],[w,slant*1.2],[w*.35,-h*.55],[-w*.4,-h*.5]],60);
const eyePair=(g:T.Group,col:string,y:number,r:number,{w=.12,h=.05,gap=.17,slant=-.03,fz=0}:Eyes={})=>{for(const s of[-1,1]){const e=puff(almond(w,h,slant),col,()=>.012,50);const a=s*gap/r;e.position.set(Math.sin(a)*(r+.012),y,Math.cos(a)*(r+.012)+fz);e.rotation.y=a;if(s>0)e.scale.x=-1;g.add(e);
   const p=M(new T.CircleGeometry(h*.55,24),'pupil');p.position.set(Math.sin(a)*(r+.03),y+.004,Math.cos(a)*(r+.03)+fz);p.rotation.y=a;g.add(p)}};
const grp=(...m:T.Object3D[])=>{const g=new T.Group();m.forEach(x=>g.add(x));return g};
const pawn=(n:Ink)=>{const g=grp(lathe([...BASE,[.2,.5],[.15,.75],[.16,.9],[.3,.95],[.31,1],[.17,1.05],[.12,1.07]],n));const s=M(new T.SphereGeometry(.29,32,20),n);s.position.y=1.28;g.add(s);eyePair(g,'eyes',1.3,.285,{w:.085,h:.045,gap:.12});return g};
const rook=(n:Ink)=>{const g=grp(lathe([...BASE,[.3,.5],[.27,1.1],[.29,1.28],[.42,1.36],[.44,1.42],[.44,1.72],[.34,1.72],[.34,1.6],[0,1.6]],n));for(let i=0;i<6;i++){const b=M(new T.CylinderGeometry(.44,.44,.2,16,1,false,i*Math.PI/3+.16,.72),n);b.position.y=1.8;const q=M(new T.BoxGeometry(.3,.2,.13),n);const a=i*Math.PI/3+.52;q.position.set(Math.sin(a)*.375,1.8,Math.cos(a)*.375);q.rotation.y=a;g.add(q)}eyePair(g,'eyes',1.54,.44,{w:.12,h:.045,gap:.16});return g};
const bishop=(n:Ink)=>{const g=grp(lathe([...BASE,[.2,.55],[.15,1.05],[.17,1.2],[.32,1.26],[.33,1.31],[.19,1.37],[.24,1.45],[.31,1.62],[.3,1.8],[.2,2.05],[.07,2.24],[.06,2.27],[.1,2.33],[.07,2.41],[0,2.43]],n));eyePair(g,'eyes',1.68,.31,{w:.1,h:.04,gap:.13});return g};
const queen=(n:Ink)=>{const g=grp(lathe([...BASE,[.24,.6],[.17,1.2],[.18,1.45],[.36,1.52],[.37,1.58],[.21,1.64],[.24,1.8],[.4,2.15],[.38,2.2],[.3,2.14],[0,2.2]],n));for(let i=0;i<8;i++){const c=M(new T.ConeGeometry(.07,.28,12),n);const a=i*Math.PI/4;c.position.set(Math.sin(a)*.38,2.27,Math.cos(a)*.38);c.rotation.set(Math.cos(a)*.3,0,-Math.sin(a)*.3);g.add(c)}const s=M(new T.SphereGeometry(.1,16,12),n);s.position.y=2.34;g.add(s);eyePair(g,'eyes',1.95,.31,{w:.1,h:.04,gap:.13});return g};
const king=(n:Ink)=>{const g=grp(lathe([...BASE,[.26,.6],[.2,1.3],[.21,1.55],[.38,1.62],[.39,1.68],[.23,1.74],[.27,1.95],[.38,2.35],[.36,2.42],[.2,2.52],[0,2.56]],n));const a=M(new T.BoxGeometry(.09,.42,.09),n),b=M(new T.BoxGeometry(.3,.09,.09),n);a.position.y=2.75;b.position.y=2.8;g.add(a,b);eyePair(g,'eyes',2.08,.32,{w:.1,h:.04,gap:.13});return g};
// ---- the Reaper: a carved horse on a short base, blade mane, no limbs; the scythe floats ----
const HORSE=curve([[-.36,0],[-.47,.35],[-.5,.75],[-.4,1.15],[-.2,1.46],[-.05,1.58],[-.02,1.66],[-.03,1.95],[.1,1.8],[.17,1.6],[.3,1.47],[.48,1.2],[.68,.93],[.76,.78],[.73,.62],[.62,.56],[.5,.6],[.38,.68],[.22,.72],[.1,.66],[.12,.48],[.26,.24],[.34,0]],260,true,.45);
const gs=(x:number,y:number,a:number,b:number,s:number)=>Math.exp(-((x-a)**2+(y-b)**2)/(2*s*s));
/** Its eyes are named `open` and `shut`, so that a scene can close them. */
export const reaper=(n:Ink)=>{const g=new T.Group(),mane=n==='white'?'black':'white',lid=n==='white'?'lid':'glow',inner=n==='white'?'glow':'lid';g.add(lathe([...BASE,[.34,.4],[.42,.46],[.4,.52],[0,.54]],n));
  const d0=dome(.24,.27);const h=puff(HORSE,n,(d,x,y)=>{let z=d0(d);z*=.62+.5*gs(x,y,-.1,.5,.45)+.12*gs(x,y,.18,1.02,.16);z+=.06*gs(x,y,.14,.98,.14);z-=.075*gs(x,y,.27,1.28,.065);z-=.05*gs(x,y,.66,.8,.032);const j=Math.abs(Math.hypot(x-.12,y-1.0)-.27);{const q=1/(1+Math.exp(-(x-.17)/.03))/(1+Math.exp((y-.98)/.05));z-=.03*q*Math.exp(-(j*j)/.0007)}z-=.03*Math.exp(-((y-.655-(x-.6)*.25)**2)/.00018)*(x>.5?1:0);return Math.max(.012,z)},220);h.position.y=.5;g.add(h);
  for(const s of[1,-1]){const E=new T.Group(),l=puff(curve([[-.17,.03],[-.06,.1],[.07,.055],[.15,-.075],[.05,-.03],[-.05,-.02]],70,true,.4),lid,()=>.006,120),e=puff(curve([[-.125,.022],[-.04,.05],[.05,.02],[.115,-.062],[.03,-.062],[-.06,-.03]],70),inner,()=>.006,120),ir=puff(curve([[-.03,0],[0,.052],[.03,0],[0,-.052]],50),'iris',()=>.004,60),pu=puff(curve([[-.009,0],[0,.045],[.009,0],[0,-.045]],40),'pupil',()=>.003,50);
   l.position.z=0;e.position.z=s*.012;ir.position.set(.012,-.012,s*.022);pu.position.set(.014,-.012,s*.03);const open=grp(e,ir,pu);open.name='open';E.add(l,open);E.position.set(.255,1.775,s*.235);E.rotation.z=-.2;E.scale.setScalar(1.12);E.rotation.y=s*.28;E.rotation.x=-s*.12;g.add(E)}
  const K=[[.02,1.62,-.1,.5],[-.12,1.55,.25,.62],[-.25,1.42,.5,.72],[-.36,1.24,.75,.76],[-.45,1.04,.95,.74],[-.5,.82,1.12,.66],[-.5,.6,1.3,.52]];
  K.forEach(([x,y,a,l],i)=>{const o=[[0,-.1],[-l*.45,-.06-.04],[-l,.1+.03*(i%2)],[-l*.5,.07],[0,.12]];const m=puff(curve(o,70,true,.3),mane,dome(.06,.085),70);m.position.set(x+.06,y+.5,(i%2?.05:-.05));m.rotation.z=a*.55-.75;g.add(m)});return g};
export const scythe=()=>{const g=new T.Group();const c=new T.CatmullRomCurve3([[0,-1.6,0],[.06,-.7,0],[-.05,.3,0],[.03,1.25,0]].map(p=>new T.Vector3(...(p as [number,number,number]))));g.add(M(new T.TubeGeometry(c,60,.042,14),'wood'));
  for(const y of[-1.55,.2,1.05]){const r=M(new T.CylinderGeometry(.065,.065,.12,20),'metal');r.position.set(c.getPoint((y+1.6)/2.85).x,y,0);g.add(r)}
  const b=puff(curve([[-.12,1.0],[-.08,1.32],[.35,1.52],[.95,1.42],[1.5,1.0],[1.82,.42],[1.45,.8],[1.0,1.05],[.5,1.14],[.12,1.08]],160,true,.4),'blade',d=>.045*Math.min(1,d/.13),200);g.add(b);return g};
export const scarf=(pts:number[][],w=.26,name='scarf')=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...(p as [number,number,number])))),n=90,pos:number[]=[],idx:number[]=[];for(let i=0;i<=n;i++){const u=i/n,p=c.getPoint(u),k=w*(.55+.6*u)*(1+.12*Math.sin(u*23));const tw=Math.sin(u*7)*.5;for(let j=0;j<=6;j++){const v=j/6-.5;pos.push(p.x+Math.sin(tw)*v*k*.4,p.y+Math.cos(tw)*v*k,p.z+Math.sin(tw)*v*k+Math.sin(u*14+v*3)*.05)}}
  for(let i=0;i<n;i++)for(let j=0;j<6;j++){const u=i/n;if(u>.86&&((j%3)*.045+.86<u))continue;const a=i*7+j;idx.push(a,a+1,a+8,a,a+8,a+7)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return M(g,name)};
export const wrapScarf=()=>{const m=M(new T.TorusGeometry(.36,.1,20,60),'scarf');m.rotation.x=Math.PI/2-.12;m.scale.set(1.15,.95,1);m.position.set(-.08,1.0,0);return m};
/** A piece of rubble. */
export const chunk=(s:number,seed:number)=>{const g=new T.IcosahedronGeometry(s,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const q=Math.sin((p.getX(i)*9.1+p.getY(i)*17.3+p.getZ(i)*5.7)*3+seed);const e=1+.5*Math.sin(seed*2.3),v=1+.4*Math.sin(seed*5.1);p.setXYZ(i,p.getX(i)*(1+.35*q)*e,p.getY(i)*(1-.3*q)*v*.8,p.getZ(i)*(1+.3*q))}g.computeVertexNormals();return M(g,'rock')};

/** An ordinary knight: the Reaper without its mane, scarf or anger. */
const knight=(n:Ink)=>{const g=grp(lathe([...BASE,[.34,.4],[.42,.46],[.4,.52],[0,.54]],n));const h=puff(HORSE,n,dome(.24,.2),70);h.position.y=.5;g.add(h);
  for(const s of[1,-1]){const e=puff(almond(.12,.05),'eyes',()=>.006,40),p=M(new T.CircleGeometry(.03,20),'pupil');e.position.set(.255,1.775,s*.2);p.position.set(.27,1.775,s*.215);if(s<0)p.rotation.y=Math.PI;g.add(e,p)}
  const face=new T.Group();g.rotation.y=-Math.PI/2;face.add(g);return face};
export const PIECES={p:pawn,r:rook,n:knight,b:bishop,q:queen,k:king};
