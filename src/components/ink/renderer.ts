/**
 * Draws a scene as manga ink: black, white and red, with dots and hatching for shade. It first draws the
 * light, the shapes and the part names, and then one shader turns those into ink.
 */
import * as T from "three";
import { idMap } from "./models";
/** How each part is inked: 0 paper, 1 lit/shade dots, 2 solid black with rim light, 3 black, 4 light tile, 5 dark tile, 6 red, 7 blade, 8 wood, 9 blank. */
const KIND: Record<string, number> = { white: 1, rock: 1, metal: 1, black: 2, rim: 3, lid: 3, pupil: 3, tileA: 4, tileB: 5, scarf: 6, iris: 6, blade: 7, wood: 8, burst: 9 };
const quadVS = 'out vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const inkFS = `precision highp float;precision highp int;in vec2 v;out vec4 o;
uniform sampler2D tLit,tNrm,tId;uniform vec2 res;uniform float px,time,lines,flash,night;uniform vec2 aim;uniform int kind[32];uniform vec3 key;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float dots(vec2 p,float d,float c){float a=.785;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p/c*3.14159;float g=(cos(q.x)*cos(q.y)+1.)*.5;return d<.02?0.:smoothstep(-.06,.06,g-(1.-d));}
int idAt(vec2 u){return int(texture(tId,u).r*255.+.5);}
int kd(int i){return i==0?-1:kind[i];}
// x: outline, y: inner line
vec2 edge(vec2 u,float r){vec4 a=texture(tNrm,u);int ia=idAt(u);int ka=kd(ia);float s=0.,n=0.;
 for(int i=0;i<12;i++){float t=float(i)*.5236;vec2 q=u+vec2(cos(t),sin(t))*r/res;vec4 b=texture(tNrm,q);int ib=idAt(q);int kb=kd(ib);if(ia==0&&ib==0)continue;bool fl=(ka==4||ka==5)&&(kb==4||kb==5);
  float m=min(a.w,b.w);if(abs(a.w-b.w)>.11*pow(m,.8)&&!fl)s+=1.;else if(ia!=ib||dot(a.xyz,b.xyz)<.45)n+=1.;}
 return vec2(smoothstep(.5,2.5,s),smoothstep(.5,2.5,n));}
