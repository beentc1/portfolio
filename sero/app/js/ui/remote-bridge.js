/* ================================================================
   LAB — 차 ↔ 휴대폰 상태 맞추기 (sero2-lab 차 화면 · sero-mobile 휴대폰이 같은 파일을 쓴다)
   ----------------------------------------------------------------
   두 기기 모두 같은 앱(app.js·templates.js…)을 돌리고, 여정 상태만 BroadcastChannel("sero-remote")로 맞춘다.
   화면(current)은 기기마다 따로 — 휴대폰에서 환경 탭을 봐도 차 화면은 그대로 있다.
     · 한쪽에서 바뀌면(누르기·끌기) 상태를 보낸다
     · 받은 쪽은 화면에 그 버튼이 있으면 눌러서 원래 동작(출발하는 차·결제 체크·문 열림)을 그대로 돌리고, 없으면 값을 바로 넣는다
     · 휴대폰에서 바꾼 것은 차 화면에 "휴대폰에서 …" 알림으로 알려 준다
   window.SERO_DEVICE = "phone"이면 휴대폰(sero-mobile이 정한다), 아니면 차.
   같은 주소(origin)의 페이지끼리만 통한다 — 데모에선 sero-claude 폴더를 한 서버로 띄운다.

   CODE INDEX
   01. SNAPSHOT     (맞출 상태)
   02. APPLY        (받은 상태를 이 앱에 넣는다)
   03. NOTE         (차 화면 알림 문구)
   04. CHANNEL      (보내기·받기·연결 확인)
   ================================================================ */
