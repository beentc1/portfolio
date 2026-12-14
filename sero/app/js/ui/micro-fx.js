/* ================================================================
   마이크로 인터랙션 (v250) — 오픈소스 컴포넌트 아이디어를 세로에 옮긴 것 (sero2-lab에서 먼저 시험)
   ----------------------------------------------------------------
   React 컴포넌트를 그대로 쓰지 않고, 움직임만 바닐라 JS·CSS로 옮겼다. 라이브러리는 새로 받지 않았다.
     · 숫자 굴림        ← Magic UI Number Ticker      : 같은 화면에서 숫자가 바뀌면 자리마다 굴러서 바뀐다
     · AI 문구 등장     ← Aceternity Text Generate     : SERO AI 첫 줄이 단어 단위로 흐림에서 또렷해진다
     · 긴급 단계 쌓기   ← Magic UI Animated List · Aceternity Tracing Beam : 장면에 맞춰 지난 단계가 하나씩 쌓이고 진행선이 차오른다
     · 검색 안내 문구   ← Aceternity Placeholders and Vanish Input : 빈 검색창 안내가 예시 장소로 돌아가며 바뀐다
     · 스프링           ← Motion spring                : 선택 판이 살짝 지나쳤다 돌아와 멈춘다 (CSS linear()로 그린 스프링 곡선)
     · 아이콘 동작      ← lucide-animated              : css/mx-fx.css (이 파일은 아이콘에 이름표만 단다 — app.js icon())

   CODE INDEX
   01. SPRING             (스프링 곡선 → linear() 문자열)
   02. NUMBER TICKER      (그리기 전 숫자를 기억해 두었다가 바뀐 자리만 굴린다)
   03. AI TEXT            (SERO AI 첫 줄 단어 등장)
   04. EMERGENCY STEPS    (인식·정차에 맞춰 단계가 쌓인다)
   05. SEARCH HINTS       (검색 안내 문구 순환)
   06. INSTALL            (render 감싸기)
   ================================================================ */
