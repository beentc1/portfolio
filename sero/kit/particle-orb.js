/* ================================================================
   SERO AI Orb — 뉴럴 코어 파티클 구
   ----------------------------------------------------------------
   투명한 구의 껍질을 수천 개의 미세 입자가 이루고(가장자리일수록 촘촘해 유리처럼 보인다),
   어두운 안쪽 중심에서 뉴런 같은 빛 노드들이 떠다니며 가는 빛줄기로 서로 이어진다.
   색은 SERO Signature(Blue 900~50·Alert)와 Pure White, 긴급 몸체에 SERO Black만 쓴다.
   상태 6가지: 대기 · 듣는 중 · 생각 중 · 답변 중 · 확인 필요 · 긴급 대기(Alert 색).

   그리기는 WebGL 두 단계:
     1) 화면 사각형: 구 안쪽의 어두운 몸체, 바깥 후광, 뉴런 노드와 연결선
     2) 점(GL_POINTS): 껍질 입자 — 더하기 혼합으로 반짝임이 겹친다
   voice.js가 렌더할 때마다 캔버스를 새로 만들기 때문에, 자리(agent/voice)마다 WebGL 캔버스를
   하나씩만 만들어 두고 새 자리표시 캔버스와 바꿔 끼운다. (렌더마다 컨텍스트를 만들면 브라우저 한도에 걸린다)

   CODE INDEX
   01. CONFIG / CONSTANTS     (토큰 색, 자리별 크기·입자 수, 상태별 모션 값, 입자 밝기)
   02. SHADER SOURCE          (몸체·노드 셰이더, 입자 셰이더)
   03. PARTICLE DATA          (구 표면 입자 분포 — 고정 난수)
   04. ORB INSTANCE           (WebGL 초기화, 상태 보간, 그리기)
   05. STATE SOURCE           (SERO AI 상태 → Orb 모드 6가지, 긴급 색 유지)
   06. RENDER LOOP            (공용 rAF, 모션 줄이기·캡처·숨김 처리)
   07. PUBLIC API / ENTRY     (window.SeroOrb.mount)
   ================================================================ */
