// Draws the apartment block. Each window is one instanced quad; a small ray cast gives every room real depth.
// The DOM grid stays the source of truth for position, text and keyboard use. No WebGL2: the CSS windows show instead.
const VS = `#version 300 es
layout(location=0) in vec2 q; layout(location=1) in vec4 rect; layout(location=2) in vec4 info;
uniform vec2 res; uniform float pad; out vec2 p; flat out vec2 size; flat out vec4 inf; flat out vec2 org;
void main(){ size=rect.zw; org=rect.xy; inf=info; p=mix(vec2(-pad),size+pad,q); vec2 s=(org+p)/res*2.-1.; gl_Position=vec4(s.x,-s.y,0,1); }`;
const FS = `#version 300 es
precision highp float; in vec2 p; flat in vec2 size; flat in vec4 inf; flat in vec2 org; out vec4 o;
uniform vec2 res,cam; uniform float t,on,cand,mains,open,roll,pass,pad,far,hot;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float box(vec2 a,vec2 lo,vec2 hi){vec2 d=max(lo-a,a-hi);return length(max(d,0.))+min(max(d.x,d.y),0.);}
float n2(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);float k=dot(i,vec2(1.,57.));return mix(mix(h1(k),h1(k+1.),f.x),mix(h1(k+57.),h1(k+58.),f.x),f.y);}
vec3 lampCol(float s){return mix(vec3(1.,.68,.27),vec3(1.,.84,.52),h1(s+3.));}
void main(){
  float state=mod(floor(inf.x+.01),10.),cover=floor(inf.x/10.+.001)/100.,was=floor(fract(inf.x+.01)*10.),seed=inf.y,age=inf.z,now=inf.w; // 0 power on, 1 power off, 2 not recorded, 3 later. now: 1 is this hour, .3 is the hour of the last cut, which keeps a candle
  // How lit the room is. The current window follows the power; the others light up once, in the order the hours happened.
  float lev=now>.5?on:state<.5?smoothstep(0.,.18,open-pow(seed/167.,.8)*1.02-h1(seed)*.08):0.;
  float glow=mix(1.,.46,smoothstep(0.,5.,age))*(now>.5?1.:mains); vec2 W=size;
  float d=box(p,vec2(0.),W); float wax=now>.5?cand:now>.2?1.:0.;
  if(pass<.5){ // light spilling onto the wall
    float a=0.; vec3 c=vec3(1.,.55,.20);
    if(state<.5) a=.19*(1.-cover*.8)*glow*lev*exp(-max(d,0.)/(pad*.26))*mix(.35,1.3,smoothstep(0.,W.y,p.y));
    if(now>.5){ float room=.95*lev*exp(-max(d,0.)/(pad*.46)),wick=.62*cand*(.86+.14*sin(t*7.+sin(t*3.1)*2.))*exp(-max(d,0.)/(pad*.44)); if(state>1.5){room=0.;wick=0.;}
      a=room+wick; c=(vec3(1.,.80,.42)*room+vec3(1.,.52,.18)*wick)/max(a,.001);}
    else if(now>.2){ a=.5*(.86+.14*sin(t*7.+sin(t*3.1)*2.))*exp(-max(d,0.)/(pad*.40)); c=vec3(1.,.52,.18); }
    if(d<0.) a=0.; a*=smoothstep(pad,pad*.7,d); o=vec4(c*a,0.); return; }
  float px=max(1.,min(W.x,W.y)*.045), fr=now>.5?pad*.42:px*1.3;
  if(d>fr+px*2.5){discard;}
  vec2 sl=clamp((org+p-cam)/far,vec2(-.62,-.26),vec2(.62,.24)); vec3 col; float alpha=1.;
  if(d>0.){ // surround: frame, sill and the shadow under it
    if(d<fr){ vec3 iv=now>.5?vec3(1.,.96,.87):vec3(.115,.185,.21)*mix(1.,.8,age/6.);
      float up=smoothstep(0.,-fr,p.y), dn=smoothstep(W.y,W.y+fr,p.y);
      col=iv*(1.+.35*up-.30*dn); }
    else { alpha=(p.y>W.y?.55:.22)*smoothstep(fr+px*2.5,fr,d); col=vec3(0.); }
    o=vec4(col*alpha,alpha); return; }
  float rv=min(W.x,W.y)*.16; vec2 g=p+sl*rv; // the glass sits back inside the wall
  if(g.x<0.||g.y<0.||g.x>W.x||g.y>W.y){ float lit=.05+.50*glow*lev*step(state,1.5); vec3 base=vec3(.10,.155,.175);
    col=base*(g.y<0.?.45:g.y>W.y?1.5:.85)+lampCol(seed)*lit*(g.y>W.y?.8:.35); o=vec4(col,1.); return; }
  vec2 u=g/W; float under=smoothstep(0.,.22,u.y);
  if(state>1.5&&state<2.5){ // the shutter comes down over whatever was there, each at its own moment
    float edge=clamp(roll*1.7-h1(seed+13.)*.7,0.,1.); edge*=edge; if(u.y>edge){ state=was; lev=was<.5?1.:0.; } }
  if(cover>0.&&state<1.5){ if(u.y<cover) state=2.; else under=min(under,.35+.65*smoothstep(cover,cover+.10,u.y)); } // a shutter part of the way down: the rest of that hour wasn't seen
  if(state>1.5&&state<2.5){ // roller shutter: nobody was watching
    float pitch=max(3.,W.y/9.), f=fract(g.y/pitch); float s=.55+.45*sin(f*6.283+.6);
    col=mix(vec3(.17,.235,.25),vec3(.40,.50,.52),s*s)*mix(.45,1.,under); col*=mix(.94,1.06,n2(g*.5+seed));
    col+=.10*smoothstep(.9,1.,u.y)*step(.1,u.x); if(cover>0.) col=mix(col,vec3(.50,.60,.61),smoothstep(cover-.055,cover-.03,u.y)*.8); o=vec4(col,1.); return; }
  if(state>2.5){ // new glass with builder's tape
    float a=abs(u.y-u.x),b=abs(u.y-1.+u.x),w=.055; float tp=1.-smoothstep(w,w+.03,min(a,b));
    col=vec3(.055,.095,.11)+tp*vec3(.12,.15,.15); col*=mix(.6,1.,under); o=vec4(col,1.); return; }
  // cast a ray into the room
  float m=min(W.x,W.y), dep=min(max(W.y,W.x*.7)*1.25,W.x*2.2); vec2 lo=vec2(-.18*W.x,-.05*W.y),hi=vec2(1.18*W.x,1.06*W.y);
  vec2 tt=vec2((sl.x>0.?hi.x-g.x:lo.x-g.x)/sl.x,(sl.y>0.?hi.y-g.y:lo.y-g.y)/sl.y);
  float z=min(min(tt.x,tt.y),dep); vec3 hit=vec3(g+sl*z,z);
  vec3 wall=mix(vec3(.93,.80,.60),mix(vec3(.80,.60,.42),vec3(.86,.66,.58),step(.6,h1(seed+9.))),h1(seed+5.)*.7);
  vec3 mat=wall; if(z==tt.y) mat=sl.y>0.?vec3(.42,.26,.16):vec3(.95,.88,.74); else if(z==tt.x) mat=wall*.72;
  else { vec2 b=(hit.xy-lo)/(hi-lo); float pic=box(b,vec2(.18+.4*h1(seed+2.),.24),vec2(.36+.4*h1(seed+2.),.46)); if(h1(seed+8.)>.45&&pic<0.) mat=mix(vec3(.30,.40,.42),vec3(.70,.32,.20),h1(seed+1.)); if(b.y>.93) mat*=.7; }
  float isOn=lev>.001?1.:0.; vec3 L=vec3(W.x*(.3+.4*h1(seed+4.)),W.y*.10,dep*.5); float r2=dot(hit-L,hit-L)/(m*m);
  vec3 lc=now>.5?vec3(1.,.84,.55):lampCol(seed);
  col=mat*lc*(.86+1.35/(1.+.75*r2))*isOn*(now>.5?1.35:glow);
  // things in the room, half way back
  vec2 f=(g+clamp(sl*dep*.42,-.20*W,.20*W)*(now>.5?.45:1.))/W; float asp=W.x/W.y; float fit=min(1.,asp*1.35); vec2 v=vec2((f.x-.5)*asp,1.-(1.-f.y)); float k=now>.5?.1:h1(seed+6.),sh=1.;
  float side=(now>.5?0.:h1(seed+7.)-.5)*asp*.5; v.x-=side; v=vec2(v.x,v.y-1.)/fit+vec2(0.,1.);
  if(k<.20){ sh=min(length((v-vec2(0.,.565))*vec2(1.08,.94))-.10,min(box(v,vec2(-.02,.62),vec2(.02,.74))-.02,box(v,vec2(-.12,.84),vec2(.12,1.4))-.115)); }          // someone home
  else if(k<.42){ float st=box(v,vec2(-.012,.60),vec2(.012,.9)); vec2 a=vec2(abs(v.x),v.y); float lf=length((a-vec2(.10,.60))*vec2(1.,.62))-.085; lf=min(lf,length((v-vec2(0.,.50))*vec2(1.7,.7))-.10); sh=min(min(st,lf),box(v,vec2(-.10,.86),vec2(.10,1.1))-.01);} // plant
  else if(k<.58){ sh=min(box(v,vec2(-.30,.80),vec2(.30,1.2))-.03,box(v,vec2(-.34,.62),vec2(.34,.86))-.05);} // sofa
  float blk=1.-smoothstep(0.,1.6/W.y,sh); col=mix(col,col*.10+vec3(.03,.012,.004)*isOn,blk);
  float lamp=length((vec2(hit.x,hit.y)-vec2(L.x,L.y))/m);
  vec2 lq=(g+sl*dep*.5)-L.xy; float shade=box(lq,vec2(-.10,-.02)*m,vec2(.10,.07)*m)-.02*m; float cord=box(lq,vec2(-.5,-m),vec2(.5,0.));
  if(isOn>.5){ col=mix(col,vec3(1.,.93,.74)*(now>.5?1.25:glow*1.15),1.-smoothstep(0.,1.5,shade)); col+=lc*.55*glow*exp(-max(shade,0.)/(m*.16)); }
  if(k>.72&&now<.5){ float cw=.17+.10*h1(seed+11.); float c=min(u.x,1.-u.x); if(c<cw){ float fold=.72+.28*sin(c/cw*18.); vec3 cl=mix(vec3(.78,.34,.16),vec3(.86,.70,.50),h1(seed+12.)); col=mix(col*.25,cl*fold*(isOn*(.50+.5*glow)),.86);} }
  if(lev<.999){ // dark glass holds the sky
    vec3 room=col; col=mat*vec3(.018,.030,.036); float sheen=smoothstep(.0,.10,abs(fract((u.x*asp+u.y*.55+cam.x/res.x*.5+seed*.13)*.62)-.5)-.33);
    col+=mix(vec3(.050,.100,.118),vec3(.020,.045,.056),u.y)*(1.+.55*sheen)*mix(1.,.72,age/6.);
    if(wax>.01){ // one candle
      float fl=.9+.1*sin(t*9.+sin(t*4.3)*2.); vec2 c=vec2((u.x-.5)*asp,u.y); float s=min(1.,asp*1.2);
      float body=box(c,vec2(-.10,.66)*vec2(s,1.),vec2(.10,1.)*vec2(s,1.)); vec2 e=c-vec2(sin(t*2.3)*.006,.46); float fm=length(e*vec2(1.35/s+max(0.,-e.y)*2.6,1.))-.165*min(wax,1.15); fl*=wax;
      col+=mat*vec3(1.,.50,.18)*.62*fl/(1.+7.*dot(e,e)*2.2); col=mix(col,vec3(.96,.86,.66)*(.55+.45*smoothstep(1.,.6,c.y)),1.-smoothstep(0.,.014,body));
      col=mix(col,mix(vec3(1.,.55,.12),vec3(1.,.95,.72),smoothstep(0.,-.07,fm)),1.-smoothstep(0.,.016,fm)); col+=vec3(1.,.55,.18)*.62*fl*exp(-max(fm,0.)*6.); }
    col=mix(col,room,clamp(lev,0.,1.)); }
  col*=max(1.,lev);
  float bar=W.x>40.*pad/9.&&W.y>44.*pad/9.?1.:0.; float mul=min(abs(u.x-.5)*W.x,abs(u.y-.36)*W.y); if(bar>.5&&now<.2) col*=mix(.22,1.,smoothstep(px*.45,px*.75,mul));
  col*=mix(.50,1.,under); col*=mix(.80,1.,smoothstep(0.,.10,u.x)); if(hot>=0.&&abs(hot-inf.y)<.1) col=col*1.15+.07;
  col=col/(1.+max(0.,max(col.r,max(col.g,col.b))-1.)*.6); o=vec4(col,1.); }`;

