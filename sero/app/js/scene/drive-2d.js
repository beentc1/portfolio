/* ================================================================
   SERO 주행 상황 2D — 영상 자리(주행)와 전방 센서 뷰(긴급)의 위에서 내려다본 실시간 장면
   ----------------------------------------------------------------
   3D 대신 캔버스 2D로 그린다. 디지털 트윈 지도처럼 위에서 똑바로 내려다본 도시:
   연회색 도로·흰 블록 건물(해 그림자)·횡단보도·교차로, 흰 주변 차량, 내 차(SERO)만 실제 색과 푸른 빛.
     · 주행(drive): 3차로를 13m/s로 달린다 — 파란 AR 경로와 위로 흐르는 쉐브론, 센서 감지 링
     · 긴급(halt) : 같은 장면에서 2.2초 감속·정차 — 앞 사고 차량이 다가오며 틀어지고, 경로가 빨간 경고 구역으로,
                    사고 차량에 빨간 윤곽이 켜지고, 내 차 램프가 비상등처럼 깜빡이며, 콜아웃이 붙는다
   주행 화면에서 긴급으로 넘어가면 같은 캔버스를 그대로 옮겨 감속을 이어서 보여준다.

   좌표: 미터. x = 오른쪽, z = 앞(화면 위쪽). 내 차 중심이 (0, 0).

   CODE INDEX
   01. CONFIG                (색, 축척, 속도, 장면 배치)
   02. HELPERS               (둥근 사각형, 그라데이션, 결 무늬)
   03. CITY                  (보도, 건물과 그림자, 교차로, 횡단보도, 차선)
   04. VEHICLES              (세운 차 이미지 · 소개 자료용 위에서 본 차 그림)
   05. EFFECTS               (AR 경로, 센서 링, 경고 구역, 사고 차량 윤곽)
   06. FRAME                 (한 장면 그리기)
   07. CALLOUT               (사고 차량을 따라다니는 HTML 콜아웃)
   08. MOUNT / LOOP          (영상 자리·센서 뷰에 캔버스 붙이기, 재생 상태, 캡처)
   ================================================================ */