(() => {
  /* ── 01. CONFIG / CONSTANTS ───────────────────────────────────── */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const TOKENS = {
    b900: hex("#003775"), b800: hex("#004493"), b700: hex("#0055BA"), b600: hex("#006AE6"), blue: hex("#087CFF"),
    b400: hex("#4DA2FF"), b300: hex("#86C2FF"), b200: hex("#B8DCFF"), b100: hex("#DCEEFF"), b50: hex("#F0F7FF"), white: hex("#FFFFFF"),
    alert: hex("#FF085E"), black: hex("#15181B"),
  };
  // [조절값] 자리별 캔버스 CSS 크기(px)·입자 수·입자 크기 배율. Orb 지름은 캔버스의 약 84%
  const SLOTS = {
    agent: { size: 92, particles: 1500, dot: 1.0 },
    voice: { size: 168, particles: 3600, dot: 1.25 },
  };
  // [조절값] 상태별 모션
  //   spin=껍질 회전 속도, drift=노드 이동 속도, glow=노드 밝기, links=연결선 밝기, shimmer=입자 반짝임,
  //   swell=껍질 호흡 크기, breath=호흡 빠르기, gather=노드가 앞쪽 가운데로 모이는 정도(0~1),
  //   flicker=연결선이 이어졌다 끊기는 정도(0~1), pulse=목소리 리듬에 맞춘 중심 밝기 변화(0~1),
  //   beacon=앞쪽 노드 하나만 남기고 깜빡이는 정도(0~1), ripple=목소리 크기에 맞춘 껍질 물결(0~1), tint=Alert 색 비율(0~1)
  // v172: 움직임이 너무 약해 살아 있는지 알기 어려웠다 → 회전·노드 이동·호흡·반짝임을 대략 2배로
  const BASE = { spin: 0.15, drift: 0.42, glow: 0.80, links: 0.40, shimmer: 0.55, swell: 0.04, breath: 1.15, gather: 0, flicker: 0, pulse: 0, beacon: 0, ripple: 0, tint: 0 };
  const MODES = {
    // 1. 대기: 거의 눈에 띄지 않는 느린 회전과 깊은 호흡
    idle:      { ...BASE },
    // 2. 듣는 중: 목소리 크기에 맞춰 껍질이 물결치고, 노드가 앞쪽으로 모인다
    listening: { ...BASE, spin: 0.22, drift: 0.6, glow: 0.75, links: 0.50, shimmer: 0.75, swell: 0.018, breath: 1.9, gather: 0.7, ripple: 1 },
    // 3. 생각 중: 회전보다 '연결' — 노드 사이 빛줄기가 빠르게 이어졌다 끊긴다
    thinking:  { ...BASE, spin: 0.30, drift: 1.4, glow: 0.85, links: 1.00, shimmer: 0.65, swell: 0.015, breath: 1.5, flicker: 1 },
    // 4. 답변 중: 껍질은 차분히 두고 중심 노드만 말소리 리듬에 맞춰 밝아진다
    speaking:  { ...BASE, spin: 0.14, drift: 0.5, glow: 0.85, links: 0.55, shimmer: 0.45, swell: 0.012, breath: 1.1, pulse: 1 },
    // 5. 확인 필요: 거의 멈추고 앞쪽 노드 하나만 천천히 깜빡인다 — "당신 차례예요"
    confirm:   { ...BASE, spin: 0.03, drift: 0.08, glow: 0.90, links: 0.20, shimmer: 0.25, swell: 0.012, breath: 0.8, gather: 0.4, beacon: 1 },
    // 6. 긴급 대기: 회전을 멈추고 느리고 고른 호흡만, SERO Alert 색
    alert:     { ...BASE, spin: 0.0, drift: 0.12, glow: 0.85, links: 0.30, shimmer: 0.25, swell: 0.045, breath: 0.7, tint: 1 },
  };
  // [조절값] 껍질 입자 밝기 — 중심 노드보다 주변 입자가 튀지 않게 낮춘다
  const DOT_ALPHA = 0.62;       // 입자 전체 밝기 배율
  const TWINKLE_DEPTH = 0.45;   // 입자 반짝임 깊이(0=반짝임 없음, 1=완전히 꺼졌다 켜짐)
  const NODES = 7;              // [조절값] 뉴런 노드 수
  const EASE = 2.4;             // [조절값] 상태 전환 보간 속도(초당)
  const MAX_DPR = 2;            // [조절값] 픽셀 밀도 상한
  const SCALE = 0.84;           // 캔버스 대비 Orb 반지름

  /* ── 02. SHADER SOURCE ────────────────────────────────────────── */
  // 1) 몸체·노드: 화면 사각형. 노드 좌표는 JS에서 매 프레임 계산해 넘긴다.
  const BODY_VERT = `attribute vec2 p;varying vec2 uv;void main(){uv=p;gl_Position=vec4(p,0.,1.);}`;
  const BODY_FRAG = `
precision highp float;
varying vec2 uv;
uniform float t, bp, glow, links, swell, level, flicker, pulse, beacon, tint;   // bp=누적 호흡 위상
uniform vec3 nodes[${NODES}];
uniform vec3 c900,c700,c600,c500,c400,c300,c100,cw,ca,ck;
float seg(vec2 p, vec2 a, vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
void main(){
  vec2 p=uv/${SCALE.toFixed(2)};
  float R=1.+swell*sin(bp*2.2)+level*.04;
  /* Alert 색 섞기: 빛은 Alert, 몸체는 SERO Black 쪽으로 */
  vec3 lHi=mix(c300,ca,tint), lMid=mix(c400,ca,tint), lHalo=mix(c500,ca,tint), lIn=mix(c600,ca,tint*.6);
  float r=length(p)/R;
  /* 몸체: 거의 투명한 짙은 남색. 가운데는 조금 짙고 가장자리는 옅다 */
  float inside=1.-smoothstep(.985,1.0,r);
  float bodyA=inside*(.42-.22*r*r);
  vec3 col=mix(mix(c900,c700,.25),ck,tint*.7)*bodyA;
  float a=bodyA;
  /* 안쪽 아래의 은은한 투과광 */
  float inner=inside*smoothstep(.9,.0,length(p-vec2(-.18,-.28)))*.18;
  col+=lIn*inner; a+=inner*.6;
  /* 바깥 후광 */
  float halo=(1.-inside)*exp(-max(r-1.,0.)*7.)*(.30+.12*tint*(.5+.5*sin(bp*2.2)));
  halo*=1.-smoothstep(.86,1.,length(uv));   // 캔버스 가장자리 전에 0이 되게 — 네모난 경계가 보이지 않도록
  col+=lHalo*halo; a+=halo;
  /* 뉴런 연결선: 가까운 노드끼리만 잇는다 */
  float line=0.;
  for(int i=0;i<${NODES};i++){
    for(int j=0;j<${NODES};j++){
      if(j<=i) continue;
      vec2 A=nodes[i].xy, B=nodes[j].xy;
      float L=length(A-B);
      if(L<.55){
        float d=seg(p,A,B);
        /* 생각 중: 쌍마다 다른 박자로 이어졌다 끊긴다 */
        float on=mix(1.,smoothstep(.2,.8,.5+.5*sin(t*5.+float(i*7+j*13))),flicker);
        line+=smoothstep(.012,.0,d)*(1.-L/.55)*min(nodes[i].z,nodes[j].z)*on;
      }
    }
  }
  line*=links*inside;
  col+=lHi*line*.9; a+=line*.6;
  /* 뉴런 노드: 흰 코어 + Blue 300 블룸 + Blue 400 넓은 빛 */
  for(int i=0;i<${NODES};i++){
    float d=length(p-nodes[i].xy), w=nodes[i].z;
    /* 답변 중: 가운데에 가까운 노드일수록 말소리 리듬(level)에 맞춰 밝아진다 */
    float center=1.-smoothstep(.0,.35,length(nodes[i].xy));
    w*=1.+pulse*center*(level*.9-.2);
    /* 확인 필요: 0번 노드만 천천히 깜빡이고 나머지는 어두워진다 */
    float blink=.35+.65*(.5+.5*sin(t*2.6));
    w*= i==0 ? mix(1.,blink*1.35,beacon) : mix(1.,.28,beacon);
    float core=smoothstep(.055,.0,d)*w;
    float bloom=exp(-d*d/.010)*w;
    float wide=exp(-d*d/.045)*w*.5;
    col+=(cw*core*.9+lHi*bloom*.8+lMid*wide*.5)*glow;
    a+=(core*.9+bloom*.6+wide*.3)*glow;
  }
  gl_FragColor=vec4(col,clamp(a,0.,1.));
}`;
  // 2) 껍질 입자: 구 표면 방향(dir)·반지름(r)·고정 난수(seed)를 받아 회전·투영한다.
  const DOT_VERT = `
attribute vec3 dir; attribute vec2 rs;
uniform float t, sp, bp, shimmer, swell, level, px, dot, ripple, tint;   // sp=누적 회전 위상, bp=누적 호흡 위상
varying float vA; varying float vTone;
void main(){
  float s=rs.y;
  float ay=sp, ax=.38+.06*sin(t*.3);
  vec3 d=dir;
  vec3 q=vec3(d.x*cos(ay)+d.z*sin(ay), d.y, -d.x*sin(ay)+d.z*cos(ay));
  q=vec3(q.x, q.y*cos(ax)-q.z*sin(ax), q.y*sin(ax)+q.z*cos(ax));
  /* 듣는 중: 앞쪽에서 바깥으로 퍼지는 물결 — 목소리 크기(level)만큼 커진다 */
  float wave=ripple*level*.07*sin(acos(clamp(q.z,-1.,1.))*5.-t*7.);
  float R=rs.x*(1.+swell*sin(bp*2.2)+wave);
  vec3 pos=q*R;
  float front=.5+.5*pos.z;                       // 앞면 1, 뒷면 0
  float tw=1.-${TWINKLE_DEPTH.toFixed(2)}*(.5+.5*sin(t*(1.2+s*3.)+s*40.));
  vA=(.18+.82*front)*mix(1.,tw,shimmer)*(rs.x>.9?1.:.45)*${DOT_ALPHA.toFixed(2)};
  vTone=s;
  gl_Position=vec4(pos.xy*${SCALE.toFixed(2)},0.,1.);
  gl_PointSize=(1.+fract(s*7.3)*1.5)*(.7+.5*front)*dot*px;
}`;
  const DOT_FRAG = `
precision mediump float;
varying float vA; varying float vTone;
uniform vec3 c300,c200,c100,cw,ca;
uniform float tint;
void main(){
  float d=length(gl_PointCoord-.5);
  float a=smoothstep(.5,.05,d)*vA;
  vec3 c=vTone>.99?cw:vTone>.6?c100:vTone>.3?c200:c300;   // 흰 입자는 1%만
  c=mix(c,ca,tint*(vTone<.5?.85:.45));                      // 긴급: 껍질 절반 이상을 Alert로
  gl_FragColor=vec4(c*a,a*.85);
}`;

  /* ── 03. PARTICLE DATA ────────────────────────────────────────── */
  // 고정 난수로 매번 같은 분포를 만든다. 92%는 껍질(반지름 0.93~1.0), 8%는 안쪽에 드문드문.
  function particles(count) {
    let s = 20261019;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const dir = new Float32Array(count * 3), rs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, k = Math.sqrt(1 - z * z);
      dir.set([k * Math.cos(a), z, k * Math.sin(a)], i * 3);
      const shell = rnd() < 0.92;
      rs.set([shell ? 0.93 + rnd() * 0.07 : 0.25 + rnd() * 0.6, rnd()], i * 2);
    }
    return { dir, rs };
  }

  /* ── 04. ORB INSTANCE ─────────────────────────────────────────── */
  function program(gl, vs, fs) {
    const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
  }
  function setColors(gl, prog, names) {
    for (const [u, token] of Object.entries(names)) { const loc = gl.getUniformLocation(prog, u); if (loc) gl.uniform3fv(loc, TOKENS[token]); }
  }
  function createOrb(slot) {
    const conf = SLOTS[slot];
    const canvas = document.createElement("canvas");
    canvas.className = "sero-orb sero-orb-" + slot;
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
    const orb = { slot, conf, canvas, gl, mode: { ...MODES.idle }, level: 0, ready: false, nodes: new Float32Array(NODES * 3) };
    const fail = () => { canvas.classList.add("sero-orb-fallback"); orb.gl = null; return orb; };   // WebGL이 없으면 CSS 정적 구
    if (!gl) return fail();
    const body = program(gl, BODY_VERT, BODY_FRAG), dots = program(gl, DOT_VERT, DOT_FRAG);
    if (!body || !dots) return fail();
    // 사각형 버퍼
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    // 입자 버퍼
    const { dir, rs } = particles(conf.particles);
    const dirBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dirBuf); gl.bufferData(gl.ARRAY_BUFFER, dir, gl.STATIC_DRAW);
    const rsBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rsBuf); gl.bufferData(gl.ARRAY_BUFFER, rs, gl.STATIC_DRAW);
    gl.useProgram(body);
    setColors(gl, body, { c900: "b900", c700: "b700", c600: "b600", c500: "blue", c400: "b400", c300: "b300", c100: "b100", cw: "white", ca: "alert", ck: "black" });
    gl.useProgram(dots);
    setColors(gl, dots, { c300: "b300", c200: "b200", c100: "b100", cw: "white", ca: "alert" });
    const loc = (prog, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
    Object.assign(orb, {
      body, dots, quad, dirBuf, rsBuf,
      ub: loc(body, ["t", "bp", "glow", "links", "swell", "level", "nodes", "flicker", "pulse", "beacon", "tint"]),
      ud: loc(dots, ["t", "sp", "bp", "shimmer", "swell", "level", "px", "dot", "ripple", "tint"]),
      ab: { p: gl.getAttribLocation(body, "p") },
      ad: { dir: gl.getAttribLocation(dots, "dir"), rs: gl.getAttribLocation(dots, "rs") },
      ready: true,
    });
    return orb;
  }

  function sizeOrb(orb) {
    const css = orb.conf.size, dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1), px = Math.round(css * dpr);
    if (orb.canvas.width !== px) { orb.canvas.width = px; orb.canvas.height = px; }
    orb.canvas.style.width = orb.canvas.style.height = css + "px";
    orb.dpr = dpr;
  }

  // 뉴런 노드 위치: 안쪽 반지름 0.38 안에서 각자 다른 궤도로 돈다. z는 밝기(앞쪽일수록 밝음).
  // 시간 대신 누적 위상(orb.phase)을 써서, 상태가 바뀌어 drift가 달라져도 노드가 튀지 않는다.
  // gather: 노드가 앞쪽 가운데로 모인다 / beacon: 0번 노드를 정면 가운데로 데려온다.
  function placeNodes(orb) {
    const k = orb.phase, { gather, beacon } = orb.mode;
    for (let i = 0; i < NODES; i++) {
      const a = k * (0.6 + i * 0.13) + i * 2.4, b = k * (0.45 + i * 0.07) + i * 1.3;
      const r = (0.16 + 0.2 * ((i * 37) % 10) / 10) * (1 - 0.45 * gather);
      let x = Math.cos(a) * Math.cos(b) * r, y = Math.sin(b) * r * 0.85 + 0.04, z = Math.sin(a) * Math.cos(b);
      z += (1 - z) * 0.5 * gather;
      if (i === 0) { x *= 1 - beacon; y *= 1 - beacon; z += (1 - z) * beacon; }
      orb.nodes.set([x, y, 0.55 + 0.45 * (0.5 + 0.5 * Math.min(1, z))], i * 3);
    }
  }

  function drawOrb(orb, time, dt) {
    if (!orb.ready) return;
    // 긴급 화면에서는 대화 중이어도 Alert 색을 유지한다 (움직임은 대화 상태를 따른다)
    const target = { ...(MODES[modeFor()] || MODES.idle), ...(emergency() ? { tint: 1 } : {}) }, k = 1 - Math.exp(-dt * EASE);
    for (const key in target) orb.mode[key] += (target[key] - orb.mode[key]) * k;
    orb.level += (levelFor(time) - orb.level) * (1 - Math.exp(-dt * 8));
    orb.phase = (orb.phase || 0) + dt * orb.mode.drift;
    orb.spinPhase = (orb.spinPhase || 0) + dt * orb.mode.spin;
    orb.breathPhase = (orb.breathPhase || 0) + dt * orb.mode.breath;
    placeNodes(orb);
    const { gl, mode } = orb;
    gl.viewport(0, 0, orb.canvas.width, orb.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    // 1) 몸체·노드 (미리 곱한 알파로 겹치기)
    gl.useProgram(orb.body);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, orb.quad);
    gl.enableVertexAttribArray(orb.ab.p);
    gl.vertexAttribPointer(orb.ab.p, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(orb.ub.t, time); gl.uniform1f(orb.ub.glow, mode.glow); gl.uniform1f(orb.ub.links, mode.links);
    gl.uniform1f(orb.ub.swell, mode.swell); gl.uniform1f(orb.ub.level, orb.level); gl.uniform3fv(orb.ub.nodes, orb.nodes);
    gl.uniform1f(orb.ub.bp, orb.breathPhase); gl.uniform1f(orb.ub.flicker, mode.flicker); gl.uniform1f(orb.ub.pulse, mode.pulse);
    gl.uniform1f(orb.ub.beacon, mode.beacon); gl.uniform1f(orb.ub.tint, mode.tint);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(orb.ab.p);
    // 2) 껍질 입자 (더하기 혼합)
    gl.useProgram(orb.dots);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, orb.dirBuf);
    gl.enableVertexAttribArray(orb.ad.dir);
    gl.vertexAttribPointer(orb.ad.dir, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, orb.rsBuf);
    gl.enableVertexAttribArray(orb.ad.rs);
    gl.vertexAttribPointer(orb.ad.rs, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(orb.ud.t, time); gl.uniform1f(orb.ud.sp, orb.spinPhase); gl.uniform1f(orb.ud.shimmer, mode.shimmer);
    gl.uniform1f(orb.ud.swell, mode.swell); gl.uniform1f(orb.ud.level, orb.level); gl.uniform1f(orb.ud.px, orb.dpr); gl.uniform1f(orb.ud.dot, orb.conf.dot);
    gl.uniform1f(orb.ud.bp, orb.breathPhase); gl.uniform1f(orb.ud.ripple, mode.ripple); gl.uniform1f(orb.ud.tint, mode.tint);
    gl.drawArrays(gl.POINTS, 0, orb.conf.particles);
    gl.disableVertexAttribArray(orb.ad.dir);
    gl.disableVertexAttribArray(orb.ad.rs);
  }

  /* ── 05. STATE SOURCE ─────────────────────────────────────────── */
  // voice.js / app.js의 전역 상태를 읽어 Orb 모드를 정한다.
  // 우선순위: 대화 진행(듣기·생각·답변) > 실행 전 확인 > 긴급 대기 > 대기
  // v251: 긴급 화면이어도 사고 차량을 인식하기 전(안개 속)에는 평소 색 — 인식하는 순간 붉게 바뀐다
  const emergency = () => typeof current !== "undefined" && current === "situation" ? document.querySelector(".stage-situation")?.dataset.detected === "true" : typeof journeyPhase !== "undefined" && journeyPhase === "waiting";
  function modeFor() {
    if (typeof voiceOpen !== "undefined" && voiceOpen) {
      if (voiceState === "listening") return "listening";
      if (voiceState === "thinking") return "thinking";
      if (voiceState === "speaking") return "speaking";
      if (typeof voiceAction !== "undefined" && voiceAction) return "confirm";
    }
    if (typeof paymentState !== "undefined" && paymentState === "processing" && typeof current !== "undefined" && current === "arrival") return "thinking";   // LAB: 결제 승인을 기다리는 동안 SERO AI 오브가 '생각 중'으로
    if (emergency()) return "alert";
    return "idle";
  }
  // 듣는 중·말하는 중의 목소리 크기 대용 값 (마이크 권한 없이 상태로만 움직인다)
  function levelFor(time) {
    if (typeof voiceOpen === "undefined" || !voiceOpen) return 0;
    if (voiceState === "listening") return 0.45 + 0.3 * Math.sin(time * 5.3) * Math.sin(time * 1.7);
    if (voiceState === "speaking") return 0.3 + 0.45 * Math.abs(Math.sin(time * 6.3)) * (0.6 + 0.4 * Math.sin(time * 1.9));   // 음절처럼 끊기는 리듬
    return 0;
  }

  /* ── 06. RENDER LOOP ──────────────────────────────────────────── */
  const orbs = {};
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => reduced.matches || document.documentElement.dataset.capture === "true";
  let frame = 0, last = 0, clock = 0;
  function tick(now) {
    frame = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    clock += dt;
    let alive = false;
    for (const orb of Object.values(orbs)) {
      if (!orb.canvas.isConnected) continue;
      alive = true;
      drawOrb(orb, still() ? 2.4 : clock, still() ? 1 : dt);
    }
    if (alive && !still() && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
  }
  reduced.addEventListener?.("change", wake);
  document.addEventListener("visibilitychange", wake);

  /* ── 07. PUBLIC API / ENTRY ───────────────────────────────────── */
  // 새로 렌더된 자리표시 캔버스를 이 자리의 WebGL 캔버스로 바꿔 끼운다.
  function mount(placeholder, slot) {
    if (!placeholder || placeholder.dataset.orb) { wake(); return; }
    const orb = orbs[slot] || (orbs[slot] = createOrb(slot));
    sizeOrb(orb);
    orb.canvas.id = placeholder.id;
    orb.canvas.dataset.orb = slot;
    placeholder.replaceWith(orb.canvas);
    wake();
  }
  window.SeroOrb = { mount, modes: MODES };
  mount(document.querySelector("#agent-orb"), "agent");
  mount(document.querySelector("#voice-orb"), "voice");
})();