void main(){vec2 p=v*res/px;                       // p: position in 1600x1200 design pixels
 vec2 w=(vec2(vn(p/22.),vn(p/22.+40.))-.5)*4.4*px/res;vec2 u=v;
 int k=kd(idAt(u));vec4 g=texture(tNrm,u);vec3 n=g.xyz;float lit=texture(tLit,u).r;
 float hat=sin((-p.y*.8+p.x*.55+(vn(p/60.)-.5)*22.)*.62);
 float up=smoothstep(.2,.32,n.x*.8+n.y*.4)*smoothstep(.42,.5,1.-n.z);
 float K=0.;
 if(k==-1){vec2 d=(p-aim)*vec2(1.,1.25);float a=atan(d.y,d.x)/6.28318+.5;float c=floor(a*lines),f=fract(a*lines);float sd=c+floor(time*12.)*17.;float r0=mix(150.,620.,pow(h1(sd),1.6));float wd=mix(.06,.5,pow(h1(sd+.5),2.));K=lines<1.?0.:step(abs(f-.5),wd*smoothstep(r0,r0+900.,length(d)))*step(r0,length(d));if(night>.5)K=1.-K;}
 else if(k==1){float s=1.-smoothstep(.31,.35,lit);K=dots(p,.33*s,9.);K=max(K,(1.-smoothstep(0.,.02,lit))*smoothstep(.62,.66,-n.y));}
 else if(k==2){float sp=smoothstep(.965,.975,dot(n,key));K=1.-max(up*smoothstep(0.,.3,hat+.75),sp*step(.2,lit));}
 else if(k==3)K=1.;
 else if(k==4)K=1.-smoothstep(.1,.2,lit);
 else if(k==5)K=max(dots(p,.3,9.),1.-smoothstep(.1,.2,lit));
 else if(k==7)K=dots(p,.35*(1.-smoothstep(.3,.36,lit)),9.);
 else if(k==8)K=1.-up;
 bool dark=k==2||k==3||k==8;
 vec2 e=edge(u+w,4.*px),e2=edge(u+w,2.*px);float line=max(e.x,(k==4||k==5)?e2.y*.8:e2.y);
 if(k==2&&K>.9)line=0.;if(k==9)line=0.;
 K=max(K,line);
 if(k==-1){float hl=edge(u,11.*px).x;K*=1.-hl;K=max(K,e.x);}
 if(flash>.5)K=1.-K;
 vec3 c=mix(vec3(.975,.965,.94),vec3(.02,.02,.03),K);
 if(k==6){float s=1.-smoothstep(.31,.35,lit);c=mix(vec3(.827,.125,.165),vec3(.10,.04,.06),max(s*smoothstep(.1,.4,hat)*.9,max(e2.x,e2.y)));}
 o=vec4(c,1.);}`;
export interface Look {
  light: [number, number, number];
  time: number;
  /** How many speed lines, and the point they leave clear, on a picture of 1600 by 1200. */
  lines?: number;
  aim?: [number, number];
  /** Black sky, with white lines. */
  night?: boolean;
  /** Swaps black and white. */
  flash?: boolean;
}
export type InkRenderer = ReturnType<typeof inkRenderer>;

export function inkRenderer(canvas: HTMLCanvasElement, { shadow = 1024 } = {}) {
  const r = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false });
  r.outputColorSpace = T.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
  const near = { minFilter: T.NearestFilter, magFilter: T.NearestFilter } as const;
  const lit = new T.WebGLRenderTarget(4, 4, near), geo = new T.WebGLRenderTarget(4, 4, { ...near, count: 2, type: T.HalfFloatType });
  geo.textures[1].type = T.UnsignedByteType;
  const lam = new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide });
  const gm = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { id: { value: 0 } },
    vertexShader: 'out vec3 n;out float z;void main(){vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;n=normalMatrix*normal;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'precision highp float;uniform float id;in vec3 n;in float z;layout(location=0) out vec4 a;layout(location=1) out vec4 b;void main(){vec3 m=normalize(n);if(!gl_FrontFacing)m=-m;a=vec4(m,z);b=vec4(id/255.,0.,0.,1.);}' });
  const perId: Record<number, T.ShaderMaterial> = {}; const matFor = (id: number) => perId[id] ??= (() => { const m = gm.clone(); m.uniforms.id.value = id; return m; })();
  const L = new T.DirectionalLight(0xffffff, Math.PI); L.castShadow = true; L.shadow.mapSize.set(shadow, shadow);
  Object.assign(L.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .1, far: 60 }); L.shadow.bias = -.0008; L.shadow.normalBias = .02;
  const U = { tLit: { value: lit.texture }, tNrm: { value: geo.textures[0] }, tId: { value: geo.textures[1] }, res: { value: new T.Vector2() }, px: { value: 1 }, time: { value: 0 }, lines: { value: 0 }, flash: { value: 0 }, night: { value: 0 }, aim: { value: new T.Vector2(800, 600) }, kind: { value: new Int32Array(32) }, key: { value: new T.Vector3(-.4, .5, .766) } };
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: quadVS, fragmentShader: inkFS, uniforms: U, depthTest: false })), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; qs.add(q);
  let W = 0, H = 0;
  const gl = r.getContext() as WebGL2RenderingContext;
  let fence: WebGLSync | null = null;
  return {
    /** Whether the device is still drawing the last picture. Sending more would freeze the page. */
    busy() {
      if (!fence) return false;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(fence);
      fence = null;
      return false;
    },
    lost: () => r.getContext().isContextLost(),
    size(w: number, h: number) {
      W = w; H = h; r.setSize(w, h, false); lit.setSize(w, h); geo.setSize(w, h);
      U.res.value.set(w, h);
      U.px.value = Math.max(w / 1600, h / 1200) * (h > w ? 0.75 : 1);
    },
    draw(scene: T.Scene, cam: T.PerspectiveCamera, look: Look) {
      cam.aspect = W / H; cam.updateProjectionMatrix(); L.position.set(...look.light); scene.add(L);
      for (const [n, i] of Object.entries(idMap)) U.kind.value[i] = KIND[n] ?? 0;
      const ms: T.Mesh[] = []; scene.traverse(o => o instanceof T.Mesh && ms.push(o));
      for (const o of ms) o.material = lam;
      r.setRenderTarget(lit); r.setClearColor(0, 1); r.clear(); r.render(scene, cam);
      r.shadowMap.autoUpdate = false; for (const o of ms) o.material = matFor(o.userData.id);
      r.setRenderTarget(geo); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.shadowMap.autoUpdate = true;
      const [x, y] = look.aim ?? [800, 600];
      U.time.value = look.time; U.lines.value = look.lines ?? 0; U.night.value = look.night ? 1 : 0; U.flash.value = look.flash ? 1 : 0;
      U.aim.value.set((x / 1600) * W / U.px.value, (1 - y / 1200) * H / U.px.value);
      r.setRenderTarget(null); r.render(qs, qc); scene.remove(L);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    },
  };
}
