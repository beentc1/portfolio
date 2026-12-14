/* ── v340: 탑승 확인 — 고정된 천장 조명이 만드는 차 그림자 ─────────────────────────
   그림자를 차 그림에 붙여 끌고 다니면 "갖다 붙인" 그림자로 보인다(사용자 지적). 그래서 그림자를 빛이 가려진 자리로 그린다.
   - 천장 조명(v346: 8×4.8m, 4.5m 높이 — 차보다 작으면 지붕 그림자가 범퍼 뒤에 얼룩으로 떨어졌다)은 공간에 고정 — 멈춘 차 기준 차 그림 x 1450 위. 바닥에 떨어지는 세기 E는 side-light-key.png.
   - 천장 조명 그림자는 차가 조명에서 떨어진 거리마다 다르다 → 9개 위치(0~2250px)에서 광선으로 계산한 그림을 쌓은 side-shadow-key-frames.png,
     지금 차 위치에 맞는 두 장 사이를 섞어 그린다. 조명이 차 오른쪽에 있으면 그림자가 뒤(왼쪽)로 처지고, 조명 아래 서면 차 밑과 범퍼 뒤로 깔린다.
   - 전진 진입의 오른쪽 위치는 side-shadow-key-forward.png에 따로 굽는다. 양쪽이 정차 위치 프레임을 공유한다.
   - 반사광 그림자(차 밑, side-shadow-ambient.png — 55° 위 빛만)와 타이어 접지(side-shadow-tire.png — 타이어만, 사방 빛)는 차와 한 몸으로 움직인다.
   - 두 그림자 모두 그 자리 바닥에 오는 빛의 세기만큼만 짙다(destination-in으로 빛 지도를 곱함) — 조명 밖에서는 옅고, 들어올수록 짙어진다.
   그림은 모두 side.png(1881×836) 기준 x −1100~2581, y 560~940 범위. 만드는 스크립트는 tools/side-shadow-*.py */
