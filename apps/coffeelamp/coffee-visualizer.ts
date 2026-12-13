// <coffee-visualizer>: the coffee as a drop-in element for any page. Bundled to public/coffee-visualizer.js, served with
// open CORS so other sites can load it as a module (public/_headers):
//
//   <script type="module" src="https://coffeelamp.notryanquinn.workers.dev/coffee-visualizer.js"></script>
//   <coffee-visualizer roast="50" cream="50"></coffee-visualizer>
//
// Attributes (and the same-named properties): roast 0 light to 100 dark, cream 0 black to 100 lots (raising it pours),
// view "full" (the coffee fills the element, the default) or "lamp" (a lava lamp in a dark room). It fills its own box,
// stirs with a drag, stops drawing while off screen, and stands still under reduced motion. Coffee Visualizer's own page
// (public/index.html) is built on it.

const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uStir;
uniform float uRoast, uCream, uFull;
// The pour: seconds since it started and since it stopped (it falls under gravity, so each part of the stream has its own age).
uniform float uSinceStart, uSinceStop, uPouring;
// The cream in the fluid simulation, a texture over the rectangle uDyeRect (x0, y0, x1, y1).
uniform sampler2D uDye; uniform vec4 uDyeRect;
const vec3 creamC=vec3(.86,.72,.54);
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}
// The glass's half-width at height y: narrow at the top, widest a third of the way up, pinched where it meets the base.
float glassR(float y){return .15+.13*smoothstep(.62,-.3,y)-.06*smoothstep(-.32,-.56,y);}
// The coffee at q, unlit: an oil painting, noise warped by noise warped by noise, drifting up; f comes back for the lighting.
vec3 coffee(vec2 q, out float f){
  vec3 base=mix(vec3(.24,.12,.045),vec3(.035,.018,.012),uRoast);
  vec3 mid=mix(vec3(.55,.31,.11),vec3(.16,.08,.04),uRoast);
  vec3 vein=mix(vec3(.95,.68,.32),vec3(.62,.42,.2),uRoast);
  q+=uStir;float t=uTime*.035;
  vec2 w=vec2(fbm(q+vec2(0.,-t*2.)),fbm(q+vec2(5.2,1.3)+t));
  vec2 w2=vec2(fbm(q+3.*w+vec2(1.7,9.2)+.6*t),fbm(q+3.*w+vec2(8.3,2.8)-t));
  f=fbm(q+3.5*w2);
  vec3 cof=mix(base,mid,smoothstep(.45,.9,f)*.65);
  cof=mix(cof,vein*.6,smoothstep(.55,.95,w2.y)*.25);
  // Thin sand-painting veins that follow the flow; creamer turns them pale and widens them.
  float layer=abs(fract(f*10.+w2.x*2.)-.5);
  cof+=mix(vein,creamC,uCream)*(1.-smoothstep(0.,.03+.03*uCream,layer))*(.32+.12*uCream)*smoothstep(.35,.75,f);
  // Creamer clouds the coffee and marbles through it in ribbons, more of both the more is in.
  cof=mix(cof,mix(mid,creamC,.5),uCream*.3);
  float ribbon=smoothstep(.66-.28*uCream,.86-.22*uCream,f+w2.x*.35);
  return mix(cof,creamC*mix(.75,1.,f),ribbon*uCream*.5);
}
// The falling stream, by the physics of a jet in air (one unit here is about 20 cm, so g is 49). A parcel z below the spout
// has fallen for tf = (v - v0) / g at v = sqrt(v0² + 2gz): it is there only if the pour started more than tf ago (and, once
// stopped, stopped less than tf ago), so the head and the tail both fall and speed up. It thins as it speeds up (the same
// flow through a smaller section: width ∝ 1/√v), and surface tension's ripple (Rayleigh-Plateau) grows exponentially with
// time in the air, so a long fall necks and breaks into beads.
const float G=49.,V0=2.2,W0=.012;
float stream(vec2 p,float top,float px,out float shade){
  shade=0.;float z=top-p.y;if(z<0.)return 0.;
  float v=sqrt(V0*V0+2.*G*z),tf=(v-V0)/G;
  if(tf>uSinceStart||(uPouring<.5&&tf<uSinceStop))return 0.;
  float released=uTime-tf,a=min(1.8,.008*exp(46.*tf));
  float w=W0*sqrt(V0/v)*max(0.,1.+a*sin(6.2832*24.*released))*(1.-.2*min(1.,a));
  float x=p.x-.003*sin(released*13.)*min(1.,a*2.);
  shade=sqrt(max(0.,1.-x*x/max(w*w,1e-8)));
  return 1.-smoothstep(w-px,w+px,abs(x));
}
float dyeAt(vec2 p){vec2 u=(p-uDyeRect.xy)/(uDyeRect.zw-uDyeRect.xy);
  if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return 0.;return texture2D(uDye,u).r;}
