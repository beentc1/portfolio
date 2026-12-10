/* ================================================================
   SERO 모바일 — 휴대폰 전용 동작 (화면은 mobile-views.js, 앱 동작은 차와 같은 sero2-lab)
   ----------------------------------------------------------------
   01. FRAME    : 데스크톱에선 가운데 휴대폰 틀, 좁은 화면·?embed면 화면 전체
   02. SOUND    : 음악은 차 스피커에서 — 휴대폰은 켜고 끄는 표시만
   03. TOP      : 지도 위 상단 — 도움 요청
   04. SHEET    : 바텀 시트 끌기(peek ↔ full) · 늘 보이는 높이 재기
   05. SLIDE    : 밀어서 실행 (출발 · 다시 출발 · 문 열기)
   06. LIVE     : 주행 중 줄어드는 거리·진행 · 긴급 단계 옮겨 적기
   07. CABIN    : 가로 슬라이더(좌석·조명)
   08. PLACES   : 검색 결과 줄 · 비교로 넘어가기
   09. CONNECT  : 처음 열면 차와 연결하는 화면
   ================================================================ */
window.installSeroMobile = function() {
  const html = document.documentElement, params = new URLSearchParams(location.search), ui = window.seroMobileUI;
  const device = document.querySelector("#device"), content = document.querySelector("#content");
  const $ = (sel, root = content) => root.querySelector(sel);

  /* ── 01. FRAME ───────────────────────────────────────────────── */
  if (params.has("embed")) html.classList.add("embed");
  const fit = () => html.classList.toggle("full", params.has("embed") || innerWidth <= 520 || innerHeight < 760);
  addEventListener("resize", fit); fit();

  /* ── 02. SOUND ───────────────────────────────────────────────── */
  pauseMusic = function() { musicSession++; music = false; };
  playMusic = async function() { musicSession++; music = true; musicSelected = true; };

  /* ── 03. TOP ─────────────────────────────────────────────────── */
  // v305: 로고와 'SERO 042 연결됨' 표시는 뺐다 — 도움 요청만
  const right = document.querySelector(".status-right");
  right.insertAdjacentHTML("afterbegin", `<button class="m-help" data-action="support" aria-pressed="false" aria-label="도움 요청">${icon("support")}</button>`);
  const help = right.querySelector(".m-help");

  /* ── 03b. iOS STATUS BAR ─────────────────────────────────────── */
  // v33: 아이폰 상태 표시줄 — 시계는 서비스 시계(clockNow)와 같다. 실제 휴대폰으로 열면 진짜 표시줄이 있으니 숨긴다(CSS)
  document.querySelector("#viewport").insertAdjacentHTML("beforeend", `<div class="ios-bar" aria-hidden="true"><b data-ios-clock>${clockNow()}</b><span>` +
    `<svg width="19" height="12" viewBox="0 0 19 12"><rect x="0" y="8" width="3.2" height="4" rx="1"/><rect x="5.2" y="5.4" width="3.2" height="6.6" rx="1"/><rect x="10.4" y="2.7" width="3.2" height="9.3" rx="1"/><rect x="15.6" y="0" width="3.2" height="12" rx="1"/></svg><i>5G</i>` +
    `<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".38"/><path d="M25 4.3v4.4c.9-.35 1.5-1.2 1.5-2.2S25.900 4.650 25 4.300z" opacity=".45"/><rect x="2" y="2" width="17" height="9" rx="2.5"/></svg></span></div>`);

  /* ── 04. SHEET ───────────────────────────────────────────────── */
  // 늘 보이는 높이(peek) = 손잡이 + main. 지도는 그 위쪽만 쓰고, SERO AI 캡슐은 시트 바로 위에 뜬다
  function measure() {
    const bs = $(".m-bs"), fixed = bs?.matches(".m-places, .m-compare, .m-env, .m-after");
    if (!bs || fixed) { device.dataset.mSnap = bs?.matches(".m-after") ? "full" : "peek"; return; }
    const peek = Math.max(200, Math.min(device.clientHeight - 150, $(".m-bs-grab", bs).offsetHeight + $(".m-bs-main", bs).offsetHeight));
    device.style.setProperty("--m-peek", peek + "px");
    device.dataset.mSnap = bs.dataset.snap;
  }
  function snap(to) { ui.snap = to; const bs = $(".m-bs"); if (!bs) return; bs.dataset.snap = to; if (to === "peek") bs.scrollTop = 0; device.dataset.mSnap = to; }
  let drag = null;
  content.addEventListener("pointerdown", (e) => {
    const bs = e.target.closest(".m-bs");
    if (!bs || bs.matches(".m-places, .m-compare, .m-env, .m-after, .m-pin") || e.target.closest(".m-slide, .m-vs, input")) return;
    if (bs.dataset.snap === "full" && bs.scrollTop > 0 && !e.target.closest("[data-m-grab]")) return;   // 끌어올린 채 내용 스크롤 중
    drag = { bs, y: e.clientY, base: bs.dataset.snap === "full" ? 0 : bs.offsetHeight - parseFloat(getComputedStyle(device).getPropertyValue("--m-peek")), moved: false };
  });
  addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) < 8) return;
    if (!drag.moved) { drag.moved = true; drag.bs.classList.add("dragging"); }
    const max = drag.bs.offsetHeight - parseFloat(getComputedStyle(device).getPropertyValue("--m-peek"));
    drag.at = Math.max(0, Math.min(max, drag.base + dy)); drag.max = max;
    drag.bs.style.transform = `translateY(${drag.at}px)`;
  });
  addEventListener("pointerup", () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) return;
    d.bs.classList.remove("dragging"); d.bs.style.transform = "";
    snap(d.at < d.max / 2 ? "full" : "peek");
    const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };   // 끌고 뗀 자리의 버튼이 눌리지 않게 (바로 뒤따르는 클릭 하나만)
    addEventListener("click", eat, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", eat, true), 60);
  });
  content.addEventListener("click", (e) => { if (e.target.closest("[data-m-grab]") && !e.target.closest(".m-pin")) snap(ui.snap === "full" ? "peek" : "full"); });

  /* ── 05. SLIDE ───────────────────────────────────────────────── */
  // 손잡이를 85% 넘게 밀면 실행 — 안에 숨긴 원본 버튼을 눌러 원본 동작(그리고 차와의 연결)을 그대로 탄다
  let sl = null;
  // 시간표는 디스플레이와 같다: 출발은 차가 빠져나가는 0.95초 동안 손잡이도 같은 곡선으로 빠져나간 뒤 넘어가고,
  // 나머지는 밀기가 끝나는 0.26초 뒤 — 그 순간 디스플레이에도 알려(remote-bridge seroFx) 두 화면이 같이 시작한다
  const LEAD = { "start-ride": 950 };
  const fire = (box, remote) => {
    if (!box || box.classList.contains("done")) return;
    const real = box.querySelector(".m-slide-real"), action = real.dataset.action, lead = LEAD[action];
    box.classList.add("done"); box.style.setProperty("--x", box.clientWidth - 60 + "px");
    const go = () => { if (!real.isConnected) return; if (action === "start-ride" && journeyPhase !== "boarding") return; real.click(); };
    if (lead) {
      if (!remote) window.seroFx?.(action);
      requestAnimationFrame(() => box.classList.add("leaving"));
      setTimeout(go, lead);
    } else if (remote) go();
    else setTimeout(() => { window.seroFx?.(action); go(); }, 260);
  };
  // 디스플레이에서 시작한 동작: 같은 손잡이를 밀어 둔 모습으로 맞추고 같은 시간표로 실행한다
  addEventListener("sero-fx", (e) => fire($(`[data-m-slide]:has(.m-slide-real[data-action="${e.detail}"])`), true));
  content.addEventListener("pointerdown", (e) => {
    const box = e.target.closest("[data-m-slide]");
    if (!box || box.classList.contains("done")) return;
    sl = { box, x: e.clientX, max: box.clientWidth - 60 }; box.classList.add("dragging");
  });
  addEventListener("pointermove", (e) => { if (!sl) return; sl.at = Math.max(0, Math.min(sl.max, e.clientX - sl.x)); sl.box.style.setProperty("--x", sl.at + "px"); });
  addEventListener("pointerup", () => {
    if (!sl) return;
    const s = sl; sl = null; s.box.classList.remove("dragging");
    if ((s.at || 0) > s.max * 0.85) fire(s.box); else s.box.style.setProperty("--x", "0px");
  });
  content.addEventListener("keydown", (e) => { const k = e.target.closest?.(".m-slide-knob"); if (k && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); fire(k.closest("[data-m-slide]")); } });

  /* ── 06. LIVE ────────────────────────────────────────────────── */
  // 주행: 다음 안내까지 거리가 줄고 진행 막대가 나아간다 (다시 그리지 않고 그 자리만)
  const live = { dist: null, p: null, key: "" };
  function paintLive() {
    if (journeyPhase !== "moving") return;
    const r = routeDetails(), k = trip.id + "|" + (trip.stopoverId || "");
    live.key = k; ({ dist: live.dist, p: live.p } = liveRoute());   // v288: 차와 같은 시계
    const d = $("[data-m-dist]"), pr = $("[data-m-prog]"), left = $("[data-m-left]");
    if (d) d.textContent = `${live.dist}m 앞 ${r.nextTurn}`;
    pr?.style.setProperty("--p", live.p.toFixed(4));
    if (left) left.textContent = Math.max(0.1, trip.distance * (1 - live.p)).toFixed(1) + "km";
  }
  setInterval(() => {
    if (journeyPhase !== "moving") return;
    paintLive();
  }, 1500);
  // 긴급: 원본 단계 목록(시트 아래쪽, 원본 코드가 시간에 맞춰 쌓는다)의 진행을 읽어 위쪽 요약(지금 단계·점·다시 출발)에 옮긴다
  function paintHalt() {
    const st = $(".stage-situation"); if (!st) return;
    // v41: 차와 이어져 있으면 차가 보낸 단계 진행을 그대로 쓴다 — 휴대폰 자체 단계는 차가 사고를 인식했다고 알린 뒤에야 시작해 몇 초씩 늦었다
    const car = window.seroCarHalt && Date.now() - window.seroCarHalt.at < 4000 ? window.seroCarHalt : null;
    const local = [...st.querySelectorAll(".emergency-steps .route-step")].map((s) => ({ shown: !s.closest(".mx-staged") || s.classList.contains("mx-in"), now: s.classList.contains("now"), done: s.classList.contains("done"), title: s.querySelector("strong")?.textContent || "", sub: s.querySelector("div > span")?.textContent || "", meta: s.querySelector("em")?.textContent || "" }));
    const steps = car ? car.steps : local, on = car ? car.detected : st.dataset.detected === "true", ready = car ? car.ready : !!st.querySelector(".resume-box");
    const now = steps.find((s) => s.now && s.shown) || [...steps].reverse().find((s) => s.shown);
    // v94: 차 화면 단계 카드와 완전히 같게(사용자) — 차가 보낸 단계를 그대로: 아직 안 나타난 단계는 자리만, 지난 단계 G600 + 설명 + 시각,
    //   지금 단계 G900 + 설명 + 빨간 "지금", 다음 단계는 제목만. 끝나면 마지막 단계가 "재출발 준비 완료"로 바뀌고 다시 출발하기 버튼이 상담원 연결 옆에
    const list = $("[data-m-steps]");
    if (list) {
      const rows = steps.map((s) => ({ k: !s.shown ? "wait" : s.done ? "done" : s.now ? "now" : "next", title: s.title, sub: s.sub, meta: s.meta || "" }));
      const key = JSON.stringify(rows);
      if (list.dataset.k !== key) {
        const was = list.querySelector(".m-hstep-now .m-hstep-title")?.textContent;
        list.dataset.k = key;
        list.innerHTML = rows.map((r) => `<li class="m-jt-row m-hstep m-hstep-${r.k}"><i aria-hidden="true"></i><b class="m-hstep-title">${escapeHTML(r.title)}</b><span class="m-hstep-time">${escapeHTML(r.meta)}</span>${r.k === "done" || r.k === "now" ? `<span class="m-hstep-sub">${escapeHTML(r.sub)}</span>` : ""}</li>`).join("");
        const nowSub = list.querySelector(".m-hstep-now .m-hstep-sub"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (nowSub && !calm && was !== list.querySelector(".m-hstep-now .m-hstep-title")?.textContent) {
          const t = nowSub.textContent; nowSub.replaceChildren(...[...t].map((ch, n) => { const c = document.createElement("span"); c.className = "mx-ch"; c.textContent = ch; c.style.setProperty("--i", n); return c; }));
        }
        requestAnimationFrame(measure);
      }
    }
    // AI 말풍선도 차와 같은 문구
    const pill = document.querySelector("#agent-status .agent-message-primary");   // $는 #content 안만 찾는다
    if (car && car.ai && pill && pill.textContent !== car.ai) pill.textContent = car.ai;
    $(".m-halt")?.classList.toggle("ready", ready);
    // 안내 한 줄 = 차 장면의 지침 문구(재출발 가능하면 차와 같이 바뀐다)
    const sub = $("[data-m-halt-sub]"), warn = (car && car.warn) || (ready ? "안전이 확인돼 다시 출발할 수 있어요." : "문을 열지 말고 벨트를 맨 채 기다려 주세요.");
    if (sub && sub.textContent !== warn) sub.textContent = warn;
    const acts = $("[data-m-halt-acts]");
    if (acts && ready && !acts.querySelector('[data-action="resume-ride"]')) {
      acts.classList.add("two");
      acts.insertAdjacentHTML("beforeend", `<button class="btn primary" data-action="resume-ride">다시 출발하기</button>`);
      requestAnimationFrame(measure);
    }
  }
  setInterval(paintHalt, 400);
  // 차가 없을 때 긴급 화면의 사고 차량 인식을 대신 켠다(차에선 주행 장면이 켠다)
  let senseFor = null;
  new MutationObserver(() => {
    const st = document.querySelector(".stage-situation");
    if (!st || st === senseFor) return;
    senseFor = st;
    // v305: 차와 연결돼 있으면 차가 인식한 순간에 이 화면이 열린다(remote-bridge) — 바로 긴급 표시
    const mark = () => { if (st.isConnected && st.dataset.detected !== "true") st.dataset.detected = "true"; };
    if (window.seroLinked?.()) mark(); else setTimeout(mark, 1400);
  }).observe(content, { childList: true });

  /* ── 07. CABIN ───────────────────────────────────────────────── */
  // 가로 슬라이더: 누른 자리로 튀지 않고 끈 만큼만 움직인다(1:1). 끄는 동안 값·실내 그림이 바로 바뀌고(차에는 연결 코드가 짧은 주기로 보낸다), 손을 떼면 다시 그린다
  let hs = null;
  const manualSet = () => { preset = "직접 설정"; presetKind = "manual"; };
  const setHs = (el, ratio) => {
    const max = +el.dataset.max, v = Math.round(Math.max(0, Math.min(1, ratio)) * max);
    if (el.dataset.mHs === "seat") seatValue = v; else lightValue = v;
    manualSet();
    el.style.setProperty("--v", Math.max(0, Math.min(1, ratio)).toFixed(4)); el.setAttribute("aria-valuenow", v);
    el.querySelectorAll("[data-m-hs-value]").forEach((n) => n.textContent = v);
    $(".generated-cabin")?.style.setProperty("--light", lightValue / 100);
  };
  content.addEventListener("pointerdown", (e) => {
    const el = e.target.closest("[data-m-hs]");
    if (el) { hs = { el, x: e.clientX, base: +getComputedStyle(el).getPropertyValue("--v"), w: el.clientWidth }; el.classList.add("dragging"); }
  });
  addEventListener("pointermove", (e) => {
    if (hs) setHs(hs.el, hs.base + (e.clientX - hs.x) / hs.w);
  });
  addEventListener("pointerup", () => { if (hs) { hs.el.classList.remove("dragging"); hs = null; render(); } });
  content.addEventListener("keydown", (e) => {
    const el = e.target.closest?.("[data-m-hs]"), d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!d || !el) return; e.preventDefault();
    setHs(el, (+el.getAttribute("aria-valuenow") + d) / +el.dataset.max);
  });

  /* ── 08. PLACES ──────────────────────────────────────────────── */
  // 원본 클릭 처리보다 먼저(캡처): 장소를 누르면 비교로 넘어간다고 표시 → 원본이 그 장소를 고르고 다시 그린다
  document.addEventListener("click", (e) => {
    if (e.target.closest("#destination-results [data-destination], .place-presets [data-place]:not(:disabled)")) ui.picked = true;
    if (e.target.closest("[data-m-close]")) { ui.picked = false; selectionConfirmed = false; render(); }
  }, true);
  // 검색: 원본이 검색어를 받은 뒤 결과 줄을 휴대폰용 줄로 다시 채운다
  document.addEventListener("input", (e) => { if (e.target.id === "destination-search") { ui.picked = false; const list = $("#destination-results"); if (list) list.innerHTML = window.seroMobileResults(); } });
  document.addEventListener("toggle", (e) => { if (e.target.matches?.(".m-detail")) ui.payOpen = e.target.open; }, true);

  /* ── 11. TRANSITIONS ─────────────────────────────────────────── */
  // 원본 전환(motion.js)은 차 화면 배치(왼쪽 무대·오른쪽 카드)에 맞춘 안무라 휴대폰에선 끄고, 휴대폰 전환을 쓴다:
  //   push / pop : 목적지·차량 환경으로 들어갈 땐 새 화면이 오른쪽에서 밀려 들어오고, 나올 땐 반대로
  //   swap       : 여정 단계가 바뀔 때(출발·긴급·다시 출발·도착)와 비교 열고 닫기 — 지도는 그대로, 시트가 새 높이로 늘거나 줄며 내용이 바뀐다
  const realVT = Document.prototype.startViewTransition, still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const HOME = new Set(["verify", "start", "driving", "situation", "arrival"]);
  const names = (kind) => {   // 따로 움직일 조각에 이름을 붙인다 — swap은 시트·AI 캡슐·상단을, push/pop은 화면 한 장으로
    const swap = kind === "swap";
    for (const [sel, name] of [[".m-bs", "m-sheet"], ["#agent-status", "sero-agent"], [".status", "sero-status"]]) { const el = document.querySelector(sel); if (el) el.style.viewTransitionName = swap ? name : "none"; }
  };
  function transition(kind, update) {
    if (!realVT || still() || document.hidden) return update();
    names(kind);
    html.dataset.mt = kind;
    const t = realVT.call(document, () => { update(); names(kind); });
    t.finished.finally(() => { if (html.dataset.mt === kind) delete html.dataset.mt; names("none"); });
  }
  const motionGo = go;
  go = function(screen, ...rest) {
    const from = current, self = this;
    // 원본 전환을 끈 채로 원본 go를 부른다(화면 결정·포커스는 원본 그대로)
    const run = () => { document.startViewTransition = undefined; try { return motionGo.call(self, screen, ...rest); } finally { delete document.startViewTransition; } };
    if (rest[0]?.fromHash || screen === from) return run();
    const kind = HOME.has(from) && !HOME.has(screen) ? "push" : !HOME.has(from) && HOME.has(screen) ? "pop" : "swap";
    transition(kind, run);
  };
  // 같은 화면 안에서 시트가 바뀌는 것(목적지 고르기 → 비교, 다른 장소 보기 → 목록)도 swap으로
  const sheetKind = () => current === "edit" && ui.picked && hasEditSelection() && selectedDestination !== trip.id ? "compare" : current;
  let lastKind = sheetKind(), inTransition = false;

  /* ── RENDER HOOK ─────────────────────────────────────────────── */
  let lastScreen = current, lastPhase = journeyPhase;
  const core = render;
  render = function(...args) {
    const kind = sheetKind();
    if (current === lastScreen && kind !== lastKind && !inTransition && realVT && !still()) {
      lastKind = kind; inTransition = true;
      transition("swap", () => { inTransition = false; render.apply(this, args); });
      return;
    }
    lastKind = kind;
    if (current !== lastScreen) ui.picked = false;
    if (journeyPhase !== lastPhase || current !== lastScreen) ui.snap = "peek";   // 단계·화면이 바뀌면 시트는 내려온 채로 시작
    lastScreen = current; lastPhase = journeyPhase;
    const r = core.apply(this, args);
    content.querySelectorAll("[data-m-lost]").forEach((b) => b.disabled = false);   // 이용 종료 뒤에도 누를 수 있다(원본은 종료 뒤 버튼을 잠근다)
    help.setAttribute("aria-pressed", String(supportRequested));
    document.querySelector("[data-ios-clock]").textContent = clockNow();
    measure(); paintLive(); paintHalt();
    return r;
  };

  /* ── 09. CONNECT ─────────────────────────────────────────────── */
  if (!params.has("skip")) {
    device.insertAdjacentHTML("beforeend", `<section class="m-connect" aria-live="polite"><div class="m-connect-car"><img src="assets/images/scenes/side.png" alt="예약한 SERO 차량"></div>` +
      `<div class="m-connect-copy"><span class="m-connect-dot"><i></i></span><strong>SERO 042</strong><p>예약한 차를 찾고 있어요.</p></div><button class="btn outline" data-m-demo hidden>차 없이 둘러보기</button></section>`);
    const box = device.querySelector(".m-connect"), close = () => { box.classList.add("out"); setTimeout(() => box.remove(), 600); };
    const check = setInterval(() => {
      if (!box.isConnected) return clearInterval(check);
      if (!window.seroLinked?.()) return;
      clearInterval(check);
      box.classList.add("done"); box.querySelector("p").textContent = "연결됐어요.";
      box.querySelector(".m-connect-dot").innerHTML = icon("check");
      setTimeout(close, 1300);
    }, 250);
    setTimeout(() => { const b = box.querySelector("[data-m-demo]"); if (b && !box.classList.contains("done")) { b.hidden = false; box.querySelector("p").textContent = "가까이에 차가 없어요."; } }, 2800);
    box.addEventListener("click", (e) => { if (e.target.closest("[data-m-demo]")) close(); });
  }

  render();
};