(() => {
  if (!("BroadcastChannel" in window)) return;
  if (new URLSearchParams(location.search).has("demo")) return;   // 쇼잉 실내 목업의 자동 재생 화면(?demo)은 연결하지 않는다 — 프로토타입 차·휴대폰 짝에 끼어들지 않게
  const ME = window.SERO_DEVICE === "phone" ? "phone" : "car", OTHER = ME === "phone" ? "car" : "phone";
  const ch = new BroadcastChannel("sero-remote");

  /* ── 01. SNAPSHOT ───────────────────────────────────────────── */
  const snap = () => ({
    phase: journeyPhase, tripId: trip.id, stopId: trip.stopoverId || null,
    temp, seat: seatValue, light: lightValue, shade, music, track: musicTrack, preset, presetKind,
    stopRequested, supportRequested, doors, trunk, paymentState, places: savedPlaces, halted,
  });
  const key = (s) => JSON.stringify(s);
  const detected = () => document.querySelector(".stage-situation")?.dataset.detected === "true";

  /* ── 02. APPLY ──────────────────────────────────────────────── */
  let applying = false;   // 받은 것을 넣는 중 — 이때 누른 버튼은 다시 알리지 않는다
  const press = (action) => {
    const b = document.querySelector(`#content [data-action="${action}"]:not(:disabled)`);
    if (!b) return false;
    if (b.dataset.mxGo === "true" || b.classList.contains("is-busy")) return true;   // 이미 시작한 동작(출발·문 여는 중)은 다시 누르지 않는다
    applying = true; try { b.click(); } finally { applying = false; }
    return true;
  };
  const SCENARIO = { verify: "verify", boarding: "start", moving: "driving", waiting: "situation", arrived: "arrival", ended: "arrival" };
  let hold = 0;   // 받은 상태를 넣는 동안(버튼 애니메이션이 끝나기 전) 내 쪽의 옛 상태를 되돌려 보내지 않는다
  function apply(r) {
    const s = snap();
    hold = Date.now() + 1600;
    let pressed = false;   // 버튼을 눌러 원래 동작(애니메이션)이 돌기 시작했으면 여기서 다시 그리지 않는다 — 다시 그리면 그 버튼이 사라져 동작이 끊긴다
    if (r.phase !== s.phase) {
      if (s.phase === "boarding" && r.phase === "moving" && current === "start" && press("start-ride")) pressed = true;
      else if (s.phase === "waiting" && r.phase === "moving" && press("resume-ride")) pressed = true;
      else if (r.phase === "ended") { setJourneyPhase("ended"); closeDialog(); go("arrival"); pressed = true; }
      else { selectScenario(SCENARIO[r.phase]); pressed = true; }   // 화면이 바뀌면 전환 애니메이션이 다시 그린다
    }
    if (r.tripId !== trip.id || r.stopId !== (trip.stopoverId || null)) {
      trip = buildTrip(r.tripId, r.stopId); changed = r.tripId !== "coex";
      if (current === "edit") { resetEditMode(); go("driving"); pressed = true; }
    }
    temp = r.temp; seatValue = r.seat; lightValue = r.light; shade = r.shade; preset = r.preset; presetKind = r.presetKind;
    musicTrack = r.track;
    if (r.music !== music) { if (ME === "car") (r.music ? playMusic : pauseMusic)(); else music = r.music; }
    stopRequested = r.stopRequested; supportRequested = r.supportRequested;
    if (r.halted !== undefined) setHalted(r.halted);
    if (r.places) savedPlaces = r.places;   // 내 장소는 승객 프로필이라 두 기기가 같다
    if (r.trunk !== trunk) trunk = r.trunk;
    if (r.paymentState !== paymentState) {
      if (paymentState === "pending" && r.paymentState === "processing" && press("pay-now")) pressed = true;
      else { paymentState = r.paymentState; clearTimeout(paymentTimer); }
    }
    if (r.doors && !doors) { if (press("open-door")) pressed = true; else doors = true; }
    if (r.stopRequested !== s.stopRequested || r.supportRequested !== s.supportRequested) closeDialog();
    if (!pressed) render();
    // 긴급: 사고 차량 인식은 차(주행 장면)가 정한다 — 휴대폰은 차가 알려 준 대로
    if (ME === "phone" && r.detected) markDetected();
    sent = key(snap());
  }
  function markDetected() { const st = document.querySelector(".stage-situation"); if (st && st.dataset.detected !== "true") st.dataset.detected = "true"; }

  /* ── 03. NOTE ───────────────────────────────────────────────── */
  function note(a, b) {
    const say = [];
    if (a.temp !== b.temp) say.push(`온도를 ${b.temp}°로 맞췄어요.`);
    if (a.seat !== b.seat) say.push(`좌석을 ${b.seat}° 기울였어요.`);
    if (a.light !== b.light) say.push(`조명을 ${b.light}%로 맞췄어요.`);
    if (a.shade !== b.shade) say.push(b.shade ? "햇빛 가리개를 내렸어요." : "햇빛 가리개를 올렸어요.");
    if (a.music !== b.music) say.push(b.music ? "음악을 켰어요." : "음악을 껐어요.");
    if (a.preset !== b.preset && b.presetKind !== "manual") say.length = 0, say.push(`${b.preset} 설정을 적용했어요.`);
    if (a.tripId !== b.tripId) say.push(`${toward(destinations[b.tripId].name)} 변경했어요.`);
    if (a.stopId !== b.stopId) say.push(b.stopId ? `${destinations[b.stopId].name}에 들르도록 변경했어요.` : "경유지를 뺐어요.");
    if (a.stopRequested !== b.stopRequested) say.push(b.stopRequested ? "정차를 요청했어요." : "정차 요청을 취소했어요.");
    if (a.supportRequested !== b.supportRequested) say.push(b.supportRequested ? "상담원 연결을 요청했어요." : "연결 요청을 취소했어요.");
    if (a.trunk !== b.trunk) say.push(b.trunk ? "트렁크를 열었어요." : "트렁크를 닫았어요.");
    if (a.phase !== b.phase && b.phase === "moving" && a.phase === "boarding") say.push("출발했어요.");
    if (say.length) toast("휴대폰에서 " + say.at(-1));
  }

  /* ── 03b. FX ────────────────────────────────────────────────── */
  // 애니메이션 맞추기: 상태가 바뀐 '뒤'가 아니라 동작을 '시작하는 순간' 서로 알린다 — 그래서 두 화면이 같은 순간에 같은 동작을 시작한다
  //   · 출발: 차는 차가 빠져나가는 0.95초 뒤 주행으로, 휴대폰도 같은 0.95초 뒤 넘어간다(mobile.js)
  //   · 문 열기: 양쪽이 같은 순간 '여는 중' 0.7초를 시작한다 · 결제·다시 출발: 같은 순간 시작
  const FX = new Set(["start-ride", "resume-ride", "pay-now", "open-door"]);
  const fxSeen = {};
  window.seroFx = (action) => { fxSeen[action] = Date.now(); ch.postMessage({ kind: "fx", from: ME, action }); };
  // 화면의 원본 버튼을 사람이 누른 순간(차: 출발 버튼은 micro-fx가 막고 0.95초 뒤 다시 누르므로, 그보다 먼저 — window 캡처에서) 알린다
  window.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-action]");
    if (!b || applying || !FX.has(b.dataset.action) || b.disabled || b.closest(".m-slide")) return;   // 휴대폰 '밀어서 실행'은 mobile.js가 알린다
    if (Date.now() - (fxSeen[b.dataset.action] || 0) < 3000) return;
    window.seroFx(b.dataset.action);
  }, true);
  function onFx(action) {
    if (Date.now() - (fxSeen[action] || 0) < 3000) return;   // 같은 동작을 두 번 시작하지 않는다(차의 출발 버튼은 0.95초 뒤 한 번 더 눌린다)
    fxSeen[action] = Date.now();
    hold = Date.now() + 1600;
    // 휴대폰의 '밀어서 실행' 손잡이는 mobile.js가 같은 시간에 맞춰 민다
    if (document.querySelector(`#content .m-slide-real[data-action="${action}"]`)) { window.dispatchEvent(new CustomEvent("sero-fx", { detail: action })); return; }
    requestAnimationFrame(() => press(action));
  }

  /* ── 04. CHANNEL ────────────────────────────────────────────── */
  let sent = "", linkedAt = 0, noteTimer = 0, changedAt = 0;   // changedAt: 이 기기의 상태가 마지막으로 바뀐 때 — 더 오래된 소식이 새 변경을 덮어쓰지 않게
  const post = (force) => {
    const s = snap(), k = key(s);
    if (Date.now() < hold) return;
    if (k !== sent) changedAt = Date.now();
    else if (!force) return;
    sent = k;
    ch.postMessage({ kind: "state", from: ME, at: changedAt, s: { ...s, detected: ME === "car" ? detected() : undefined, pin: ME === "car" ? pin : undefined } });
  };
  ch.onmessage = (e) => {
    const m = e.data; if (!m) return;
    if (m.kind === "hello" && ME === "car") return post(true);   // 휴대폰이 새로 열리면 차가 지금 상태를 알려 준다
    if (m.kind === "cmd" && m.cmd === "scenario" && ME === "car") { selectScenario(m.arg); return; }   // 짝 화면의 단계 버튼
    if (m.from !== OTHER) return;
    if (m.kind === "fx") { linked(); onFx(m.action); return; }
    if (m.kind === "ping") { linked(); return; }
    if (m.kind !== "state") return;
    linked();
    const before = snap(), { pin: carPin, ...r } = m.s;
    // v305 긴급: 차가 사고 차량을 인식해 화면을 바꾸는 순간까지 휴대폰은 주행 화면 그대로 기다린다
    if (ME === "phone" && r.phase === "waiting" && journeyPhase !== "waiting" && !r.detected) return;
    // v297 승객 확인 번호는 언제나 차가 정한 것 — 휴대폰은 받은 번호를 그대로 보여 준다
    if (ME === "phone" && carPin && carPin !== pin) { pin = carPin; if (current === "verify") render(); }
    if (key(before) !== sent) { post(); return; }           // 내 쪽에 아직 안 보낸 변경이 있다 — 그걸 먼저 보낸다
    if (key({ ...r, detected: undefined }) !== key(before)) {
      if ((m.at || 0) < changedAt) return;                  // 내 마지막 변경보다 오래된 소식(엇갈려 온 것)은 버린다
      changedAt = m.at || Date.now();
      apply(r);
      if (ME === "car") { clearTimeout(noteTimer); const b = { ...r }; noteTimer = setTimeout(() => note(before, b), 220); }   // 끄는 동안 알림이 쏟아지지 않게
    } else if (ME === "phone" && r.detected) markDetected();
  };
  // 연결 표시: 휴대폰 상단 'SERO 042 연결됨' (다른 쪽 소식이 4초 넘게 없으면 끊긴 것으로)
  function linked() { const was = Date.now() - linkedAt < 4500; linkedAt = Date.now(); if (!was) window.dispatchEvent(new CustomEvent("sero-link", { detail: true })); }
  setInterval(() => {
    ch.postMessage({ kind: "ping", from: ME });
    if (ME === "phone" && Date.now() - linkedAt > 4500) { ch.postMessage({ kind: "hello", from: ME }); window.dispatchEvent(new CustomEvent("sero-link", { detail: false })); }
    if (ME === "car" && document.querySelector(".stage-situation, .stage-verify")) post(true);   // 긴급: 인식 여부 · 승객 확인: 번호를 휴대폰에 알린다
  }, 1500);
  window.seroLinked = () => Date.now() - linkedAt < 4500;
  // v355 긴급: 단계 진행과 AI 문구를 차가 그대로 보낸다 — 휴대폰이 자기 시계로 쌓으면 같은 순간 다른 단계를 가리켰다
  let haltSent = "";
  const haltSnap = () => {
    const st = document.querySelector("#content .stage-situation"); if (!st) return null;
    return { detected: st.dataset.detected === "true", ready: !!st.querySelector(".resume-box"), ai: document.querySelector("#agent-status .agent-message-primary")?.textContent || "",
      steps: [...st.querySelectorAll(".emergency-steps .route-step")].map((s) => ({ shown: !s.closest(".mx-staged") || s.classList.contains("mx-in"), now: s.classList.contains("now"), done: s.classList.contains("done"), title: s.querySelector("strong")?.textContent || "", sub: s.querySelector("div > span")?.textContent || "", meta: s.querySelector("em")?.textContent || "" })),
      warn: document.querySelector("#content .halt-warning strong")?.textContent || "" };   // v452: 단계 시각·지침 문구도 — 휴대폰이 차와 똑같이 그린다
  };
  const postHalt = (force) => { const h = haltSnap(); if (!h) return; const k = JSON.stringify(h); if (k === haltSent && !force) return; haltSent = k; ch.postMessage({ kind: "halt", from: ME, h }); };
  // AI 카드(#agent-status)도 #device 안이라 같이 본다
  if (ME === "car") { new MutationObserver(() => requestAnimationFrame(() => postHalt())).observe(document.querySelector("#device") || document.querySelector("#content"), { subtree: true, attributes: true, childList: true, characterData: true }); setInterval(() => postHalt(true), 1000); }
  if (ME === "phone") ch.addEventListener("message", (e) => { const m = e.data; if (m?.kind === "halt" && m.from === OTHER) window.seroCarHalt = { ...m.h, at: Date.now() }; });
  // 긴급: 차가 사고 차량을 인식하는 순간 바로 알린다(휴대폰의 단계 쌓기가 같은 순간 시작하게)
  if (ME === "car") new MutationObserver(() => post(true)).observe(document.querySelector("#content"), { subtree: true, attributes: true, attributeFilter: ["data-detected"] });
  // 내가 바꾼 것을 보낸다: 다시 그릴 때마다 + 다시 그리지 않고 바뀌는 값(끄는 슬라이더)은 짧은 주기로
  const core = render;
  render = function(...args) { const r = core.apply(this, args); queueMicrotask(() => post()); return r; };
  setInterval(() => post(), 300);
  sent = key(snap());
  if (ME === "phone") ch.postMessage({ kind: "hello", from: ME });
  else post(true);
})();