function facade(canvas, cells) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  try { gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); }
  catch (e) { console.error('facade:', e.message); return null; }
  gl.useProgram(pr); const U = n => gl.getUniformLocation(pr, n), u = Object.fromEntries(['res', 'cam', 't', 'on', 'cand', 'mains', 'open', 'roll', 'pass', 'pad', 'far', 'hot'].map(n => [n, U(n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  for (const [i, off] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, off); gl.vertexAttribDivisor(i, 1); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let dpr = 1, count = 0, hot = -1, cam = [.5, .3], aim = [.5, .3], raf = 0, last = 0, seen = true; const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const CODE = { on: 0, off: 1, gap: 2, later: 3 };
  // The power, as levels over time. Re-triggering starts from wherever the light is now, so a quick unplug and replug never jumps.
  const at = (keys, t) => { let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1]; if (!b) return a[1]; const k = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * k * k * (3 - 2 * k); };
  let ev = { on: true, t: -1e9, a: 1, c: 0, m: 1 }, openAt = -1e9, rollAt = -1e9;
  function levels(ms) { const t = Math.max(0, (ms - ev.t) / 1000);
    if (ev.quick) return { on: at([[0, ev.a], [.4, +ev.on]], t), cand: at(ev.on ? [[0, ev.c], [.1, 0]] : [[0, ev.c], [.4, 0], [1.1, 1]], t), mains: at([[0, ev.m], [.4, ev.on ? 1 : .8]], t) }; // changed twice in a second: fade, don't flicker
    if (ev.on) return { on: at([[0, ev.a], [.05, .95], [.11, .5], [.22, 1.22], [.8, 1]], t), cand: at([[0, ev.c], [.06, 0]], t), mains: at([[0, ev.m], [.05, .95], [.11, .75], [.22, 1.1], [.8, 1]], t) };
    const dip = ev.a > .6 ? [[.05, .25], [.14, .25], [.2, .8], [.42, .7]] : []; // already fading: skip the flicker
    return { on: at([[0, ev.a], ...dip, [.5, 0]], t), cand: at([[0, ev.c], [.1, 0], [1.15, 0], [1.3, 1.45], [1.75, 1]], t), mains: at([[0, ev.m], ...dip.map(([x, y]) => [x, .5 + y * .5]), [.5, .55], [.95, .8]], t) }; }
  function measure() {
    dpr = Math.min(2, Math.max(1.5, devicePixelRatio || 1)); const b = canvas.getBoundingClientRect();
    canvas.width = Math.round(b.width * dpr); canvas.height = Math.round(b.height * dpr);
    const data = []; for (const c of cells) { const r = c.el.getBoundingClientRect(); if (!r.width) continue; data.push((r.left - b.left) * dpr, (r.top - b.top) * dpr, r.width * dpr, r.height * dpr, CODE[c.state()] + (c.was || 0) / 10 + 10 * Math.round(100 * (c.cover?.() || 0)), c.id, 6 - c.d, c.now ? 1 : c.mark ? .3 : 0); }
    last = performance.now(); count = data.length / 8; gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); draw(last);
  }
  function draw(ms) {
    last = ms; const w = canvas.width, h = canvas.height; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.res, w, h); gl.uniform2f(u.cam, cam[0] * w, cam[1] * h); gl.uniform1f(u.t, calm.matches ? 0 : ms / 1000); gl.uniform1f(u.far, Math.max(w, h, 620 * dpr) * .62); gl.uniform1f(u.hot, hot);
    const L = levels(ms); gl.uniform1f(u.on, L.on); gl.uniform1f(u.cand, L.cand); gl.uniform1f(u.mains, L.mains); gl.uniform1f(u.open, (ms - openAt) / 1000); gl.uniform1f(u.roll, Math.min(1, (ms - rollAt) / 1000));
    for (const pass of [0, 1]) { gl.uniform1f(u.pass, pass); gl.uniform1f(u.pad, (pass ? 9 : innerWidth < 1160 ? 26 : 46) * dpr); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }
  }
  // About 30 frames a second, 60 while something is happening, only while on screen; a still picture under reduced motion.
  function loop(ms) { raf = 0; if (!seen || document.hidden || calm.matches) return; if (ms - last > (ms - Math.max(ev.t, openAt, rollAt) < 2200 ? 10 : 30)) { cam = cam.map((c, i) => c + (aim[i] - c) * .12); draw(ms); } raf = requestAnimationFrame(loop); }
  const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
  new ResizeObserver(measure).observe(canvas); new IntersectionObserver(e => { seen = e[0].isIntersecting; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', wake); last = performance.now(); measure(); wake();
  const power = (on, instant) => { const now = performance.now(), L = levels(now); ev = { on, t: instant || calm.matches ? -1e9 : now, a: L.on, c: L.cand, m: L.mains, quick: now - ev.t < 1000 }; draw(now); wake(); };
  const open = () => { if (!calm.matches) openAt = performance.now(); }, shut = () => { openAt = -1e9; if (!calm.matches) rollAt = performance.now(); };
  return { refresh: measure, power, open, shut, levels: () => levels(performance.now()), look: (x, y) => { aim = [x, y]; wake(); }, hover: id => { hot = id; if (calm.matches) draw(last); } };
}