(() => {
  /* ── 01. CONFIG ─────────────────────────────────────────────── */
  const C = {
    ground: "#E9EDF2", walk: "#DFE4EA", curb: "#F7F9FB", asphalt: "#C3C9D2", asphalt2: "#BBC2CC", mark: "#FBFCFD",
    building: "#FBFCFD", buildingEdge: "#E3E8EE", roofLine: "#EEF1F5", shadow: "rgba(70, 86, 110, .16)",
    ghost: "#F5F7FA", ghostEdge: "#D7DDE5", ghostGlass: "#C9D0DA", ghostGlass2: "#B5BECA",
    paint: "#FFFFFF", paint2: "#E7EAEE", glass: "#15181B", glass2: "#2C3238", clad: "#C3C8CE",
    blue: "8, 124, 255", alert: "255, 8, 94",
  };
  const VIEW_M = 36;        // [조절값] 캔버스 세로에 들어가는 거리(m) — 캔버스는 기울여 보여 주므로 화면보다 크다
  const EGO_Y = 0.856;       // [조절값] 내 차 중심의 캔버스 높이(위에서부터 비율)
  const TILE = 120;         // [조절값] 도시 한 구간(m): 교차로(0~16m) + 블록
  const SPEED = 13;         // [조절값] 주행 속도(m/s)
  const LEAD_FAR = 34;      // [조절값] 긴급 화면 시작 때 사고 차량 거리(m) — 안개 너머
  const BRAKE_S = 1.8;      // [조절값] 긴급 감속 시간(초) — v192: 2.2 → 1.8, 등감속(속도가 일정하게 줄어듦)
  const LANE = 3.6, HW = LANE * 1.5, WALK = 4.2;
  const SUN = [-0.55, 0.85];   // [조절값] 그림자가 늘어지는 방향(화면 x, y) — 왼쪽 아래
  const MAX_DPR = 2;
  const HALO_FLAT = 0.5;      // [조절값] 인식 범위 타원의 세로/가로 비율 — 작을수록 낮은 각도(차 이미지 시점)에 가깝다
  const HALO_R = 3.4;        // [조절값] 인식 범위 가로 반지름(m) — v180: 2.2 → 3.4, 범위가 좁다는 피드백
  const HALO_Z = -0.4;        // [조절값] 인식 범위 중심의 앞뒤 위치(m) — 차 바닥 중심
  const GROUND_DPR = 1;      // v161: 바닥 캔버스(화면의 2~3배 크기)는 1배로만 그린다 — 점토 바닥은 부드러워서 차이가 안 보이고, 칠할 픽셀은 1/4로 준다
  
  const LAYOUT = {   // [조절값] x=차로 위치, z=내 차 앞 거리, yaw=틀어진 각도(°)
    drive: { lead: { x: 0, z: 24, yaw: 0 }, left: { x: -LANE, z: 7.5, yaw: 0 }, right: { x: LANE, z: 15, yaw: 0 }, far1: { x: -LANE, z: 36, yaw: 0 }, far2: { x: LANE, z: 44, yaw: 0 } },
    halt:  { lead: { x: 0.25, z: 7.6, yaw: 9 }, left: { x: -LANE, z: 34, yaw: 0 }, right: { x: LANE, z: 13.5, yaw: 0 }, far1: { x: -LANE, z: 52, yaw: 0 }, far2: { x: LANE, z: 40, yaw: 0 } },
  };
  // v136: 차는 바닥에 눕혀 그리지 않고 실사 렌더(장면 이미지에서 잘라낸 것)를 세워서 얹는다.
  //   도로·경로·그림자는 지금처럼 기울인 캔버스, 차는 그 위의 똑바른 캔버스 — 차가 납작해 보이지 않는다.
  //   rear = 이미지 속 차 뒷면의 왼·오른 끝(px), foot = 뒷바퀴가 땅에 닿는 높이(px), w = 실제 차폭(m)
  // v137: 차 이미지 교체(Codex 생성 세트) — 위 42° 뒤에서 본 렌더, 투명 배경, webp
  const SPRITES = {
    ego:    { src: "ego",         rear: [2, 637],   foot: 566, w: 1.9 },
    hazard: { src: "ego-hazard",  rear: [2, 637],   foot: 566, w: 1.9 },   // 같은 구도 — 비상등 켜진 프레임
    lead:   { src: "sedan-rear",  rear: [2, 456],   foot: 400, w: 1.86, lean: true },
    left:   { src: "sedan-left",  rear: [0, 470],   foot: 474, w: 1.86 },   // v147: 옆면이 10°만 보이는 새 이미지
    right:  { src: "sedan-right", rear: [76, 546],  foot: 484, w: 1.86 },
    crash:  { src: "crash",       rear: [193, 633], foot: 467, w: 1.86 },
  };
  // v138: 옆 차선도 똑바른 뒷모습을 쓴다(3/4 이미지는 차가 차선을 바꾸는 것처럼 너무 틀어져 보였다).
  //   대신 도로 원근 방향으로 살짝 기울여(shear) 소실점 쪽을 향하게 한다.
  const SPRITE_OF = { left: "left", far1: "left", right: "right", far2: "right", lead: "lead" };
  const CAR_SCALE = 1.15;   // [조절값] 실제 차폭 대비 화면 크기
  const LEAN = 0.6;         // [조절값] 도로 원근 따라 기울이는 정도(0 = 똑바로, 1 = 차선과 같은 기울기)
  const CRASH_PT = [560, 330];   // 사고 차량 이미지 속 찌그러진 오른쪽 뒤 모서리(px) — 콜아웃이 가리키는 곳
  const IMG = {};
  // v147: 도로는 실사 이미지 — 위에서 수직으로 본 타일. ppm = 이미지 px/m(차선 간격 3.6m로 잰 값), cx = 도로 중심 x(px)
  const ROAD = {
    straight: { srcs: ["straight-a", "straight-b", "straight-c"], ppm: 248 / 3.6, cx: 572.5, w: 1145, h: 1374 },
    cross:    { src: "intersection", ppm: 248 / 3.6, cx: 1999.5, w: 4000, h: 2480, centerFromBottom: 20 * 248 / 3.6 },   // 2회차(직선 타일과 같은 축척). 가로 도로 12–28m → 중심은 아래에서 20m. 위·아래 끝은 직선 타일과 픽셀이 같아 통째로 깐다
  };
  // v149: 클레이모피즘 — 우리 차(SERO)만 실사, 도로·주변 차·건물은 말랑한 점토 질감. ?style=photo 로 실사 버전(v148)을 볼 수 있다
  const STYLE = "clay";   // v444: 실사 모드(?style=photo) 도로·차 사진은 _archive/lab-v444-unused-assets로 옮겨 클레이로 고정
  const CLAY = {
    road: "#C9D1DC", island: "#EDF1F5", walk: "#F6F8FA", mark: "#FDFEFF",
    shade: "rgba(64, 80, 106, .26)", markShade: "rgba(70, 86, 112, .28)", lit: "rgba(255, 255, 255, .75)",
    blocks: ["#F3EFE9", "#E8EEF5", "#EEF0F6", "#F1F3EE", "#E9EDF4"],
  };
  // 클레이 주변 차(Codex 생성, 실사보다 2배 해상도 png). 구도가 같아 기준점은 실사 값을 비율대로 옮긴 것
  if (STYLE === "clay") {
    Object.assign(SPRITES, {   // v160: 남의 차 — 검정 없이 전부 흰 점토(유리만 연한 하늘색), 램프·미러·타이어도 흰색. 흰 점토 중형 세단, 차체색 지붕, 양쪽 따로 떨어진 가는 램프(우리 차의 긴 램프 띠와 구분)
      lead:  { src: "sedan-min-lead",  ext: "png", rear: [4, 914],    foot: 776, w: 1.86, lean: true },
      left:  { src: "sedan-min-left",  ext: "png", rear: [0, 942],    foot: 882, w: 1.86 },
      right: { src: "sedan-min-right", ext: "png", rear: [152, 1090], foot: 942, w: 1.86 },
      crash: { src: "sedan-min-crash", ext: "png", rear: [385, 1264], foot: 910, w: 1.86 },   // 앞차와 같은 차. v152: 네 대 모두 흰 점토(색 구분 없음)
    });
    CRASH_PT[0] = 1105; CRASH_PT[1] = 676;
  }
  const ROAD_IMG = {};
  function loadRoad(onload) {
    for (const n of [...ROAD.straight.srcs, ROAD.cross.src]) {
      if (ROAD_IMG[n]) continue;
      const im = new Image(); im.decoding = "async"; im.onload = onload; im.src = `assets/images/road/${n}.jpg`; ROAD_IMG[n] = im;
    }
  }
  const ready = (im) => im && im.complete && im.naturalWidth > 0;
  function loadSprites(onload) {
    for (const k of Object.keys(SPRITES)) {
      if (IMG[k]) continue;
      const im = new Image(); im.decoding = "async"; im.onload = onload; im.src = `assets/images/cars/${SPRITES[k].src}.${SPRITES[k].ext || "webp"}`; IMG[k] = im;
    }
  }
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - x, 3); };
  const seeded = (n) => { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

  /* ── 02. HELPERS ────────────────────────────────────────────── */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // 아스팔트 결: 작은 점 무늬 타일(한 번 만들어 패턴으로 반복)
  function grainPattern(g) {
    const cv = document.createElement("canvas"); cv.width = cv.height = 160;
    const c = cv.getContext("2d"), rnd = seeded(11);
    c.fillStyle = C.asphalt; c.fillRect(0, 0, 160, 160);
    for (let i = 0; i < 1400; i++) { const v = rnd(); c.fillStyle = v > .5 ? "rgba(255,255,255,.07)" : "rgba(40,50,64,.06)"; c.fillRect(rnd() * 160, rnd() * 160, 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
    return g.createPattern(cv, "repeat");
  }

  /* ── 03. CITY ───────────────────────────────────────────────── */
  // 한 구간의 건물 배치(구간마다 같다 — 반복이 보이지 않게 블록 크기를 섞는다)
  function blockPlan() {
    const rnd = seeded(5), list = [];
    for (const side of [-1, 1]) {
      let z = 22;
      while (z < TILE - 6) {
        const len = 14 + rnd() * 20, depth = 12 + rnd() * 16, gap = 3 + rnd() * 3, set = 1.2 + rnd() * 1.8;
        const zz = Math.min(len, TILE - 4 - z);
        if (zz > 6) list.push({ side, z0: z, z1: z + zz, x0: HW + WALK + set, depth, h: 0.6 + rnd() * 1.6, inner: rnd() > .55 });
        z += zz + gap;
      }
    }
    // 교차로 건너편 모퉁이(구간 끝 쪽) 건물
    for (const side of [-1, 1]) list.push({ side, z0: -TILE + TILE + 0, z1: 0, x0: 0, skip: true });
    return list.filter((b) => !b.skip);
  }
  const PLAN = blockPlan();
  const PEOPLE = (() => { const rnd = seeded(23), a = []; for (let i = 0; i < 9; i++) a.push({ side: rnd() > .5 ? 1 : -1, z: 20 + rnd() * 96, off: 0.8 + rnd() * 2.4, r: 0.32 }); return a; })();

  /* ── 04. VEHICLES ───────────────────────────────────────────── */
  // 위에서 본 SERO(앞이 위): 각진 흰 차체, 검은 유리·지붕, 은회색 범퍼, 앞뒤 도트 램프 띠, 카메라 미러
  function drawSero(g, s, lamp) {
    const W = 1.95 * s, L = 4.56 * s;
    g.save();
    // 차체
    const body = g.createLinearGradient(-W / 2, 0, W / 2, 0);
    body.addColorStop(0, C.paint2); body.addColorStop(.18, C.paint); body.addColorStop(.82, C.paint); body.addColorStop(1, C.paint2);
    rr(g, -W / 2, -L / 2, W, L, 0.42 * s); g.fillStyle = body; g.fill();
    g.lineWidth = Math.max(1, 0.03 * s); g.strokeStyle = "rgba(120,132,148,.35)"; g.stroke();
    // 은회색 범퍼(앞뒤 끝)
    g.save(); rr(g, -W / 2, -L / 2, W, L, 0.42 * s); g.clip();
    g.fillStyle = C.clad; g.fillRect(-W / 2, -L / 2, W, 0.16 * s); g.fillRect(-W / 2, L / 2 - 0.16 * s, W, 0.16 * s);
    g.restore();
    // 보닛 결: 가운데로 모이는 두 줄
    g.strokeStyle = "rgba(150,160,175,.28)"; g.lineWidth = Math.max(1, 0.02 * s);
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 0.62 * s, -L / 2 + 0.3 * s); g.quadraticCurveTo(sx * 0.5 * s, -L / 2 + 0.9 * s, sx * 0.56 * s, -1.25 * s); g.stroke(); }
    // 유리·지붕(검은 띠): 앞 유리 → 지붕 → 뒤 유리
    const gw = 1.5 * s, gz0 = -1.05 * s, gz1 = 1.78 * s;
    const glass = g.createLinearGradient(0, gz0, 0, gz1);
    glass.addColorStop(0, C.glass2); glass.addColorStop(.18, C.glass); glass.addColorStop(.85, C.glass); glass.addColorStop(1, C.glass2);
    rr(g, -gw / 2, gz0, gw, gz1 - gz0, 0.28 * s); g.fillStyle = glass; g.fill();
    // 앞 유리 반사 · 지붕 결
    const ws = g.createLinearGradient(0, gz0, 0, gz0 + 0.75 * s);
    ws.addColorStop(0, "rgba(160,190,230,.38)"); ws.addColorStop(1, "rgba(160,190,230,0)");
    rr(g, -gw / 2 + 0.06 * s, gz0 + 0.05 * s, gw - 0.12 * s, 0.7 * s, 0.22 * s); g.fillStyle = ws; g.fill();
    g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = Math.max(1, 0.02 * s);
    g.beginPath(); g.moveTo(-gw / 2 + 0.12 * s, gz0 + 0.86 * s); g.lineTo(gw / 2 - 0.12 * s, gz0 + 0.86 * s); g.moveTo(-gw / 2 + 0.12 * s, gz1 - 0.5 * s); g.lineTo(gw / 2 - 0.12 * s, gz1 - 0.5 * s); g.stroke();
    // 흰 B·C 기둥(유리 띠 양옆에 살짝 보인다)
    g.fillStyle = C.paint;
    for (const z of [-0.2, 0.95]) for (const sx of [-1, 1]) g.fillRect(sx > 0 ? gw / 2 - 0.07 * s : -gw / 2, z * s, 0.07 * s, 0.14 * s);
    // 카메라 미러
    g.fillStyle = "#1A1D21";
    for (const sx of [-1, 1]) { rr(g, sx > 0 ? W / 2 - 0.02 * s : -W / 2 - 0.16 * s, -1.0 * s, 0.18 * s, 0.13 * s, 0.05 * s); g.fill(); }
    // 램프 띠: 앞(흰 도트) · 뒤(빨간 도트)
    const dots = (y, col, a) => {
      g.fillStyle = "#0E1012"; rr(g, -0.8 * s, y - 0.035 * s, 1.6 * s, 0.07 * s, 0.03 * s); g.fill();
      g.fillStyle = `rgba(${col}, ${a})`;
      for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) g.fillRect(sx * (0.2 + i * 0.065) * s - 0.022 * s, y - 0.02 * s, 0.044 * s, 0.04 * s);
    };
    g.save(); g.shadowColor = "rgba(225,240,255,.9)"; g.shadowBlur = 0.25 * s; dots(-L / 2 + 0.05 * s, "235,245,255", 1); g.restore();
    g.save(); g.shadowColor = `rgba(255,40,74,${0.9 * lamp})`; g.shadowBlur = 0.45 * s * lamp; dots(L / 2 - 0.05 * s, "255,42,74", 0.35 + 0.65 * lamp); g.restore();
    g.restore();
  }
  // 위에서 본 주변 세단(앞이 위): 앞뒤가 좁아지는 몸통, 옅은 유리, 흰 무광
  function drawGhost(g, s) {
    const W = 1.86 * s, L = 4.7 * s;
    g.save();
    const body = g.createLinearGradient(-W / 2, 0, W / 2, 0);
    body.addColorStop(0, "#E6EAF0"); body.addColorStop(.2, C.ghost); body.addColorStop(.8, C.ghost); body.addColorStop(1, "#E6EAF0");
    g.beginPath();
    g.moveTo(0, -L / 2);
    g.bezierCurveTo(W * 0.42, -L / 2, W / 2, -L / 2 + 0.35 * s, W / 2, -L / 2 + 1.0 * s);
    g.lineTo(W / 2, L / 2 - 0.7 * s);
    g.bezierCurveTo(W / 2, L / 2 - 0.12 * s, W * 0.4, L / 2, 0, L / 2);
    g.bezierCurveTo(-W * 0.4, L / 2, -W / 2, L / 2 - 0.12 * s, -W / 2, L / 2 - 0.7 * s);
    g.lineTo(-W / 2, -L / 2 + 1.0 * s);
    g.bezierCurveTo(-W / 2, -L / 2 + 0.35 * s, -W * 0.42, -L / 2, 0, -L / 2);
    g.closePath(); g.fillStyle = body; g.fill(); g.lineWidth = Math.max(1, 0.03 * s); g.strokeStyle = C.ghostEdge; g.stroke();
    // 유리: 앞 유리(길게 누운 사다리꼴) · 지붕(흰) · 뒤 유리
    const glassPath = (z0, z1, w0, w1, r) => {
      g.beginPath(); g.moveTo(-w0 / 2, z0); g.lineTo(w0 / 2, z0); g.quadraticCurveTo(w1 / 2 + r, (z0 + z1) / 2, w1 / 2, z1); g.lineTo(-w1 / 2, z1); g.quadraticCurveTo(-w1 / 2 - r, (z0 + z1) / 2, -w0 / 2, z0); g.closePath();
    };
    const gl = g.createLinearGradient(0, -1.4 * s, 0, 1.6 * s); gl.addColorStop(0, C.ghostGlass2); gl.addColorStop(1, C.ghostGlass);
    g.fillStyle = gl;
    glassPath(-1.45 * s, -0.55 * s, 1.36 * s, 1.56 * s, 0.05 * s); g.fill();
    glassPath(1.0 * s, 1.7 * s, 1.5 * s, 1.24 * s, 0.04 * s); g.fill();
    // 옆 유리 줄
    g.fillStyle = C.ghostGlass;
    for (const sx of [-1, 1]) { rr(g, sx > 0 ? 0.72 * s : -0.8 * s, -0.5 * s, 0.08 * s, 1.45 * s, 0.03 * s); g.fill(); }
    // 지붕 하이라이트
    const rf = g.createLinearGradient(-0.7 * s, 0, 0.7 * s, 0); rf.addColorStop(0, "rgba(255,255,255,0)"); rf.addColorStop(.5, "rgba(255,255,255,.75)"); rf.addColorStop(1, "rgba(255,255,255,0)");
    rr(g, -0.7 * s, -0.5 * s, 1.4 * s, 1.45 * s, 0.25 * s); g.fillStyle = rf; g.fill();
    // 미러
    g.fillStyle = "#DCE2EA"; for (const sx of [-1, 1]) { rr(g, sx > 0 ? W / 2 - 0.03 * s : -W / 2 - 0.12 * s, -1.05 * s, 0.15 * s, 0.11 * s, 0.04 * s); g.fill(); }
    g.restore();
  }
  // 차 그림자: 해 반대쪽으로 늘어진 부드러운 그림자 + 바퀴 아래 접지
  function carShadow(g, s, L, W) {
    g.save();
    g.filter = `blur(${Math.max(2, 0.35 * s)}px)`;
    g.fillStyle = "rgba(60,74,96,.22)";
    rr(g, -W / 2 + SUN[0] * 0.55 * s, -L / 2 + SUN[1] * 0.55 * s, W, L, 0.5 * s); g.fill();
    g.filter = "none";
    g.fillStyle = "rgba(40,50,66,.10)"; rr(g, -W / 2 - 0.06 * s, -L / 2 - 0.04 * s, W + 0.12 * s, L + 0.08 * s, 0.45 * s); g.fill();
    g.restore();
  }

  // v136: 세운 차 아래 접지 그림자 — 부드러운 타원 하나(각진 바닥 그림자는 세운 차 밖으로 삐져나와 상자처럼 보였다)
  function contactShadow(g, s, L, W) {
    g.save();
    g.filter = `blur(${Math.max(3, 0.45 * s)}px)`;
    g.fillStyle = "rgba(52,64,84,.26)";
    g.beginPath(); g.ellipse(0, 0.15 * s, W * 0.58, L * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.filter = "none";
    g.restore();
  }

  // v154: 세 겹 그림자 — 넓은 주변 그늘(AO) · 해 반대쪽으로 늘어진 그림자 · 바퀴 아래 진한 접지. 점토 장면에서 차가 바닥에 붙어 보이게
  function groundShadow(g, s, L, W, dpr) {
    g.save();
    // v156: 넓은 타원 그늘(주변 AO)은 원형 얼룩처럼 보여서 뺐다 — 해 그림자 + 접지 그림자 두 겹만
    // v158: 진하기는 그대로 두고 블러만 키운다. 세운 차 이미지는 차 앞쪽 바닥을 가리지 못해서, 그림자를 차 뒤쪽 절반(+조금)에만 깐다 — 앞으로 삐져나오지 않게
    // v159: Safari는 캔버스 filter(blur)를 무시한다 → 모양은 화면 밖에 그리고 shadowBlur로 번진 그림자만 제자리에 떨군다
    const y0 = -0.08 * L, y1 = L / 2, h = y1 - y0;
    softFill(g, () => rr(g, -W / 2 + SUN[0] * 0.6 * s, y0 + SUN[1] * 0.6 * s, W, h, 0.35 * s), "rgba(48, 60, 82, .5)", 0.185 * s);   // v169: 해 그림자 .5, 모서리 0.35m, 블러 0.185m
    softFill(g, () => rr(g, -W * 0.53, y0 + 0.1 * h - 0.3 * s, W * 1.06, h * 0.88, 0.25 * s), "rgba(30, 40, 58, .56)", 0.1 * s);   // v167: 접지 — 바퀴 밑까지 덮게 폭을 넓힘(차폭의 106%), 0.3m 앞으로
    g.restore();
  }
  // 번진 채우기: blur = 표준편차(현재 좌표 px). 모든 브라우저에서 동작
  function softFill(g, path, color, blur) {
    const m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1, OFF = 100000;
    g.save();
    g.setTransform(new DOMMatrix().translate(-OFF, 0).multiply(m));
    g.shadowColor = color; g.shadowBlur = 2 * blur * k; g.shadowOffsetX = OFF; g.shadowOffsetY = 0;
    path(); g.fillStyle = "#000"; g.fill();
    g.restore();
  }

  /* ── 05·06. SCENE + FRAME ───────────────────────────────────── */
  function createScene(canvas) {
    const g = canvas.getContext("2d");
    if (!g) return null;
    const state = { mode: "drive", haltAt: null, resumeAt: null, resumeScroll: 0, scroll: 92, last: 0, time: 0, playing: true };
    const api = { state, k: 0 };
    let W = 0, H = 0, dpr = 1, grain = null, ppm = 1, ex = 0, ey = 0, camX = 0, resumeTable = null;   // LAB: camX = 내 차가 옆 차로로 옮겨 간 거리(m) — 세상이 반대로 밀린다
    const X = (x) => ex + (x - camX) * ppm, Y = (z) => ey - z * ppm;
    let leadAnchor = [0, 0];

    // 결 무늬로 칠하기: 무늬가 도로와 함께 아래로 흐르게 스크롤만큼 민다
    function grainRect(x, y, w, h, offset) {
      const o = (offset * ppm) % 160;
      g.save(); g.translate(0, o); g.fillStyle = grain; g.fillRect(x, y - o, w, h); g.restore();
    }
    // 점토 알약: 살짝 부푼 흰 표식 — 아래로 떨어지는 부드러운 그림자 + 위쪽 하이라이트
    function pill(x0, z0, x1, z1) {
      const x = X(Math.min(x0, x1)), y = Y(Math.max(z0, z1)), w = Math.abs(x1 - x0) * ppm, h = Math.abs(z1 - z0) * ppm;
      const r = Math.min(w, h) / 2;
      // v161: shadowBlur는 표식 수십 개에 매 프레임 걸려 무거웠다 → 살짝 어긋난 반투명 판 두 장으로 그림자를 흉내 낸다
      const e = 0.05 * ppm;
      g.fillStyle = "rgba(70, 86, 112, .10)"; rr(g, x - e + 0.05 * ppm, y - e + 0.1 * ppm, w + 2 * e, h + 2 * e, r + e); g.fill();
      g.fillStyle = "rgba(70, 86, 112, .16)"; rr(g, x + 0.03 * ppm, y + 0.06 * ppm, w, h, r); g.fill();
      g.fillStyle = CLAY.mark; rr(g, x, y, w, h, r); g.fill();
    }
    // 점토 덩어리: 둥근 판 — 해 반대쪽으로 번지는 그림자, 위 가장자리 하이라이트, 아래 가장자리 음영
    function slab(x, y, w, h, r, fill, lift) {
      // v161: 큰 판에 shadowBlur를 걸면 매 프레임 화면 전체를 흐리는 셈이라, 점점 넓고 옅어지는 판 4장으로 번진 그림자를 쌓는다
      if (lift > 0) for (let i = 4; i >= 1; i--) {
        const f = i / 4, d = lift * 0.6 * ppm * f, e = (0.5 + lift) * 0.18 * ppm * f;   // v162: 번짐 폭 절반
        g.fillStyle = `rgba(64, 80, 106, ${0.07 * (1.25 - f)})`;
        rr(g, x - e + SUN[0] * d, y - e + SUN[1] * d, w + 2 * e, h + 2 * e, r + e); g.fill();
      }
      rr(g, x, y, w, h, r); g.fillStyle = fill; g.fill();
      g.save(); rr(g, x, y, w, h, r); g.clip();
      g.lineWidth = 0.5 * ppm;
      g.strokeStyle = CLAY.lit; rr(g, x - 0.12 * ppm, y - 0.12 * ppm, w, h, r); g.stroke();
      g.strokeStyle = "rgba(90, 106, 132, .14)"; rr(g, x + 0.14 * ppm, y + 0.16 * ppm, w, h, r); g.stroke();
      g.restore();
    }
    function clayCity(offset) {
      const zMin = -(H - ey) / ppm - 2, zMax = ey / ppm + 2, far = W / ppm;
      g.fillStyle = CLAY.road; g.fillRect(0, 0, W, H);
      const R = 4;   // 교차로 모퉁이 반경(m)
      const t0 = Math.floor((zMin + offset) / TILE) - 1, t1 = Math.floor((zMax + offset) / TILE) + 1;
      // 1) 블록(보도 + 안쪽 땅)을 도로보다 한 겹 높은 점토 판으로 — 교차로 사이 구간마다 양쪽에 하나씩
      for (let t = t0; t <= t1; t++) {
        const base = t * TILE - offset, zA = base + 16, zB = base + TILE;
        for (const side of [-1, 1]) {
          const xa = side < 0 ? -far : HW, xb = side < 0 ? -HW : far;
          slab(X(xa), Y(zB), (xb - xa) * ppm, (zB - zA) * ppm, R * ppm, CLAY.walk, 0);   // v163: 보도 블록 그림자 없음
          // 보도 안쪽 땅: 한 겹 더 낮은 색 판(보도 띠가 테두리처럼 남는다)
          const ia = side < 0 ? -far : HW + WALK, ib = side < 0 ? -HW - WALK : far;
          g.fillStyle = CLAY.island; rr(g, X(ia), Y(zB - WALK), (ib - ia) * ppm, (zB - zA - WALK * 2) * ppm, 1.4 * ppm); g.fill();
        }
        // 건물: 점토 블록(그림자로 높이를 보인다) — three.js가 올라오면 3D 상자가 대신 그린다
        if (!THREE) for (const [i, b] of PLAN.entries()) {
          const z0 = base + b.z0, z1 = base + b.z1;
          if (z1 < zMin - 4 || z0 > zMax + 4) continue;
          const xa = b.side > 0 ? b.x0 : -b.x0 - b.depth;
          slab(X(xa), Y(z1), b.depth * ppm, (z1 - z0) * ppm, 1.6 * ppm, CLAY.blocks[i % CLAY.blocks.length], 0.4 + b.h * 0.5);
        }
      }
      // 2) 표식: 차선 점선(10m마다 3m) · 가장자리 실선 · 교차로 앞 정지선 · 횡단보도 · 가로 도로 중앙선
      const lw = 0.2, near = (z) => { const u = ((z + offset) % TILE + TILE) % TILE; return u > TILE - 5 || u < 21; };
      for (let z = Math.floor((zMin + offset) / 10) * 10 - offset; z < zMax; z += 10) {
        if (near(z) || near(z + 3)) continue;
        for (const x of [-LANE / 2, LANE / 2]) pill(x - lw / 2, z, x + lw / 2, z + 3);
      }
      for (let t = t0; t <= t1; t++) {
        const base = t * TILE - offset;
        for (const sx of [-1, 1]) pill(sx * (HW - 0.45) - lw / 2, base + 21, sx * (HW - 0.45) + lw / 2, base + TILE - 5);
        pill(-HW + 0.3, base - 4.75, HW - 0.3, base - 4.4);                                       // 정지선
        for (const [za, zb] of [[base - 3.6, base - 0.6], [base + 16.6, base + 19.6]])           // 큰길 횡단보도
          for (let x = -HW + 0.5; x < HW - 0.6; x += 0.9) pill(x, za, x + 0.45, zb);
        for (const sx of [-1, 1]) for (let z = base + 0.6; z < base + 15.4; z += 0.9)            // 가로 도로 횡단보도
          pill(sx * (HW + 0.7), z, sx * (HW + 3.7), z + 0.45);
        for (const sx of [-1, 1]) for (let x = HW + WALK + 2; x < far; x += 8)                   // 가로 도로 중앙 점선
          pill(sx * x, base + 8 - lw / 2, sx * (x + 3), base + 8 + lw / 2);
      }
    }
    function city(offset) {
      if (STYLE === "clay") return clayCity(offset);
      const zMin = -(H - ey) / ppm - 2, zMax = ey / ppm + 2;
      g.fillStyle = C.ground; g.fillRect(0, 0, W, H);
      const st = ROAD.straight, tileM = st.h / st.ppm, wM = st.w / st.ppm;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      // 직선 도로 타일을 이어 깐다(세 가지 결을 섞어 반복이 덜 보이게). 1px 겹쳐 이음매 틈을 막는다
      for (let k = Math.floor((zMin + offset) / tileM) - 1; k <= Math.floor((zMax + offset) / tileM) + 1; k++) {
        const im = ROAD_IMG[st.srcs[((k * 7) % 3 + 3) % 3]];
        const z0 = k * tileM - offset;
        if (ready(im)) g.drawImage(im, X(-wM / 2), Y(z0 + tileM) - 0.5, wM * ppm, tileM * ppm + 1);
        else { grainRect(X(-HW), Y(z0 + tileM), HW * 2 * ppm, tileM * ppm, offset); }
      }
      // 교차로: TILE(m)마다 한 번, 가로 도로 중심 = base + 8m
      const cr = ROAD.cross, im = ROAD_IMG[cr.src];
      if (ready(im)) {
        const cw = cr.w / cr.ppm, ch = cr.h / cr.ppm, fromBottom = cr.centerFromBottom / cr.ppm;
        for (let t = Math.floor((zMin + offset) / TILE) - 1; t <= Math.floor((zMax + offset) / TILE) + 1; t++) {
          const base = t * TILE - offset, bottom = base + 8 - fromBottom;
          g.drawImage(im, X(-cr.cx / cr.ppm), Y(bottom + ch), cw * ppm, ch * ppm);
        }
      }
    }

    // AR 경로: 내 차 앞에서 앞차 뒤까지 — 파란 리본 + 밝은 가장자리 + 위로 흐르는 쉐브론 (긴급이면 빨강으로 바뀌며 사라진다)
    // v190: 주행 경로와 긴급 띠를 하나의 띠로 합쳤다. 두 개를 교차시키면 두께·길이·테두리가 달라 튀었다 →
    //   띠는 하나, za(0 주행 → 1 긴급)에 따라 색·끝 위치·밝기 분포만 보간한다. 폭(2.7m)·테두리 두께·글로우는 그대로
    function lane(t, za, routeLen, haltLen) {
      const lerp = (p, q) => p + (q - p) * za;
      const z0 = 2.6, zs = api.routeStart || 1.0, w = 2.7, ew = 0.09 * ppm;
      const z1 = lerp(z0 + routeLen, z0 + haltLen), total = z1 - zs;
      if (total < 0.5) return;
      const col = mixCol(C.blue, C.alert, za * (1 - (api.clear || 0))), fi = Math.min(0.6, 0.8 / total);
      g.save(); g.globalAlpha = 1 - za * 0.15 * (1 - Math.sin(t * 2.2));   // 긴급일수록 느린 숨쉬기
      // 바닥: 주행 = 앞으로 갈수록 옅어짐, 긴급 = 사고 차량 쪽으로 갈수록 진해짐
      const grd = g.createLinearGradient(0, Y(zs), 0, Y(z1));
      grd.addColorStop(0, `rgba(${col}, 0)`);
      grd.addColorStop(lerp(fi, 0.3), `rgba(${col}, ${lerp(0.28, 0.14)})`);
      grd.addColorStop(lerp(fi + (1 - fi) * 0.6, 0.65), `rgba(${col}, ${lerp(0.18, 0.2)})`);
      grd.addColorStop(1, `rgba(${col}, ${lerp(0, 0.26)})`);
      // 띠는 경로(api.pathX: 앞 z m 지점의 x)를 따라 조각조각 그린다 — 경로가 없으면 내 차로 똑바로
      const px = (z) => api.pathX ? api.pathX(z) : camX, N = api.pathX ? 40 : 1;
      const strip = (off, half) => { g.beginPath(); for (let i = 0; i <= N; i++) { const z = zs + total * i / N; g.lineTo(X(px(z) + off - half), Y(z)); } for (let i = N; i >= 0; i--) { const z = zs + total * i / N; g.lineTo(X(px(z) + off + half), Y(z)); } g.closePath(); g.fill(); };
      g.fillStyle = grd; strip(0, w / 2);
      // 양옆 선: 두께·글로우 고정, 밝기 분포만 보간
      const eg = g.createLinearGradient(0, Y(zs), 0, Y(z1));
      eg.addColorStop(0, `rgba(${col}, 0)`);
      eg.addColorStop(lerp(fi, 0.35), `rgba(${col}, ${lerp(0.9, 0.5)})`);
      eg.addColorStop(lerp(fi + (1 - fi) * 0.75, 0.75), `rgba(${col}, ${lerp(0.35, 0.6)})`);
      eg.addColorStop(1, `rgba(${col}, ${lerp(0, 0.7)})`);
      g.fillStyle = eg; g.shadowColor = `rgba(${col}, .8)`; g.shadowBlur = 0.6 * ppm;
      const eh = ew / ppm / 2;
      for (const sx of [-1, 1]) strip(sx * (w / 2 - eh), eh);
      g.shadowBlur = 0;
      // 정지선: 띠 끝에서 za만큼 나타난다 (같은 띠의 끝)
      if (za > 0.01) {
        g.fillStyle = `rgba(${col}, ${0.22 * za})`; g.fillRect(X(camX - w / 2), Y(z1) - 0.18 * ppm, w * ppm, 0.36 * ppm);
        g.fillStyle = `rgba(${col}, ${0.75 * za})`; g.fillRect(X(camX - w / 2), Y(z1) - 0.06 * ppm, w * ppm, 0.12 * ppm);
      }
      // 쉐브론: 주행 때만, za만큼 사라진다
      if (za < 0.99) {
        const len = z1 - z0, step = 3.2, ph = (t * 1.6 * step) % step;
        g.lineWidth = 0.22 * ppm; g.lineCap = "round"; g.lineJoin = "round";
        for (let z = z0 + ph; z < z1 - 1; z += step) {
          const a = Math.min(1, (z - z0) / 2) * (1 - Math.max(0, (z - z0) / len - 0.55) / 0.45) * (1 - za);
          g.strokeStyle = `rgba(150, 200, 255, ${0.85 * a})`;
          const cx = px(z), cb = px(z - 0.7);
          g.beginPath(); g.moveTo(X(cb - 0.85), Y(z - 0.7)); g.lineTo(X(cx), Y(z)); g.lineTo(X(cb + 0.85), Y(z - 0.7)); g.stroke();
        }
      }
      g.restore();
    }
    // v153: 인식 표시 — 의미가 불분명하던 점선 링 대신, SERO가 지금 추적 중인 차의 바닥에 모서리 괄호를 그린다.
    //   가까운 차일수록 진하게, 앞차는 굵게. 긴급이면 앞차만 빨강으로 남고 나머지는 옅어진다.
    function perceive(cars, t, k) {
      const RANGE = 34, bw = 2.3, bl = 4.9, arm = 0.75;
      g.save(); g.lineCap = "round"; g.lineJoin = "round";
      for (const [n, c] of Object.entries(cars)) {
        if (c.z < -3 || c.z > RANGE) continue;
        const lead = n === "lead", near = 1 - Math.max(0, c.z - 6) / (RANGE - 6);
        const a = lead ? 0.95 : (0.35 + 0.4 * near) * (1 - k * 0.8);
        if (a < 0.03) continue;
        const col = lead && k > 0.3 ? C.alert : C.blue;
        g.save(); g.translate(X(c.x), Y(c.z)); g.rotate(c.yaw * Math.PI / 180);
        const hw = bw / 2 * ppm, hl = bl / 2 * ppm, m = arm * ppm;
        g.strokeStyle = `rgba(${col}, ${a})`; g.lineWidth = (lead ? 0.16 : 0.11) * ppm;
        g.shadowColor = `rgba(${col}, ${a * 0.6})`; g.shadowBlur = 0.4 * ppm * dpr;
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          g.beginPath(); g.moveTo(sx * hw, sz * hl - sz * m); g.lineTo(sx * hw, sz * hl); g.lineTo(sx * hw - sx * m, sz * hl); g.stroke();
        }
        g.restore();
      }
      g.restore();
    }
    // v154: 내 차 바닥 빛 — 차를 감싸는 부드러운 빛 웅덩이 + 얇은 원 두 개(안쪽은 천천히 숨 쉬듯, 바깥은 아주 옅게)
    //   + 원 위를 도는 짧은 빛 한 줄기. 긴급이면 빨강.
    // v178: 인식 범위를 바닥 캔버스(위에서 48°로 내려다본 각도)가 아니라 차 이미지와 같은 레이어에 그린다.
    //   차 이미지는 훨씬 낮은 각도(뒤에서 비스듬히)에서 찍혀 있어, 바닥에 그린 원은 차보다 '위에서 본' 것처럼 둥글게 떠 보였다.
    //   차 아래 지면 중심에 맞춘 납작한 타원(HALO_FLAT = 세로/가로 비율)으로 차 각도에 맞춘다. 차보다 먼저 그려 차가 앞쪽을 가린다
    // 두 "r, g, b" 색을 w(0~1)만큼 섞는다
    const mixCol = (a, b, w) => { const p = a.split(","), q = b.split(","); return p.map((v, i) => Math.round(+v + (+q[i] - v) * w)).join(", "); };
    function egoHalo(c, cx, cy, rx, ry, t, k) {
      // v187: k > 0.3에서 파랑 → 분홍으로 한 프레임에 바뀌어 '뚝' 끊겨 보였다 → 경로·긴급 띠 교차(za)와 같은 구간에서 서서히 섞는다
      const col = mixCol(C.blue, C.alert, (api.za ?? (k > 0.3 ? 1 : 0)) * (1 - (api.clear || 0)));   // v188: 바닥 띠와 같은 시간 기준 디졸브
      c.save();
      c.translate(cx, cy); c.scale(rx, ry);                 // 단위 원 = 실선 원
      c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.clip();
      c.fillStyle = `rgba(${col}, .04)`; c.fillRect(-1, -1, 2, 2);
      // 전파 한 줄기: 차 가장자리(반지름 50%)에서 출발해 실선 원까지 4초에 감속하며 퍼지고, 원에 가까워지며 사라진다
      const p = (((t / 4) % 1) + 1) % 1, r = 0.5 + 0.5 * (1 - Math.pow(1 - p, 2));   // 시간이 음수여도 0~1 (반지름이 음수가 되지 않게)
      const a = 0.16 * Math.min(1, p / 0.12) * Math.pow(1 - p, 0.8);
      const wv = c.createRadialGradient(0, 0, Math.max(0, r - 0.22), 0, 0, r);
      wv.addColorStop(0, `rgba(${col}, 0)`); wv.addColorStop(0.9, `rgba(${col}, ${a})`); wv.addColorStop(1, `rgba(${col}, 0)`);
      c.fillStyle = wv; c.fillRect(-1, -1, 2, 2);
      // 경계는 선보다 빛으로: 안쪽 가장자리 18%에 옅은 빛이 번진다 (v181)
      const hit = Math.max(0, 1 - Math.abs(p - 0.92) / 0.12);
      const rim = c.createRadialGradient(0, 0, 0.82, 0, 0, 1);
      rim.addColorStop(0, `rgba(${col}, 0)`); rim.addColorStop(1, `rgba(${col}, ${0.10 + 0.06 * hit})`);
      c.fillStyle = rim; c.fillRect(-1, -1, 2, 2);
      c.restore();
      c.save();
      // 테두리: v180까지 불투명도 .45~.65·굵기 rx×2% → v181 얇은 헤어라인
      c.strokeStyle = `rgba(${col}, ${0.18 + 0.14 * hit})`; c.lineWidth = Math.max(1, rx * 0.006);
      c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
    // (이전) 센서 감지 링 — 쓰지 않는다
    function sensors(t, k) {
      g.save(); const rc = k > 0.3 ? C.alert : C.blue;
      g.setLineDash([0.25 * ppm, 0.55 * ppm]); g.lineWidth = Math.max(1, 0.06 * ppm);
      for (const [r, a] of [[5.2, .32], [9.5, .18]]) { g.strokeStyle = `rgba(${rc}, ${a})`; g.beginPath(); g.ellipse(ex, ey, r * ppm, r * ppm, 0, 0, Math.PI * 2); g.stroke(); }
      g.setLineDash([]);
      const ang = -Math.PI / 2 + Math.sin(t * 0.8) * 0.9, sw = g.createRadialGradient(ex, ey, 0, ex, ey, 9.5 * ppm);
      sw.addColorStop(0, `rgba(${k > 0.3 ? C.alert : C.blue}, .10)`); sw.addColorStop(1, `rgba(${k > 0.3 ? C.alert : C.blue}, 0)`);
      g.fillStyle = sw; g.beginPath(); g.moveTo(ex, ey); g.arc(ex, ey, 9.5 * ppm, ang - 0.32, ang + 0.32); g.closePath(); g.fill();
      g.restore();
    }
    // 긴급 경고 구역: 내 차와 사고 차량 사이 빨간 바닥 + 위로 흐르는 스캔선
    function car(name, k, t) {
      const a = LAYOUT.drive[name], b = LAYOUT.halt[name];
      const sway = (1 - k) * (name === "left" ? Math.sin(t * 0.35) * 0.9 : name === "right" ? Math.sin(t * 0.27 + 1) * 0.7 : name === "lead" ? Math.sin(t * 0.2) * 0.5 : Math.sin(t * 0.3 + name.length) * 1.2);
      return { x: mix(a.x, b.x, k), z: mix(a.z, b.z, k) + sway, yaw: mix(a.yaw, b.yaw, k) };
    }

    api.frame = (w, h, now, pixel) => {
      if (W !== w || H !== h || dpr !== pixel) {
        W = w; H = h; dpr = pixel; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        grain = grainPattern(g);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      ppm = H / VIEW_M; ex = W / 2; ey = H * EGO_Y;
      const dt = state.last ? Math.min(0.05, (now - state.last) / 1000) : 0; state.last = now;
      // v192: 브레이크는 화면 전환(~0.3초)이 끝난 뒤 밟는다. 속도는 일정하게 줄고(bx: 시간 진행 0→1),
      //   이동 거리 k = 1-(1-bx)²(등감속). 앞차가 다가오는 것도 같은 k라 내 차가 서는 순간 앞차도 멈춘다
      const el = state.mode === "halt" ? (state.haltAt == null ? 99 : (now - state.haltAt) / 1000) : 0;
      // v193: 주행엔 내 차로 앞차가 없다. 긴급: 안개 너머(LEAD_FAR)에 서 있던 사고 차량이 원래 속도로 다가오며 나타나고,
      //   인식 거리(ZD)에 닿는 순간(TD) 브레이크 → 등감속으로 LAYOUT.halt.lead.z 에 정확히 멈춘다 (실제 이동 거리로 계산)
      const halt = state.mode === "halt", ZH = LAYOUT.halt.lead.z, ZD = ZH + SPEED * BRAKE_S / 2;
      const TD = 0.3 + (LEAD_FAR - ZD) / SPEED;   // 0.3초 = 화면 전환 동안은 사고 차량이 아직 안개 너머
      const bx = halt ? Math.min(1, Math.max(0, (el - TD) / BRAKE_S)) : 0;
      const k = halt ? 1 - (1 - bx) * (1 - bx) : (!halt && state.resumeAt != null ? 1 - Math.min(1, Math.max(0, ((now - state.resumeAt) / 1000 - 1) / 6)) : 0);
      const leadZ = !halt ? null : state.haltAt == null ? ZH : el <= TD ? LEAD_FAR + SPEED * (0.3 - el) : ZD - SPEED * BRAKE_S * (bx - bx * bx / 2);
      api.td = TD;
      // LAB: 다시 출발 — 빨강이 파랑으로 돌아오고(0.8초), 천천히 속도를 내며 왼쪽 차로로 옮겨 사고 차량을 지나간 뒤 원래 차로로 돌아온다
      const rt = !halt && state.resumeAt != null ? (now - state.resumeAt) / 1000 : null, sm = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
      if (rt != null && rt > 9) state.resumeAt = null;
      const ramp = rt == null ? 1 : sm((rt - 0.5) / 2.6);
      const latAt = (tau) => -LANE * (sm((tau - 0.7) / 2.2) - sm((tau - 4.6) / 2.4));
      camX = rt == null ? 0 : latAt(rt);
      // LAB: 앞 AR 경로도 실제로 갈 길을 따라 휜다 — 시간에 따른 차로 이동을, 그때까지 갈 거리로 바꿔 '앞으로 z m 지점의 x'로
      if (rt != null) {
        if (!resumeTable) { resumeTable = []; let d = 0; for (let tau = 0; tau <= 14; tau += 0.02) { resumeTable.push([d, latAt(tau)]); d += SPEED * sm((tau - 0.5) / 2.6) * 0.02; } }
        const tb = resumeTable, base = (() => { const i = Math.min(tb.length - 1, Math.round(rt / 0.02)); return tb[i][0]; })();
        api.pathX = (z) => { const want = base + z; let lo = 0, hi = tb.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tb[m][0] < want) lo = m; else hi = m; } return tb[hi][0] >= want ? tb[hi][1] : 0; };
      } else api.pathX = null;
      if (state.playing || halt) state.time += dt;
      if (state.playing && !halt) state.scroll += dt * SPEED * ramp;
      if (halt && bx < 1) state.scroll += dt * SPEED * (el < TD ? 1 : 1 - bx);
      const t = state.time; api.k = k;

      city(state.scroll);
      // LAB: 옆 차로는 내 차와 상관없이 제 속도로 흐른다 — 내가 브레이크를 밟으면 그만큼 서서히 멀어지고(급발진처럼 튀지 않게),
      //   3차로는 멈춘 나를 계속 지나간다(뒤에서 와서 앞으로, 안개 너머로 가면 다시 뒤에서). 1차로는 앞으로 빠져나가 비어서, 다시 출발할 때 그 차로로 돌아간다
      const moved = state.scroll - (state.prevScroll ?? state.scroll); state.prevScroll = state.scroll;
      const SIDE = Object.keys(LAYOUT.drive).filter((n) => n !== "lead");
      if (halt && !state.side) state.side = Object.fromEntries(SIDE.map((n) => [n, car(n, state.haltAt == null ? 1 : 0, t).z]));
      if (state.side) for (const n of SIDE) {
        const right = LAYOUT.drive[n].x > 0;
        let z = state.side[n] + (halt || right ? SPEED * dt - moved : 0);
        if (right && z > 58) z -= 74;   // 안개 너머로 간 3차로 차는 다시 뒤에서
        if (!halt) { const target = car(n, 0, t).z; z += (target - z) * Math.min(1, dt * (rt != null ? 0.12 : 0.35)); }   // 주행으로 돌아오면 원래 자리로 천천히
        state.side[n] = Math.min(75, z);
      }
      const cars = Object.fromEntries(SIDE.map((n) => [n, state.side ? { x: LAYOUT.drive[n].x, z: state.side[n], yaw: 0 } : car(n, k, t)]));
      if (halt) cars.lead = { x: LAYOUT.halt.lead.x, z: leadZ, yaw: LAYOUT.halt.lead.yaw };
      if (rt != null && ZH - (state.scroll - state.resumeScroll) > -14) cars.lead = { x: LAYOUT.halt.lead.x, z: ZH - (state.scroll - state.resumeScroll), yaw: LAYOUT.halt.lead.yaw };   // 멈춰 선 사고 차량을 지나간다
      const lead = cars.lead, len = lead ? Math.max(1, lead.z - 2.35 - 2.6) : 1;
      api.leadFade = lead ? (rt != null ? 1 : Math.min(1, Math.max(0, (LEAD_FAR - lead.z) / 8))) : 0;   // 안개 너머에서 8m 동안 나타난다
      // v185: 전환 때 파란 경로(중간에 빨강으로 바뀜)와 빨간 띠가 동시에 보여 두 겹이었다 → 경로는 파란 채로, 띠와 합이 1이 되게 교차
      // v188: 감속(k)은 앞쪽에 몰려 있고 화면 전환 동안(~0.25초) 그리기가 멈춰, 다시 그려질 땐 이미 빨강이었다 → 시간 기준 디졸브(전환 뒤 0.35초에 시작, 0.9초)
      // 인식(TD)하는 순간부터 0.8초 동안 파랑 → 빨강
      const zk = halt ? Math.min(1, Math.max(0, (el - TD) / 0.8)) : rt != null ? 1 - Math.min(1, rt / 0.8) : 0, za = zk * zk * (3 - 2 * zk);
      api.za = za;
      lane(t, za, lead && rt == null ? Math.min(48, Math.max(5, lead.z - 2.6 - 3.0)) : 48, len);   // LAB: 다시 출발할 땐 옆 차로로 돌아가니 경로가 사고 차량에서 끊기지 않는다
      // 주변 차량(먼 것부터)
      for (const n of Object.keys(cars).sort((p, q) => cars[q].z - cars[p].z)) {
        const c = cars[n];
        g.save(); g.translate(X(c.x), Y(c.z)); g.rotate(c.yaw * Math.PI / 180);
        groundShadow(g, ppm, 4.4 * ppm, 1.86 * ppm);   // 바닥 그림자만 — 차는 sprites()가 세워서 그린다
        g.restore();
        if (n === "lead") leadAnchor = [X(c.x + Math.cos(c.yaw * Math.PI / 180) * 0.9), Y(c.z - 2.3)];
      }
      // 내 차: 바닥 빛(원) → 그림자 → 차
      g.save(); g.translate(X(camX), ey);
      groundShadow(g, ppm, 4.3 * ppm, 1.95 * ppm);
      g.restore();
      // v328: 위쪽 수치 — 속도는 실제로 움직인 거리로, 앞차 거리는 사고 차량까지(없으면 안개 너머 45~55m)
      const kmh = dt > 0 ? Math.max(0, moved / dt * 3.6) : 0;
      api.kmh = api.kmh == null ? kmh : api.kmh + (kmh - api.kmh) * Math.min(1, dt * 10);
      api.gap = cars.lead && cars.lead.z > 4.95 ? cars.lead.z - 4.95 : 50 + 5 * Math.sin(t / 6);
      api.cars = cars; api.t = t; api.camX = camX; api.view = { ex: ex - camX * ppm, ey, ppm, scroll: state.scroll };
      api.hazard = halt && el >= TD ? (Math.sin(t * 6.2) > 0 ? 1 : 0) : 0;   // 비상등은 인식한 뒤부터
      // 먼 쪽은 옅은 안개로 사라지게(기울여 보면 지평선 쪽)
      const fog = g.createLinearGradient(0, 0, 0, H * 0.5); fog.addColorStop(0, "rgba(233,237,242,1)"); fog.addColorStop(.12, "rgba(233,237,242,1)"); fog.addColorStop(.55, "rgba(233,237,242,.45)"); fog.addColorStop(1, "rgba(233,237,242,0)");   // v289: 불투명 구간 30% → 12%, 그 아래는 빠르게 걷힌다
      g.fillStyle = fog; g.fillRect(0, 0, W, H * 0.5);
    };
    api.leadAnchor = () => leadAnchor;
    api.ground = (x, z) => [X(x), Y(z)];

    // 세운 차: project(지면 캔버스 점) → 레이어 좌표. 먼 차부터 그리고 내 차를 마지막에.
    api.sprites = (cv, project, dpr) => {
      const c = cv.getContext("2d"), w = cv.offsetWidth, h = cv.offsetHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
      if (!api.cars) return;
      const k = api.k, t = api.t;
      // 한 장 그리기: 차 뒷면 폭을 지면 위 실제 폭에 맞추고, 뒷바퀴 접지점을 지면 점에 붙인다
      const put = (key, x, zRear, alpha, glow) => {
        const sp = SPRITES[key], im = IMG[key];
        if (!im || !im.complete || !im.naturalWidth || alpha < 0.01) return null;
        const a = project(api.ground(x - sp.w / 2, zRear)), b = project(api.ground(x + sp.w / 2, zRear));
        const s = Math.hypot(b[0] - a[0], b[1] - a[1]) / (sp.rear[1] - sp.rear[0]) * CAR_SCALE;
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const f = project(api.ground(x, zRear + 4));   // 차선 앞쪽 점 — 이 방향으로 기울인다
        const sh = sp.lean && f[1] < my ? (f[0] - mx) / (f[1] - my) * LEAN : 0;   // 옆 차선 이미지는 원근이 이미 들어 있다
        const cx = (sp.rear[0] + sp.rear[1]) / 2;
        const ox = mx - cx * s - sh * sp.foot * s, oy = my - sp.foot * s;
        c.save(); c.setTransform(dpr * s, 0, dpr * sh * s, dpr * s, dpr * ox, dpr * oy); c.globalAlpha = alpha;
        if (glow) { c.shadowColor = glow; c.shadowBlur = 16 * dpr; }
        c.drawImage(im, 0, 0);
        c.restore();
        return { s, ox, oy, sh, sp };
      };
      const order = Object.keys(api.cars).sort((p, q) => api.cars[q].z - api.cars[p].z);
      for (const n of order) {
        const car = api.cars[n], zr = car.z - 2.35 + 0.55;
        if (n !== "lead") { const fade = Math.min(1, Math.max(0, (60 - car.z) / 14), Math.max(0, (car.z + 13) / 5)); put(SPRITE_OF[n], car.x, zr, (1 - 0.4 * k) * fade); continue; }   // v184: 긴급이면 다른 차는 흐리게 — 사고 차량이 먼저 보이게
        // 앞차: 주행 중엔 멀쩡한 뒷모습 → 긴급이면 사고 난(틀어지고 찌그러진) 차로 바뀌며 빨간 윤곽
        // v191: 주행 중 같은 차로 앞차가 서서히 사고 차량으로 변하던 것 → 긴급 화면에선 처음부터 사고 차량, 빨간 윤곽만 다가오며 켜진다
        // v193: 사고 차량은 안개 너머에서 나타나고(leadFade), 빨간 윤곽은 인식한 뒤(za)에만. 깜빡임 .45±.15 느리게(v184)
        const pulse = (0.45 + 0.15 * Math.sin(t * 1.8)) * (api.za ?? 1);
        const r = put("crash", car.x, zr, api.leadFade ?? 1, pulse > 0.01 ? `rgba(${C.alert}, ${pulse})` : null);
        api.leadPt = r ? [r.ox + (CRASH_PT[0] + r.sh * CRASH_PT[1]) * r.s, r.oy + CRASH_PT[1] * r.s] : null;   // 찌그러진 뒤 범퍼 쪽
        api.leadTop = r ? [r.ox + IMG.crash.naturalWidth / 2 * r.s, r.oy + 0.08 * IMG.crash.naturalHeight * r.s] : null;   // v183: 차 지붕 위 가운데 — 정차 이유 태그 자리
      }
      // 내 차: 긴급이면 비상등 켜진 프레임과 번갈아 그린다
      {   // 인식 범위: 내 차 지면 중심, 가로 반지름 2.6m, 세로는 차 이미지 각도에 맞춘 납작한 비율
        const cx0 = api.camX || 0, ctr = project(api.ground(cx0, HALO_Z)), l = project(api.ground(cx0 - HALO_R, HALO_Z)), rgt = project(api.ground(cx0 + HALO_R, HALO_Z));
        const rx = Math.hypot(rgt[0] - l[0], rgt[1] - l[1]) / 2;
        // v179: 경로 리본이 원의 앞쪽 경계에서 시작하게 — 화면에서 원 꼭대기와 같은 높이가 되는 지면 거리(z)를 찾아 둔다(다음 프레임에 route가 쓴다)
        const top = ctr[1] - rx * HALO_FLAT;
        let lo = HALO_Z, hi = HALO_Z + 20;
        for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (project(api.ground(cx0, mid))[1] > top) lo = mid; else hi = mid; }
        api.routeStart = lo;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        egoHalo(c, ctr[0], ctr[1], rx, rx * HALO_FLAT, t, k);
      }
      put(api.hazard ? "hazard" : "ego", api.camX || 0, -2.28 + 0.55, 1);
    };
    return api;
  }

  /* ── 06b. 3D BUILDINGS ──────────────────────────────────────── */
  // v150: 건물만 three.js — 디테일 없는 흰 상자 덩어리. 도로는 2D 그대로.
  //   2D 도로 캔버스의 CSS 원근 행렬을 그대로 투영 행렬로 써서, 바닥 위치가 2D와 픽셀 단위로 맞는다.
  //   월드 좌표: 미터, x = 오른쪽, y = 높이, z = -앞(내 차 기준)
  let THREE = null;
  const BOXES = (() => {
    const rnd = seeded(41), a = [];
    for (const b of PLAN) {
      const n = 1 + Math.floor(rnd() * 3), len = (b.z1 - b.z0) / n;
      for (let i = 0; i < n; i++) {
        const x0 = b.x0 + rnd() * 1.2, d = b.depth * (0.55 + rnd() * 0.45);
        a.push({ side: b.side, x0, x1: x0 + d, z0: b.z0 + i * len + 0.35, z1: b.z0 + (i + 1) * len - 0.35, h: 1.2 + rnd() * 2.6 });
      }
    }
    return a;
  })();
  function create3D(cv, warm = null) {
    const T = THREE;
    const r = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: capture });
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;   // v161: VSM(추가 블러 패스 2번)보다 가볍다
    const sc = new T.Scene();
    sc.fog = new T.Fog(0xE9EDF2, 30, 62);
    sc.add(new T.HemisphereLight(0xffffff, 0xC9D1DC, 2.4));
    // 해: 앞·오른쪽 위에서 — 그림자는 2D와 같이 왼쪽 아래(뒤)로 늘어진다
    const sun = new T.DirectionalLight(0xffffff, 1.5);
    sun.position.set(14, 30, -44); sun.target.position.set(0, 0, -24); sc.add(sun, sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006;
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 140 });
    const ground = new T.Mesh(new T.PlaneGeometry(400, 400), new T.ShadowMaterial({ color: 0x3C4C66, opacity: 0.2 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.frustumCulled = false; sc.add(ground);
    const box = new T.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const mat = new T.MeshLambertMaterial({ color: 0xFBFCFD });
    // 구간(TILE) 4개 분량을 만들어 두고 스크롤에 맞춰 돌려 쓴다
    const slots = [];
    for (let k = 0; k < 4; k++) {
      const grp = new T.Group();
      for (const b of BOXES) {
        const m = new T.Mesh(box, mat), xa = b.side > 0 ? b.x0 : -b.x1, xb = b.side > 0 ? b.x1 : -b.x0;
        m.scale.set(xb - xa, b.h, b.z1 - b.z0); m.position.set((xa + xb) / 2, 0, -(b.z0 + b.z1) / 2);
        m.castShadow = true; m.frustumCulled = false; grp.add(m);
      }
      sc.add(grp); slots.push(grp);
    }
    const cam = new T.PerspectiveCamera(); cam.matrixAutoUpdate = false;
    const G = new T.Matrix4(), M = new T.Matrix4(), N = new T.Matrix4(), D = 9000;
    let lastW = 0, lastH = 0, lastPr = 0;
    // v366: 미리 만들 때 실제 주행 장면 크기로 그리기판을 잡고 한 번 그려 셰이더·그림자 프로그램까지 컴파일해 둔다 — 첫 화면에서 크기를 다시 잡지 않게
    if (warm) { try { lastW = warm.w; lastH = warm.h; lastPr = warm.pr; r.setDrawingBufferSize(warm.w, warm.h, warm.pr); r.render(sc, cam); } catch (e) {} }
    return (v, road, dpr) => {
      const Wc = cv.offsetWidth, Hc = cv.offsetHeight;
      if (!Wc || !Hc) return;
      // v161: 크기가 바뀔 때만 다시 잡는다(매 프레임 setSize는 캔버스를 새로 할당한다). 픽셀 비율은 1.5배까지
      const pr = Math.min(dpr, 1.5);
      if (Wc !== lastW || Hc !== lastH || pr !== lastPr) { lastW = Wc; lastH = Hc; lastPr = pr; r.setDrawingBufferSize(Wc, Hc, pr); }   // v366: setPixelRatio+setSize는 그리기판을 두 번 새로 잡는다 — 한 번에
      const cs = getComputedStyle(road), dm = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform);
      const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat), L = road.offsetLeft, Tp = road.offsetTop;
      G.set(v.ppm, 0, 0, v.ex - ox,  0, 0, v.ppm, v.ey - oy,  0, v.ppm, 0, 0,  0, 0, 0, 1);
      M.fromArray(dm.toFloat64Array());
      N.set(2 / Wc, 0, 0, 2 * (ox + L) / Wc - 1,  0, -2 / Hc, 0, 1 - 2 * (oy + Tp) / Hc,  0, 0, -1 / D, 0,  0, 0, 0, 1);
      cam.projectionMatrix.copy(N).multiply(M).multiply(G); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const t0 = Math.floor(v.scroll / TILE) - 1;
      slots.forEach((grp, i) => { grp.position.z = -((t0 + i) * TILE - v.scroll); });
      r.render(sc, cam);
    };
  }

  /* ── 07. CALLOUT ────────────────────────────────────────────── */
  // v183: 긴 사선 지시선 + 밑줄 + 떠 있는 큰 글자 → 사고 차량 지붕 위에 붙는 작은 태그(빨간 점 · 정차 이유 · 전방 사고 차량)와 짧은 꼬리
  function calloutMarkup() {
    // v184: 장면 위 이름표는 쓰지 않는다 — 이유는 상태 칩(왼쪽 위)에, 장면에선 사고 차량 윤곽·정지선만 (Waymo 상태 층 방식)
    return "";
  }
  // 기울인 캔버스(CSS 원근 변환) 위의 점을 레이어 좌표로 옮긴다
  function toLayer(cv, p) {
    const cs = getComputedStyle(cv), m = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform);
    const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat);
    const q = m.transformPoint(new DOMPoint(p[0] - ox, p[1] - oy, 0, 1));
    return [q.x / q.w + ox + cv.offsetLeft, q.y / q.w + oy + cv.offsetTop];
  }
  function placeCallout(host, scene, cv) {
    const label = host.querySelector(".drive3d-label");
    if (!label) return;
    const show = scene.state.mode === "halt" && scene.k > 0.6;
    label.style.opacity = show ? String(Math.min(1, (scene.k - 0.6) / 0.3)) : "0";
    if (!show) return;
    const [x, y] = scene.leadTop || scene.leadPt || toLayer(cv, scene.leadAnchor());
    label.style.left = x + "px"; label.style.top = y + "px";   // 태그 꼬리 끝이 이 점 — 위치·꼬리는 CSS(translate)로
  }

  /* ── 08. MOUNT / LOOP ───────────────────────────────────────── */
  const capture = document.documentElement.dataset.capture === "true";
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let canvas = null, cars = null, scene = null, host = null, raf = 0, b3d = null, render3D = null;
  // 기울인 캔버스 위 점 → 레이어 좌표 (toLayer와 같은 계산, 한 프레임에 한 번만 스타일을 읽는다)
  function projector(cv) {
    const cs = getComputedStyle(cv), m = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform);
    const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat), L = cv.offsetLeft, T = cv.offsetTop;
    return (p) => { const q = m.transformPoint(new DOMPoint(p[0] - ox, p[1] - oy, 0, 1)); return [q.x / q.w + ox + L, q.y / q.w + oy + T]; };
  }
  function draw(now) {
    const r = host.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const scale = r.width ? host.offsetWidth / r.width : 1;   // 기기 화면이 축소돼 있어도 실제 픽셀에 맞게
    scene.frame(canvas.offsetWidth, canvas.offsetHeight, now, Math.min(dpr / scale, GROUND_DPR));
    if (THREE && b3d) { if (!render3D) render3D = create3D(b3d); render3D(scene.view, canvas, dpr / scale); }
    if (b3d) b3d.style.opacity = String(1 - 0.35 * scene.k);   // v184: 긴급이면 건물을 눌러 차·바닥 표시와 다투지 않게
    scene.sprites(cars, projector(canvas), dpr / scale);
    placeCallout(host, scene, canvas);
    if (now - (host.hudAt || 0) > 250 || scene.state.mode === "halt") {   // 수치는 0.25초마다(멈추는 동안은 매 프레임)
      host.hudAt = now;
      const sp = host.parentElement?.querySelector("[data-hud-speed]"), gp = host.parentElement?.querySelector("[data-hud-gap]");
      if (sp) sp.textContent = Math.round(scene.kmh ?? 47);
      if (gp) gp.textContent = Math.round(scene.gap ?? 50);
    }
    // v194: 인식 전에는 긴급 화면 표시(붉은 테두리·칩·경고)를 숨긴다 — CSS --halt-on
    const stage = host.closest(".stage-situation");
    scene.clear = stage?.dataset.resumeReady === "true" ? Math.min(1, (scene.clear || 0) + 0.02) : 0;   // v326: 안전이 확인되면 내 차 둘레와 앞 구간이 파랑으로
    if (stage) { const d = String(scene.state.mode !== "halt" || (scene.za ?? 1) > 0.01); if (stage.dataset.detected !== d) stage.dataset.detected = d; }
  }
  const captureNow = () => 2000 + (scene && scene.state.mode === "halt" ? 4500 : 0);   // v193: 다가옴 + 인식 + 제동이 끝난 뒤
  if (STYLE === "photo") loadRoad(() => { if (host && host.isConnected && scene && host.offsetParent) draw(capture ? captureNow() : performance.now()); });
  const redraw = () => { if (host && host.isConnected && scene && host.offsetParent) draw(capture ? captureNow() : performance.now()); };
  // v365: 3D 건물 렌더러(WebGL 그리기판)는 만드는 데 수백 ms가 걸린다 — 주행 화면을 처음 그리는 순간(탑승 확인 → 주행 전환 한가운데) 만들면 전환이 멈칫한다.
  //   three.js가 올라오면 한가할 때 미리 만들어 둔다(차 화면만 — 휴대폰은 주행 장면이 없다)
  const warm3D = () => {
    if (render3D || !THREE || STYLE !== "clay" || window.SERO_DEVICE === "phone") return;
    if (!b3d) { b3d = document.createElement("canvas"); b3d.className = "drive2d-cars drive2d-b3d"; b3d.setAttribute("aria-hidden", "true"); }
    // 주행 장면 크기(가운데 열 폭 × 장면 높이)를 CSS 값으로 재어 그 크기로 미리 잡는다
    const dev = document.querySelector("#device"), probe = document.createElement("i");
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:var(--drive-scene-w, var(--span8));height:var(--stage-h)";
    dev?.appendChild(probe);
    const w = probe.offsetWidth, h = probe.offsetHeight; probe.remove();
    const rect = dev?.getBoundingClientRect(), scale = rect?.width ? dev.offsetWidth / rect.width : 1;
    const pr = Math.min(Math.min(window.devicePixelRatio || 1, MAX_DPR) / scale, 1.5);
    render3D = create3D(b3d, w && h ? { w, h, pr } : null);
  };
  if (STYLE === "clay") import(new URL("vendor/three/three.module.min.js", document.baseURI).href).then((m) => { THREE = m; redraw(); (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(warm3D, { timeout: 2500 }); }).catch((e) => console.warn("3D 건물을 불러오지 못했다", e));
  loadSprites(() => { if (host && host.isConnected && scene && host.offsetParent) draw(capture ? captureNow() : performance.now()); });
  function loop(now) {
    raf = 0;
    if (!host || !host.isConnected || !scene) return;
    // 다른 화면에 가려졌거나 '영상 보기' 중이면 그리지 않는다 (주행 상황으로 바꾸면 바로 이어 그린다)
    const hidden = !host.offsetParent || host.closest(".ride-cinema")?.dataset.view === "video";
    if (hidden) { if (!capture) raf = requestAnimationFrame(loop); scene.state.last = 0; return; }
    draw(capture ? captureNow() : now);
    if (!capture && !reduced()) raf = requestAnimationFrame(loop);
  }
  function mount() {
    const drive = document.querySelector(".stage-driving .ride-sight");
    const halt = document.querySelector(".stage-situation .halt-screen");
    const target = drive || halt;
    if (!target) { if (!(host && host.isConnected)) host = null; return; }
    if (target.querySelector(".drive3d")) return;
    if (!canvas) { canvas = document.createElement("canvas"); canvas.className = "drive3d-canvas drive2d-canvas"; canvas.setAttribute("aria-hidden", "true"); scene = createScene(canvas); cars = document.createElement("canvas"); cars.className = "drive2d-cars"; cars.setAttribute("aria-hidden", "true");
      if (STYLE === "clay" && !b3d) { b3d = document.createElement("canvas"); b3d.className = "drive2d-cars drive2d-b3d"; b3d.setAttribute("aria-hidden", "true"); } }
    if (!scene) return;
    const mode = halt ? "halt" : "drive";
    // 주행에서 긴급으로 넘어온 경우에만 감속 애니메이션, 바로 열면 정차한 모습
    if (mode === "halt" && scene.state.mode === "drive" && host) scene.state.haltAt = performance.now();
    else if (mode === "halt" && scene.state.mode !== "halt") scene.state.haltAt = null;
    if (mode === "drive" && scene.state.mode === "halt" && host && scene.state.haltAt !== undefined) { scene.state.resumeAt = performance.now(); scene.state.resumeScroll = scene.state.scroll; }   // LAB: 긴급 → 주행 = 다시 출발
    if (mode === "drive") scene.state.haltAt = null;
    scene.state.mode = mode;
    const layer = document.createElement("div");
    layer.className = "drive3d drive2d";
    layer.appendChild(canvas);
    if (b3d) layer.appendChild(b3d);
    layer.appendChild(cars);
    if (mode === "halt") layer.insertAdjacentHTML("beforeend", calloutMarkup());
    target.prepend(layer);
    target.classList.add("has-3d");
    host = layer;
    if (capture) { scene.state.last = 0; scene.state.time = 0; scene.state.scroll = 92; }
    if (!raf) raf = requestAnimationFrame(loop);
  }
  new MutationObserver(mount).observe(document.querySelector("#content"), { childList: true, subtree: true });
  mount();
  // v251: 사고 차량을 인식하기까지 남은 시간(ms) — 화면 전환이 오른쪽 카드·AI 문구를 이 순간에 맞춰 바꾼다
  const detectIn = () => scene && scene.state.mode === "halt" && scene.state.haltAt != null ? Math.max(0, scene.state.haltAt + (scene.td ?? 1.43) * 1000 - performance.now()) : 0;
  window.SeroDrive2D = { scene: () => scene, render: (now) => host && scene && draw(now), detectIn, art: { drawSero, drawGhost, carShadow, rr } };   // art: 소개 자료용 낱개 이미지 뽑기
})();