(function () {
  const OFFS = [0, 120, 280, 480, 720, 1000, 1350, 1750, 2250];   // 차가 멈춘 자리에서 왼쪽으로 떨어진 거리(차 그림 px)
  const FORWARD_OFFS = [0, 120, 480, 1000, 1750, 2250];
  const TIRE_DY = 7;   // v372: 접지 그림자 아래로(차 그림 px)
  const W_KEY = .38, W_AMB = .28, W_TIRE = 1, POOL = .6;   // v343: 바닥 조명 .45 → .6   // v341: 타이어 접지(W_TIRE) — 차 밑 띠보다 짙어야 바퀴가 바닥을 누른 선이 보인다                     // 천장 조명 그림자·반사광 그림자 진하기, 바닥 조명 밝기
  const SX = -1100, SY = 560, SW = 3681, SH = 380, CAR_H = 836;
  const base = (typeof SCENE_PATH !== "undefined" ? SCENE_PATH : "assets/images/scenes/");
  const load = (f) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = base + f; });
  const ready = Promise.all(["side-shadow-key-frames.png", "side-shadow-ambient.png", "side-light-key.png", "side-light-ambient.png", "side-shadow-tire.png", "side-shadow-key-forward.png"].map(load));
  let IM = null;
  ready.then(([frames, amb, lightK, lightA, tire, forward]) => {
    if (![frames, amb, lightK, lightA, tire].every(Boolean)) return;
    IM = { frames, amb, lightK, lightA, tire, forward };
    scan();
  });

  function setup(fig) {
    if (fig._seroShadow) return;
    const cv = document.createElement("canvas");
    cv.className = "side-floor"; cv.setAttribute("aria-hidden", "true");
    fig.prepend(cv);
    // v375: 바닥 조명 웅덩이는 차 그림(.side-figure)의 마스크(폭 66~67%, 오른쪽에서 들어오는 차를 카드 뒤에서 가림) 밖에 따로 둔다 —
    //   한 캔버스에 있으면 조명이 마스크 경계에서 끊겨, 오른쪽 카드 세 장 뒤가 회색 상자처럼 어둡게 보였다(사용자)
    const pool = document.createElement("canvas");
    pool.className = "side-pool"; pool.setAttribute("aria-hidden", "true");
    fig.before(pool);
    const offK = document.createElement("canvas"), offA = document.createElement("canvas");
    const st = { fig, cv, pool, offK, offA, running: false };
    fig._seroShadow = st;
    fig.addEventListener("animationstart", () => run(st));
    draw(st, true); run(st);
  }
  function run(st) {
    if (st.running) return;
    st.running = true;
    st.fig.classList.add("is-moving");   // v382: 움직이는 동안은 바닥 그림자 꼬리를 자르지 않는다(aesthetic.css)
    const step = () => {
      draw(st, false);
      const busy = st.fig.isConnected && st.fig.getAnimations({ subtree: true }).some((a) => a.playState === "running" && a.animationName !== "sero-puck");
      if (busy) requestAnimationFrame(step); else { st.running = false; st.fig.classList.remove("is-moving"); if (st.fig.isConnected) draw(st, true); }
    };
    requestAnimationFrame(step);
  }
  function draw(st, hi = true) {
    const { fig, cv, pool, offK, offA } = st, car = fig.querySelector(".side-car");
    if (!IM || !car || !fig.offsetWidth) return;
    const fw = fig.offsetWidth, fh = fig.offsetHeight, s = car.offsetHeight / CAR_H;
    const top = car.offsetTop + SY * s, h = Math.max(1, fh - top);
    // v347: 움직이는 동안은 1배 해상도(프레임이 떨어지면 45°마다 같은 휠 무늬가 멈춰 보인다), 멈추면 레티나 해상도로 다시
    const dpr = hi ? Math.min(2, window.devicePixelRatio || 1) : 1;
    for (const c of [cv, pool, offK, offA]) { if (c.width !== Math.round(fw * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(fw * dpr); c.height = Math.round(h * dpr); } }
    cv.style.top = top + "px"; cv.style.height = h + "px";
    Object.assign(pool.style, { left: fig.offsetLeft + "px", top: fig.offsetTop + top + "px", width: fw + "px", height: h + "px" });
    // 지금 차 위치: 화면에 보이는 상자 − 멈춘 자리(레이아웃 위치). 기기가 통째로 축소돼 있어도 비율로 되돌린다
    const fr = fig.getBoundingClientRect(), k = fr.width / fw || 1;
    const dx = (car.getBoundingClientRect().left - fr.left) / k - car.offsetLeft;   // 그림 기준 이동(px, 왼쪽이 음수)
    const position = dx / s;
    const key = `${position.toFixed(1)}|${fw}|${h}|${dpr}|${pool.isConnected}`;
    if (st.last === key) return; st.last = key;
    const rest = { x: car.offsetLeft + SX * s, y: SY * s + car.offsetTop - top, w: SW * s, h: SH * s };
    const moved = { ...rest, x: rest.x + dx };
    const entering = position > 0 && IM.forward;
    const offsets = entering ? FORWARD_OFFS : OFFS;
    const frames = entering ? IM.forward : IM.frames;
    const distance = position > 0 && !IM.forward ? 0 : Math.abs(position);
    let index = offsets.findIndex((offset) => offset > distance) - 1;
    if (index < 0) index = offsets.length - 2;
    const fraction = Math.min(1, (distance - offsets[index]) / (offsets[index + 1] - offsets[index]));
    const dim = car.querySelector(".side-dim");
    if (dim) dim.style.opacity = (KEY_SHARE * Math.max(0, 1 - bodyLight(position) / LIGHT0)).toFixed(3);
    const frameHeight = frames.height / offsets.length;
    const put = (ctx, img, r, sy, sh) => sh ? ctx.drawImage(img, 0, sy, img.width, sh, r.x, r.y, r.w, r.h) : ctx.drawImage(img, r.x, r.y, r.w, r.h);
    // 천장 조명 그림자: 두 장 섞기 → 바닥 빛 세기 곱하기
    let c = offK.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, fw, h);
    const wk = window.__seroShadowKey ?? W_KEY, wa = window.__seroShadowAmb ?? W_AMB;   // 점검용 덮어쓰기
    c.globalAlpha = wk * (1 - fraction); put(c, frames, moved, index * frameHeight, frameHeight);
    c.globalAlpha = wk * fraction; put(c, frames, moved, (index + 1) * frameHeight, frameHeight);
    c.globalAlpha = 1; c.globalCompositeOperation = "destination-in"; put(c, IM.lightK, rest);
    // 반사광 그림자: 차와 한 몸 → 반사광 세기 곱하기
    c = offA.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, fw, h);
    c.globalAlpha = wa; put(c, IM.amb, moved);
    // v372: 접지 그림자를 카메라 쪽으로 TIRE_DY 내림 — 진한 줄이 타이어 바깥 옆면보다 안쪽(바닥선 3px 위)에 잡혀 타이어에 가려지고, 옆으로 번진 부분만 보여 "안쪽에 깔린" 인상이었다(사용자)
    c.globalAlpha = W_TIRE; put(c, IM.tire, { ...moved, y: moved.y + (window.__seroTireDy ?? TIRE_DY) * s });   // 타이어 접지: 차체를 빼고 타이어만으로 사방 빛을 가린 비율 — 바퀴 둘레에만 짧고 짙다
    c.globalAlpha = 1; c.globalCompositeOperation = "destination-in"; put(c, IM.lightA, rest);
    // 바닥: 조명 자리(고정) 위에 두 그림자
    c = cv.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(offK, 0, 0); c.drawImage(offA, 0, 0);
    const pc = pool.getContext("2d"); pc.setTransform(1, 0, 0, 1, 0, 0); pc.globalAlpha = 1; pc.clearRect(0, 0, pool.width, pool.height);
    pc.setTransform(dpr, 0, 0, dpr, 0, 0); pc.globalAlpha = POOL; put(pc, IM.lightK, rest);
  }
  // v343: 차 옆면이 받는 천장 조명(멈춘 자리 = 1). 조명 8×8점, 차 뒤쪽 절반(x 900~1822)의 평균
  const LQ = []; for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) LQ.push([1450 + 3300 * ((i + .5) / 8 - .5), 403 + 2000 * ((k + .5) / 8 - .5)]);
  const bodyLight = (position) => { let e = 0; for (let x = 900; x <= 1822; x += 61) for (const [qx, qz] of LQ) { const h = 1860, r2 = (x + position - qx) ** 2 + qz * qz + h * h; e += h / r2 ** 1.5; } return e; };
  const LIGHT0 = bodyLight(0), KEY_SHARE = .4;   // 차 밝기 중 천장 조명 몫
  function scan() { document.querySelectorAll("#content .side-figure").forEach(setup); }
  const content = document.querySelector("#content");
  if (content) new MutationObserver(() => { if (IM) scan(); }).observe(content, { childList: true, subtree: true });
  window.addEventListener("resize", () => document.querySelectorAll("#content .side-figure").forEach((f) => f._seroShadow && draw(f._seroShadow)));
  window.seroSideShadow = () => { scan(); document.querySelectorAll("#content .side-figure").forEach((f) => f._seroShadow && draw(f._seroShadow)); };
})();