(() => {
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.capture === "true";

  /* ── 01. SPRING ─────────────────────────────────────────────── */
  // 감쇠 진동 x(t) = 1 − e^(−ζωt)(cos ωd·t + ζω/ωd · sin ωd·t) 를 60칸으로 끊어 linear()로 — 브라우저 애니메이션 그대로 스프링이 된다
  function spring({ stiffness = 260, damping = 22, mass = 1 } = {}) {
    const w0 = Math.sqrt(stiffness / mass), zeta = damping / (2 * Math.sqrt(stiffness * mass)), wd = w0 * Math.sqrt(1 - zeta * zeta);
    const x = (t) => 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
    let end = 0.1; while (end < 4 && Math.abs(1 - x(end)) + Math.abs(x(end) - x(end - 0.016)) > 0.001) end += 0.016;
    const pts = Array.from({ length: 61 }, (_, i) => +x(end * i / 60).toFixed(4));
    pts[60] = 1;
    return { easing: `linear(${pts.join(", ")})`, duration: Math.round(end * 1000) };
  }
  window.SERO_SPRING = spring();                                   // 선택 판: 살짝 지나쳤다 돌아온다
  window.SERO_SPRING_SOFT = spring({ stiffness: 200, damping: 24 });

  /* ── 02. NUMBER TICKER ──────────────────────────────────────── */
  const NUM = "#content .setting-value, #content .change-row b, #content .comparison-value .number, #content .journey-metrics dd, #content .pay-total .number";
  const lead = (el) => [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent));
  function readNumbers() {
    const map = new Map();
    document.querySelectorAll(NUM).forEach((el, i) => { const t = lead(el); if (t) map.set(el.id || i, t.textContent.trim()); });
    return map;
  }
  // 바뀐 숫자: 오른쪽 끝을 맞춰 자리마다 비교하고, 달라진 자리만 0~9 띠를 옛 숫자 → 새 숫자로 굴린다 (올라가면 위로, 내려가면 아래로)
  function roll(el, was) {
    const node = lead(el); if (!node) return;
    const now = node.textContent.trim(); if (now === was) return;
    const up = parseFloat(now.replace(/[^\d.]/g, "")) >= parseFloat(was.replace(/[^\d.]/g, ""));
    const pad = Math.max(now.length, was.length), a = was.padStart(pad, " "), b = now.padStart(pad, " ");
    const box = document.createElement("span");
    box.className = "mx-tick";
    const cols = [];
    [...b].forEach((ch, k) => {
      if (k < pad - now.length) return;   // 자리 맞춤으로 앞에 붙인 칸만 건너뛴다 (글 속 띄어쓰기는 그대로)
      const from = a[k];
      if (!/\d/.test(ch) || from === ch) { box.append(ch); return; }
      const cell = document.createElement("span"), strip = document.createElement("span");
      cell.className = "mx-tick-cell"; strip.className = "mx-tick-strip";
      strip.textContent = [..."0123456789"].join("\n");   // 세로로 한 줄에 한 자리 (white-space: pre)
      cell.append(strip); box.append(cell);
      cols.push([strip, /\d/.test(from) ? +from : (up ? 0 : 9), +ch, k]);
    });
    node.replaceWith(box);
    const done = () => { if (box.isConnected) box.replaceWith(document.createTextNode(node.textContent)); };
    if (!cols.length) return done();
    let last;
    cols.forEach(([strip, f, t, k], i) => {
      last = strip.animate([{ transform: `translateY(${-f}lh)` }, { transform: `translateY(${-t}lh)` }], { duration: 560 + i * 60, easing: "cubic-bezier(.3,0,.2,1)", fill: "both" });
    });
    last.finished.then(done, done);
  }

  /* ── 03. AI TEXT ────────────────────────────────────────────── */
  let lastLine = "";
  let waitDetect = null;
  function revealAgent() {
    // v251: 긴급 화면에선 사고 차량을 인식한 뒤에 새 문구가 나타난다 (그 전엔 주행 문구가 그대로 보인다 — effects.css)
    const stage = document.querySelector(".stage-situation");
    if (stage && stage.dataset.detected !== "true") {
      if (!waitDetect) { waitDetect = new MutationObserver(() => { if (stage.dataset.detected === "true") { waitDetect.disconnect(); waitDetect = null; setTimeout(revealAgent, 240); } }); waitDetect.observe(stage, { attributes: true, attributeFilter: ["data-detected"] }); }
      return;
    }
    const line = document.querySelector("#agent-status .agent-message-primary");
    if (!line || line.dataset.mxRevealed === line.textContent) return;
    const text = line.textContent;
    if (text === lastLine || reduced()) { lastLine = text; line.dataset.mxRevealed = text; return; }
    lastLine = text;
    line.dataset.mxRevealed = text;
    line.replaceChildren(...text.split(/(\s+)/).map((w, i) => {
      if (/^\s+$/.test(w)) return document.createTextNode(w);
      const s = document.createElement("span");
      s.className = "mx-word"; s.textContent = w; s.style.setProperty("--i", i / 2);
      return s;
    }));
    line.closest(".agent-message")?.querySelector(".agent-message-secondary")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 200 + text.split(/\s+/).length * 70, fill: "backwards" });
  }

  /* ── 04. EMERGENCY STEPS ────────────────────────────────────── */
  // 지난 단계 셋은 장면에 맞춘다: 발견 = 인식 순간, 정차 = 제동이 끝날 때(1.8초 뒤), 알림 = 그 직후. 그 다음 '지금' 단계, 그 뒤 예정 단계
  let stepsFor = null;
  function stageSteps() {
    const stage = document.querySelector(".stage-situation"), list = stage?.querySelector(".emergency-steps");
    if (!list || list === stepsFor) return;
    stepsFor = list;
    const steps = [...list.children];
    if (reduced()) { steps.forEach((s) => s.classList.add("mx-in")); return; }
    list.classList.add("mx-staged");
    // v378: 네 단계 제목이 먼저 차례로 모두 나타나고(0.25초 간격), 그다음 지금 하는 단계에만 설명이 붙어 한 단계씩 나아간다(사용자).
    //   처음엔 모두 '다음' 상태로 깔고 → 안전하게 정차(지금) → 주변 확인 → 돌아갈 길 찾기 → 재출발 안내 → 모두 끝나면 '다시 출발' 상자
    const start = (quick) => {
      steps.forEach((st) => { st.classList.remove("done", "now", "alert"); st.classList.add("next"); const em = st.querySelector("em"); if (em) em.textContent = ""; });
      const gap = quick ? 60 : 250;
      steps.forEach((s, i) => setTimeout(() => s.classList.add("mx-in"), i * gap));
      const t0 = steps.length * gap + (quick ? 100 : 400);
      const advance = (i) => {   // i번째 단계를 지금으로, 앞 단계는 지난 단계로
        if (!list.isConnected) return;
        if (i > 0) tickHalt(i - 1);
        list.classList.toggle("all-done", i >= steps.length);
        steps.forEach((st, k) => {
          st.classList.toggle("done", k < i); st.classList.toggle("now", k === i); st.classList.toggle("alert", k === i); st.classList.toggle("next", k > i);
          if (i >= steps.length && k === steps.length - 1) { st.querySelector("strong").textContent = "재출발 준비 완료"; const sp = st.querySelector("div > span"); if (sp) { sp.textContent = "옆 차로로 돌아서 다시 출발할 수 있어요."; if (!reduced()) sp.replaceChildren(...[...sp.textContent].map((ch, n) => { const c = document.createElement("span"); c.className = "mx-ch"; c.textContent = ch; c.style.setProperty("--i", n); return c; })); } }
          const em = st.querySelector("em") || (st.insertAdjacentHTML("beforeend", "<em></em>"), st.querySelector("em"));
          if (k === i) {
            em.textContent = "지금";
            // v388: 설명은 빈자리에 왼쪽부터 한 글자씩 흐릿함 → 또렷하게
            const sp = st.querySelector("div > span");
            if (sp && !sp.dataset.revealed && !reduced()) { sp.dataset.revealed = "1"; sp.replaceChildren(...[...sp.textContent].map((ch, n) => { const c = document.createElement("span"); c.className = "mx-ch"; c.textContent = ch; c.style.setProperty("--i", n); return c; })); }
          }
          else if (k < i && (em.textContent === "지금" || !em.textContent)) em.textContent = later(JOURNEY.brake, Math.min(k, JOURNEY.stopMinutes));
          else if (k > i) em.textContent = "";
        });
      };
      const plan = [0, 3000, 6500, 10000, 12000];   // 단계 진행은 늘 같은 속도(바로 들어와도) — 빠르게는 제목이 깔리는 것만
      plan.forEach((t, i) => setTimeout(() => { advance(i); if (i === steps.length) resumeBox(); }, t0 + t));
    };
    const opened = performance.now();
    let started = false;   // v378: 관찰자와 첫 프레임이 둘 다 시작시키지 않게(두 번 돌면 마지막에 앞 단계로 되돌아갔다)
    const go = () => { if (!started && stage.dataset.detected === "true") { started = true; watch.disconnect(); start(performance.now() - opened < 250 && window.SERO_DEVICE !== "phone");   /* 휴대폰은 인식 순간에 열리므로 차와 같은 시간표로 */ } };
    const watch = new MutationObserver(go);
    watch.observe(stage, { attributes: true, attributeFilter: ["data-detected"] });
    requestAnimationFrame(go);
  }

  // LAB: 재출발 준비가 끝나면 카드 아래에 '다시 출발' 상자가 올라온다 (자동으로 떠나지 않고 손님이 누른다)
  function resumeBox() {
    const body = document.querySelector(".stage-situation .halt-body");
    if (!body || body.querySelector(".resume-box")) return;
    // 상자로 한 번 더 감싸지 않고, 상담원 연결 위에 주 버튼 하나만
    body.querySelector(".halt-help")?.insertAdjacentHTML("beforebegin", `<div class="resume-box"><button class="btn primary" data-action="resume-ride">다시 출발하기</button></div>`);
    // v288: '기다려 주세요'와 '다시 출발하기'가 함께 보이지 않게 — 지침 띠·AI 문구를 재출발 가능 상태로 같이 바꾼다
    const stage = document.querySelector(".stage-situation"); if (stage) stage.dataset.resumeReady = "true";
    const warn = stage?.querySelector(".halt-warning");
    if (warn) { warn.querySelector("strong").textContent = "안전이 확인돼 다시 출발할 수 있어요."; const sp = warn.querySelector("span"); if (sp) sp.textContent = "출발 전까지 벨트를 매고 있어 주세요."; }
    const am = document.querySelector("#agent-status .agent-message-primary"), as = document.querySelector("#agent-status .agent-message-secondary");
    if (am) am.textContent = "주변 안전을 확인했어요.";
    if (as) as.textContent = "다시 출발하기를 누르면 출발해요.";
  }

  /* ── 04b. 주행 중 살아 있는 숫자 (LAB) ───────────────────────── */
  // 안내 박스의 남은 거리가 줄어들고(숫자 굴림), 진행 막대와 남은 거리가 조금씩 나아간다
  let liveTimer = 0, liveDist = null, liveP = 0;
  // 굴러가는 중인 칸의 글은 0~9 띠라서 이전 값으로 읽으면 안 된다 — 마지막으로 넣은 값을 따로 적어 둔다
  const setLive = (el, text, rolling) => { const was = el.dataset.live; el.dataset.live = text; if (was === text && rolling) return; el.textContent = text; if (rolling && was) roll(el, was); };
  function liveDrive() {
    clearInterval(liveTimer);
    const stage = document.querySelector(".stage-driving, .stage-environment");   // v293: 차량 환경 화면의 여정 카드도 같은 숫자로
    if (!stage || reduced()) return;
    ({ dist: liveDist, p: liveP } = liveRoute());
    const paint = () => {   // 다시 그려진 화면에도 지금 값을 바로 넣는다
      const span = stage.querySelector(".nav-box .nav-dist"), bar = stage.querySelector(".drive-progress"), left = bar?.querySelector(".dp-labels b");
      if (span) setLive(span, `${liveDist}m`);
      bar?.style.setProperty("--p", liveP.toFixed(4));
      if (left) setLive(left, Math.max(0.1, trip.distance * (1 - liveP)).toFixed(1) + "km");
    };
    paint();
    let dist = liveDist, p = liveP;
    liveTimer = setInterval(() => {
      if (!stage.isConnected) return clearInterval(liveTimer);
      const span = stage.querySelector(".nav-box .nav-dist"), bar = stage.querySelector(".drive-progress"), left = bar?.querySelector(".dp-labels b");
      if (!span && !bar) return;
      ({ dist, p } = liveRoute()); liveDist = dist; liveP = p;   // v288: 휴대폰과 같은 시계
      if (span) setLive(span, `${dist}m`, true);
      bar?.style.setProperty("--p", p.toFixed(4));
      if (left) setLive(left, Math.max(0.1, trip.distance * (1 - p)).toFixed(1) + "km", true);
    }, 1500);
  }

  /* ── 04c. 출발 — 차가 앞으로 나간다 (LAB) ────────────────────── */
  // 탑승 화면에서 후진으로 들어왔던 차가, 출발하기를 누르면 바퀴를 굴리며 왼쪽(앞)으로 나가고 그다음 주행 화면으로 넘어간다
  document.addEventListener("click", (e) => {
    const btn = e.target.closest('[data-action="start-ride"]'), car = document.querySelector("#content .side-figure");
    if (!btn || !car || btn.dataset.mxGo === "true" || reduced()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    btn.dataset.mxGo = "true";
    car.classList.remove("is-arriving");
    car.classList.add("is-leaving");
    setTimeout(() => { btn.click(); }, 950);
  }, true);

  /* ── 05. SEARCH HINTS ───────────────────────────────────────── */
  const HINTS = ["장소나 주소 검색", "백운호수", "집", "의왕역", "근처 카페"];
  let hintTimer = 0;
  function cycleHints() {
    return;   // v327: 안내 문구는 "장소, 주소 검색" 하나로 고정(사용자)
    const input = document.querySelector("#destination-search");
    clearInterval(hintTimer);
    if (!input || reduced() || /들를까요/.test(input.placeholder)) return;
    let k = 0;
    hintTimer = setInterval(() => {
      if (!input.isConnected) return clearInterval(hintTimer);
      if (input.value || document.activeElement === input) return;
      input.classList.add("mx-hint-out");
      setTimeout(() => { k = (k + 1) % HINTS.length; input.placeholder = HINTS[k]; input.classList.remove("mx-hint-out"); input.classList.add("mx-hint-in"); setTimeout(() => input.classList.remove("mx-hint-in"), 400); }, 260);
    }, 2600);
  }

  /* ── 05b. REVEAL ────────────────────────────────────────────── */
  // 없던 조각이 새로 생길 때만 자리를 벌리며 나타난다 (같은 화면을 다시 그릴 때는 가만히)
  const shown = {};
  function revealNew() {
    for (const sel of [".edit-col .proposal-island", ".fin-exit"]) {
      const el = document.querySelector("#content " + sel), on = !!el && el.offsetHeight > 0;
      if (on && shown[sel] === false && !reduced()) {
        const h = el.offsetHeight, gap = parseFloat(getComputedStyle(el.parentElement).rowGap) || 0, cs = getComputedStyle(el);
        el.style.overflow = "hidden";
        el.animate([{ height: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, marginTop: -gap + "px", opacity: 0 }, { opacity: 0, offset: 0.35 }, { height: h + "px", minHeight: 0, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginTop: cs.marginTop, opacity: 1 }], { duration: 560, easing: "cubic-bezier(.3,0,.2,1)" }).finished.catch(() => {}).finally(() => { el.style.overflow = ""; });
      }
      shown[sel] = on;
    }
  }
  document.addEventListener("input", (e) => { if (e.target.id === "destination-search") shown[".edit-col .proposal-island"] = false; });

  /* ── 06. INSTALL ────────────────────────────────────────────── */
  window.installSeroMicro = function() {
    if (typeof render !== "function" || window.__seroMicro) return;
    window.__seroMicro = true;
    const core = render;
    render = function(...args) {
      const screen = typeof current !== "undefined" ? current : null, nums = reduced() ? null : readNumbers();
      const result = core.apply(this, args);
      if (nums && screen === current) document.querySelectorAll(NUM).forEach((el, i) => { const was = nums.get(el.id || i); if (was) roll(el, was); });
      after();
      return result;
    };
    const after = () => { revealNew(); revealAgent(); stageSteps(); if (document.querySelector(".stage-driving, .stage-environment") ? !liveTimer || !document.querySelector(":is(.stage-driving, .stage-environment) .drive-progress")?.dataset.mxLive : false) { liveDrive(); const b = document.querySelector(":is(.stage-driving, .stage-environment) .drive-progress"); if (b) b.dataset.mxLive = "1"; } if (document.querySelector("#destination-search") && !hintTimer) cycleHints(); if (!document.querySelector("#destination-search")) { clearInterval(hintTimer); hintTimer = 0; } };
    // AI 문구는 화면을 다시 그리지 않고도 바뀐다(companion.js) — 바뀔 때마다 단어 등장
    const agent = document.querySelector("#agent-status");
    if (agent) new MutationObserver(() => requestAnimationFrame(revealAgent)).observe(agent, { childList: true, subtree: true, characterData: true });
    after();
  };
})();