// Cream in the coffee: a plume from the simulation, with the marble's own grain through it so it reads as silk, not fog.
vec3 withCream(vec3 cof,float d,float f){float c=clamp((1.-exp(-3.*d))*(.7+.6*f),0.,1.);return mix(cof,creamC*(.78+.3*f),c*.92);}
void main(){
  float s=min(uRes.x,uRes.y);float f;
  if(uFull>.5){
    // The whole screen is the cup: bigger swirls, lit warm from below, darker at the edges.
    vec2 p=(gl_FragCoord.xy-.5*uRes)/s*2.;vec2 top=.5*uRes/s*2.;
    vec3 col=coffee(vec2(p.x*1.2,p.y*.9),f);
    float vig=1.-smoothstep(.4,1.5,length(p/vec2(top.x*1.1,top.y*1.3)));
    col*=(.55+.75*vig)*(.9+.35*smoothstep(top.y,-top.y,p.y));
    col=withCream(col,dyeAt(p),f);
    col+=(hash(gl_FragCoord.xy+fract(uTime))-.5)*.018;
    gl_FragColor=vec4(col,1.);return;
  }
  vec2 p=(gl_FragCoord.xy-.5*uRes)/s*2.5; p.y+=.02;
  // The room: dark and warm, lit by the lamp.
  float glow=exp(-length((p-vec2(0.,-.05))*vec2(1.,.7))*1.7);
  vec3 col=vec3(.05,.028,.016)+vec3(.5,.26,.1)*glow*.42;
  if(p.y<-.93){float d=-.93-p.y;col=mix(vec3(.13,.07,.035),vec3(.06,.03,.015),smoothstep(0.,.5,d));
    col+=vec3(.55,.3,.12)*exp(-abs(p.x)*2.2)*exp(-d*5.)*.4;}
  // The base: a brass frustum, with a lit band where the bulb sits.
  if(p.y<-.55&&p.y>-.93){float t=(-.55-p.y)/.38;float r=mix(.16,.3,t);
    if(abs(p.x)<r){float x=p.x/r;float sh=.55+.45*sqrt(max(0.,1.-x*x));
      vec3 brass=mix(vec3(.36,.22,.08),vec3(.9,.7,.36),sh*sh)*(.65+.35*sin(x*1.5+.4));
      brass+=vec3(1.,.9,.7)*exp(-pow((x+.35)*6.,2.))*.3;
      if(t<.09)brass=mix(brass,vec3(1.,.7,.33),.5*(1.-t/.09));
      col=brass;}}
  // The cap: a short brass cone.
  if(p.y>.62&&p.y<.84){float t=(p.y-.62)/.22;float r=mix(.15,.06,t);
    if(abs(p.x)<r){float x=p.x/r;float sh=.5+.5*sqrt(max(0.,1.-x*x));
      col=mix(vec3(.32,.2,.07),vec3(.85,.66,.34),sh*sh)+vec3(1.,.9,.7)*exp(-pow((x+.4)*6.,2.))*.25;}}
  // The stream above the lamp, falling into the cap.
  if(p.y>.62){float sh;float m=stream(p,.5*uRes.y/s*2.5+.02,1.5*2.5/s,sh);
    col=mix(col,creamC*(.62+.45*sh)+vec3(1.,.95,.85)*pow(sh,8.)*.15,m);}
  // The glass and what is in it.
  if(p.y>=-.55&&p.y<=.62){float r=glassR(p.y);
    if(abs(p.x)<r){float x=p.x/r;
      vec3 cof=coffee(vec2(p.x*2.6,p.y*1.5),f);
      cof=withCream(cof,dyeAt(p),f);
      // Lit from the bulb below: brighter low down and through the middle, darker at the sides of the glass.
      float body=sqrt(max(0.,1.-x*x));
      cof*=(.6+.8*body)*(.85+.6*smoothstep(.6,-.55,p.y));
      cof+=vec3(1.,.5,.18)*.09*smoothstep(-.2,-.55,p.y)*body;
      // The glass: a dark rim, a long highlight on the left, a faint one on the right.
      cof=mix(cof,vec3(.03,.018,.01),smoothstep(.86,1.,abs(x))*.7);
      cof+=vec3(1.,.96,.9)*exp(-pow((x+.55)*7.,2.))*.16;
      cof+=vec3(1.,.9,.8)*exp(-pow((x-.7)*12.,2.))*.05;
      col=cof;}}
  col+=(hash(gl_FragCoord.xy+fract(uTime))-.5)*.018;
  gl_FragColor=vec4(col,1.);
}`;

// The fluid: a small stable-fluids simulation (semi-Lagrangian advection, a pressure solve so it can't compress,
// vorticity confinement to keep its curls). Three things move it: the bulb heats the bottom middle and warm coffee rises
// (the lamp's slow turnover), cold cream is denser so it sinks, and the poured jet pushes down where it lands. Cream is a
// dye it carries; the dye slowly mixes into the whole glass.
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const glassR = (y: number) => .15 + .13 * smooth(.62, -.3, y) - .06 * smooth(-.32, -.56, y);
interface Jet { x: number; r: number; v: number }
type Fluid = ReturnType<typeof makeFluid>;
const makeFluid = (x0: number, y0: number, x1: number, y1: number, W: number, H: number, isSolid: (x: number, y: number) => boolean) => {
  const n = W * H, cw = (x1 - x0) / W, ch = (y1 - y0) / H;
  const f = () => new Float32Array(n);
  let vx = f(), vy = f(), dye = f(), heat = f(), tx = f(), ty = f(), td = f(), th = f();
  const p = f(), div = f(), curl = f(), solid = new Uint8Array(n), px = new Uint8Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) solid[j * W + i] = isSolid(x0 + (i + .5) * cw, y0 + (j + .5) * ch) ? 1 : 0;
  const S = (i: number, j: number) => i < 0 || j < 0 || i >= W || j >= H || solid[j * W + i] === 1;
  const at = (a: Float32Array, k: number) => a[k] ?? 0;
  const sample = (a: Float32Array, x: number, y: number) => {
    x = Math.min(W - 1, Math.max(0, x - .5)); y = Math.min(H - 1, Math.max(0, y - .5));
    const i = Math.min(W - 2, x | 0), j = Math.min(H - 2, y | 0), s = x - i, t = y - j, k = j * W + i;
    return (at(a, k) * (1 - s) + at(a, k + 1) * s) * (1 - t) + (at(a, k + W) * (1 - s) + at(a, k + W + 1) * s) * t;
  };
  const advect = (src: Float32Array, dst: Float32Array, vxs: Float32Array, vys: Float32Array, dt: number) => {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i;
      dst[k] = solid[k] ? 0 : sample(src, i + .5 - dt * at(vxs, k) / cw, j + .5 - dt * at(vys, k) / ch); }
  };
  // A neighbour's value, or this cell's own where the neighbour is wall (so walls neither push nor leak).
  const nb = (a: Float32Array, k: number, i: number, j: number, di: number, dj: number) => S(i + di, j + dj) ? at(a, k) : at(a, k + di + dj * W);
  const project = () => {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (solid[k]) continue;
      div[k] = -.5 * ((S(i + 1, j) ? 0 : at(vx, k + 1)) - (S(i - 1, j) ? 0 : at(vx, k - 1)) + (S(i, j + 1) ? 0 : at(vy, k + W)) - (S(i, j - 1) ? 0 : at(vy, k - W))); p[k] = 0; }
    for (let it = 0; it < 24; it++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (solid[k]) continue;
      p[k] = (at(div, k) + nb(p, k, i, j, 1, 0) + nb(p, k, i, j, -1, 0) + nb(p, k, i, j, 0, 1) + nb(p, k, i, j, 0, -1)) / 4; }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (solid[k]) { vx[k] = vy[k] = 0; continue; }
      vx[k] = at(vx, k) - .5 * (nb(p, k, i, j, 1, 0) - nb(p, k, i, j, -1, 0));
      vy[k] = at(vy, k) - .5 * (nb(p, k, i, j, 0, 1) - nb(p, k, i, j, 0, -1)); }
  };
  const nudges: [number, number, number, number][] = [];
  return {
    rect: [x0, y0, x1, y1] as const, W, H, px,
    /** A stir: the fluid under (x, y) is pushed by (dx, dy), in scene units. */
    stir(x: number, y: number, dx: number, dy: number) { nudges.push([x, y, dx, dy]); },
    clear(keep: number) { for (let i = 0; i < n; i++) dye[i] = at(dye, i) * keep; },
    step(dt: number, jet: Jet | null, mixRate: number) {
      // The bulb's heat, rising; cold cream, sinking; the jet, pushing down; hands, stirring.
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (solid[k]) continue;
        const x = x0 + (i + .5) * cw, y = y0 + (j + .5) * ch;
        let h = at(heat, k); if (y < y0 + .12) h += dt * 2.2 * Math.exp(-x * x / .006); heat[k] = h * (1 - dt * .35);
        vx[k] = at(vx, k) * (1 - dt * .35); vy[k] = (at(vy, k) + dt * (.55 * at(heat, k) - 1.1 * at(dye, k))) * (1 - dt * .35);
        if (jet && y > y1 - 3 * ch && Math.abs(x - jet.x) < jet.r) { dye[k] = Math.min(1.6, at(dye, k) + dt * 9); vy[k] = -jet.v; vx[k] = at(vx, k) * .5; }
      }
      for (const [x, y, dx, dy] of nudges.splice(0)) { const ci = Math.floor((x - x0) / cw), cj = Math.floor((y - y0) / ch);
        for (let j = cj - 3; j <= cj + 3; j++) for (let i = ci - 3; i <= ci + 3; i++) { if (S(i, j)) continue; const k = j * W + i, w = Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / 5);
          vx[k] = at(vx, k) + dx / Math.max(dt, .008) * .6 * w; vy[k] = at(vy, k) + dy / Math.max(dt, .008) * .6 * w; } }
      // Vorticity confinement: puts back the small swirls the grid smooths away, so edges curl like real mixing.
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; curl[k] = .5 * ((at(vy, k + 1) - at(vy, k - 1)) - (at(vx, k + W) - at(vx, k - W))); }
      for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) { const k = j * W + i; if (solid[k]) continue;
        const nx = .5 * (Math.abs(at(curl, k + 1)) - Math.abs(at(curl, k - 1))), ny = .5 * (Math.abs(at(curl, k + W)) - Math.abs(at(curl, k - W))), l = Math.hypot(nx, ny) + 1e-5;
        vx[k] = at(vx, k) + dt * 9 * (ny / l) * at(curl, k) * cw; vy[k] = at(vy, k) - dt * 9 * (nx / l) * at(curl, k) * ch; }
      // A touch of viscosity: each cell leans toward its neighbours, which also stops the grid's odd-even ripple.
      for (const [a, b] of [[vx, tx], [vy, ty]] as const) { b.set(a); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (solid[k]) continue;
        a[k] = .6 * at(b, k) + .1 * (nb(b, k, i, j, 1, 0) + nb(b, k, i, j, -1, 0) + nb(b, k, i, j, 0, 1) + nb(b, k, i, j, 0, -1)); } }
      project();
      advect(vx, tx, vx, vy, dt); advect(vy, ty, vx, vy, dt); [vx, tx] = [tx, vx]; [vy, ty] = [ty, vy];
      project();
      advect(dye, td, vx, vy, dt); advect(heat, th, vx, vy, dt); [dye, td] = [td, dye]; [heat, th] = [th, heat];
      // Cream mixing in: what fades from the plumes is what marbles through the glass.
      let sum = 0, cells = 0;
      for (let k = 0; k < n; k++) { if (solid[k]) continue; cells++; const d = at(dye, k); sum += d; dye[k] = d * (1 - dt * mixRate); px[k] = Math.min(255, d * (1 - dt * mixRate) * 200); }
      return cells ? sum / cells : 0;
    },
  };
};

/** A fader's attribute as 0 to 1: a number from 0 to 100, else the fallback. */
const percent = (v: string | null, fallback: number) => { const x = v === null || v.trim() === "" ? NaN : Number(v); return Number.isFinite(x) ? Math.min(100, Math.max(0, x)) / 100 : fallback; };
const G = 49, V0 = 2.2; // as in the shader: gravity and the spout's speed, one unit about 20 cm

export class CoffeeVisualizer extends HTMLElement {
  static observedAttributes = ["roast", "cream", "view"];
  #canvas = document.createElement("canvas");
  #stopDrawing: (() => void) | null = null;
  // What is in the glass. Roast eases to its attribute. Creamer goes in only as fast as it pours (`poured`); what has gone in
  // shows first as plumes in the fluid and marbles into the whole glass (`mixed`) over the next few seconds.
  #s = { roast: .5, poured: 0, mixed: 0, pouring: false, start: -1e3, stop: -1e3, started: false };

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = ":host{display:block;position:relative;overflow:hidden;min-height:160px;background:#1d0f08}" +
      "canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}canvas:active{cursor:grabbing}";
    root.append(style, this.#canvas);
  }

  get roast() { return percent(this.getAttribute("roast"), .7) * 100; }
  set roast(v: number) { this.setAttribute("roast", String(v)); }
  get cream() { return percent(this.getAttribute("cream"), 0) * 100; }
  set cream(v: number) { this.setAttribute("cream", String(v)); }
  get view(): "full" | "lamp" { return this.getAttribute("view") === "lamp" ? "lamp" : "full"; }
  set view(v: "full" | "lamp") { this.setAttribute("view", v); }
  /** Where things stand: the faders, how much creamer is in so far, how much of it has marbled through, and the view. */
  state() {
    const s = this.#s;
    return { roast: this.roast, cream: this.cream, inGlass: Math.round(s.poured * 100), mixed: Math.round(s.mixed * 100), pouring: s.pouring, view: this.view };
  }

  connectedCallback() {
    // The first look starts already poured and marbled; only a later raise pours.
    if (!this.#s.started) { const c = this.cream / 100; Object.assign(this.#s, { roast: this.roast / 100, poured: c, mixed: c, started: true }); }
    this.#stopDrawing ??= this.#draw();
  }
  disconnectedCallback() { this.#stopDrawing?.(); this.#stopDrawing = null; }

  #draw(): (() => void) | null {
    const c = this.#canvas, s = this.#s, el = this;
    const gl = c.getContext("webgl", { antialias: true, premultipliedAlpha: false });
    if (!gl) { this.dispatchEvent(new CustomEvent("coffee-no-webgl", { bubbles: true })); return null; }
    const sh = (type: number, src: string) => { const x = gl.createShader(type); if (!x) return null; gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const prog = gl.createProgram(), vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!prog || !vs || !fs) return null;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = { res: U("uRes"), time: U("uTime"), stir: U("uStir"), roast: U("uRoast"), cream: U("uCream"), full: U("uFull"),
      sinceStart: U("uSinceStart"), sinceStop: U("uSinceStop"), pouring: U("uPouring"), dye: U("uDye"), dyeRect: U("uDyeRect") };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k ?? 0, v ?? 0);
    gl.uniform1i(u.dye, 0);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // One simulation for the lamp's glass; in the full view, one the size of the element with no glass walls.
    let fluid: Fluid | null = null, fluidKey = "";
    const full = () => el.view === "full";
    const fluidFor = () => {
      const m = Math.min(c.width, c.height), key = full() ? `full ${c.width}x${c.height}` : "lamp";
      if (key !== fluidKey || !fluid) {
        fluidKey = key;
        if (full()) { const ax = c.width / m, ay = c.height / m, H = 96, W = Math.min(200, Math.round(H * ax / ay)); fluid = makeFluid(-ax, -ay, ax, ay, W, H, () => false); }
        else fluid = makeFluid(-.29, -.55, .29, .62, 50, 100, (x, y) => Math.abs(x) > glassR(y) - .004);
      }
      return fluid;
    };

    // Stirring: a drag pushes the fluid itself, and nudges the marble along with it.
    const stir = { x: 0, y: 0, vx: 0, vy: 0 }; let last: { x: number; y: number } | null = null;
    const toScene = (cx: number, cy: number): [number, number] => {
      const r = c.getBoundingClientRect(), d = c.width / Math.max(1, r.width), m = Math.min(c.width, c.height), k = (full() ? 2 : 2.5) / m;
      return [((cx - r.left) * d - c.width / 2) * k, (c.height / 2 - (cy - r.top) * d) * k + (full() ? 0 : .02)];
    };
    const down = (e: PointerEvent) => { last = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!last) return; const r = c.getBoundingClientRect(), k = 2.5 / Math.max(1, Math.min(r.width, r.height));
      stir.vx -= (e.clientX - last.x) * k * .5; stir.vy += (e.clientY - last.y) * k * .5;
      const [ax, ay] = toScene(last.x, last.y), [bx, by] = toScene(e.clientX, e.clientY); fluid?.stir(bx, by, bx - ax, by - ay);
      last = { x: e.clientX, y: e.clientY }; };
    const up = () => { last = null; };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);

    // It fills its own box, and draws only while some of it is on screen.
    const fit = () => { const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
      c.width = Math.max(1, Math.round(r.width * d)); c.height = Math.max(1, Math.round(r.height * d)); gl.viewport(0, 0, c.width, c.height); };
    const sizer = new ResizeObserver(fit); sizer.observe(this); fit();
    let raf = 0, visible = true, prev = performance.now();
    const t0 = prev;
    const seen = new IntersectionObserver(([e]) => { visible = e?.isIntersecting ?? true; if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(frame); } });
    seen.observe(this);

    const frame = (ms: number) => {
      raf = 0; if (!visible) return;
      const dt = Math.min(.033, Math.max(0, (ms - prev) / 1000)); prev = ms;
      const now = (ms - t0) / 1000, t = reduced ? 40 : now + 40, isFull = full();
      s.roast += (el.roast / 100 - s.roast) * Math.min(1, dt * 2);
      // The pour: while there is creamer still to go in, at about 12% of the glass a second. Lowering the cream clears it.
      const want = el.cream / 100, sim = fluidFor();
      const pouring = !reduced && want > s.poured + .002;
      if (pouring && !s.pouring) s.start = now; if (!pouring && s.pouring) s.stop = now; s.pouring = pouring;
      if (pouring) s.poured = Math.min(want, s.poured + dt * .12); else if (want < s.poured) { s.poured = want; sim.clear(.3); }
      if (reduced) s.poured = want;
      // The stream lands after its fall (from the top of the box to the top of the glass; in the full view there is no air to fall through).
      const m = Math.min(c.width, c.height), fall = isFull ? 0 : Math.max(0, .5 * c.height / m * 2.5 + .02 - .62);
      const v = Math.sqrt(V0 * V0 + 2 * G * fall), land = (v - V0) / G;
      const arriving = now - s.start > land && (pouring || now - s.stop < land);
      const meanDye = reduced ? 0 : sim.step(dt, arriving ? { x: .012 * Math.sin(now * 2.3) + .006 * Math.sin(now * 5.1), r: isFull ? .022 : .016, v: Math.min(3, v * .3) } : null, .16);
      // What has gone in and isn't plume any more is mixed through: `mixed` follows `poured` less what still shows as plume.
      const target = reduced ? want : Math.max(0, s.poured - meanDye * .5);
      s.mixed += (target - s.mixed) * Math.min(1, dt * (target > s.mixed ? .6 : 2));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, sim.W, sim.H, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, sim.px);
      stir.x += stir.vx; stir.y += stir.vy; stir.vx *= .9; stir.vy *= .9; stir.x *= .995; stir.y *= .995;
      gl.uniform2f(u.res, c.width, c.height); gl.uniform1f(u.time, t); gl.uniform2f(u.stir, stir.x, stir.y);
      gl.uniform1f(u.roast, s.roast); gl.uniform1f(u.cream, s.mixed); gl.uniform1f(u.full, isFull ? 1 : 0);
      gl.uniform1f(u.sinceStart, now - s.start); gl.uniform1f(u.sinceStop, now - s.stop); gl.uniform1f(u.pouring, pouring ? 1 : 0);
      const [x0, y0, x1, y1] = sim.rect; gl.uniform4f(u.dyeRect, x0, y0, x1, y1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    // Taken off the page: stop drawing, let go of the observers and hand the GPU context back.
    return () => {
      cancelAnimationFrame(raf); raf = 0; visible = false; sizer.disconnect(); seen.disconnect();
      c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }
}

if (!customElements.get("coffee-visualizer")) customElements.define("coffee-visualizer", CoffeeVisualizer);