/* v385: 음악 위젯 곡 바뀜 — 표지는 이전 표지를 위에 얹어 디졸브로 걷고, 곡·가수는 AI 문구와 같은 글자 리빌(.mx-word) */
(function () {
  let last = null, lastStyle = "";
  const reveal = (el) => {
    const text = el.textContent; if (!text) return;
    el.replaceChildren(...text.split(/(\s+)/).map((w, i) => {
      if (/^\s+$/.test(w)) return document.createTextNode(w);
      const s = document.createElement("span"); s.className = "mx-word"; s.textContent = w; s.style.setProperty("--i", i / 2); return s;
    }));
  };
  const check = () => {
    const card = document.querySelector("#content .drive-music[data-track]");
    if (!card) return;
    const id = card.dataset.track, art = card.querySelector(".dm-art");
    if (last && id !== last && !card.dataset.swapped) {
      card.dataset.swapped = "true";
      if (lastStyle && art && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const old = document.createElement("span"); old.className = "music-cover dm-art dm-art-old"; old.setAttribute("aria-hidden", "true"); old.style.cssText = lastStyle;
        art.after(old); old.addEventListener("animationend", () => old.remove());
        card.querySelectorAll(".dm-copy b, .dm-copy span").forEach(reveal);
      }
    }
    last = id; if (art) lastStyle = art.getAttribute("style") || "";
  };
  const content = document.querySelector("#content");
  if (content) new MutationObserver(check).observe(content, { childList: true, subtree: true });
})();

