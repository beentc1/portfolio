/* ================================================================
   SERO × libraries.dev — Border Beam(외곽 빛), Voice Glow 배치
   ----------------------------------------------------------------
   효과 번들(vendor/libraries-dev/sero-fx.js)은 React 컴포넌트를 DOM에 붙이는 도구만 제공한다.
   이 파일은 어떤 요소에 어떤 효과를 붙일지 정하고, innerHTML 재렌더 뒤에도 다시 붙인다.
   팔레트 'sero'·'alert'는 SERO 토큰 색으로만 이루어지도록 번들에서 조정했다.
   (SERO AI Orb는 js/agent/particle-orb.js가 따로 그린다)

   CODE INDEX
   01. CONFIG / CONSTANTS     (효과별 설정값)
   02. STATE SOURCE           (대화 상태 → 목소리 크기 대용 값)
   03. LAYOUT ADOPTION        (감싸는 요소가 원래 자리를 그대로 차지하도록)
   04. ENHANCE                (대상 목록, 효과 붙이기·풀기, 사라진 효과 정리)
   05. ENTRY POINT            (DOM 변화 감시)
   ================================================================ */
(() => {
  const FX = window.SeroFX;
  if (!FX) return;
  const capture = document.documentElement.dataset.capture === "true";

  /* ── 01. CONFIG / CONSTANTS ───────────────────────────────────── */
  // [조절값] 주요 CTA: 파란 버튼 위를 흐르는 빛줄기
  const BEAM = { size: "md", colorVariant: "sero", theme: "dark", strength: 1, duration: 3.2, hueRange: 0, staticColors: true };
  // [조절값] 긴급 카드: SERO Alert로 천천히 숨쉬는 테두리
  const ALERT = { size: "pulse-inner", colorVariant: "alert", theme: "dark", strength: 0.55, duration: 2.8, staticColors: true };
  // [조절값] 결제 진행 중 카드 — 테두리를 도는 빛으로 처리 중임을 보여준다
  const PAYING = { size: "md", colorVariant: "sero", theme: "light", strength: 0.8, duration: 1.8, hueRange: 0, staticColors: true };
  // [조절값] 대화 입력부 글로우 — SERO Signature 블루 토큰만 사용
  const VOICE = {
    theme: "dark", staticColors: true,
    colors: ["#087CFF", "#4DA2FF", "#0055BA", "#86C2FF", "#006AE6", "#B8DCFF", "#4DA2FF"],
    bandColors: { core: "#087CFF", above: "#86C2FF", mid: "#4DA2FF", below: "#B8DCFF" },
  };

  /* ── 02. STATE SOURCE ─────────────────────────────────────────── */
  // 마이크 권한 없이 대화 상태만으로 글로우를 움직인다.
  VOICE.level = function voiceLevel() {
    if (!voiceOpen) return 0;
    const t = performance.now() / 1000;
    if (voiceState === "listening") return 0.42 + 0.28 * Math.sin(t * 5.3) * Math.sin(t * 1.7) + 0.12 * Math.sin(t * 11.1);
    if (voiceState === "speaking") return 0.3 + 0.18 * Math.sin(t * 4.1);
    if (voiceState === "thinking") return 0.16;
    return 0;
  };

  /* ── 03. LAYOUT ADOPTION ──────────────────────────────────────── */
  // 효과는 대상을 감싸는 새 요소를 만든다. 감싸는 요소가 대상의 자리(절대 위치·flex·여백)를 이어받는다.
  function adopt(el) {
    const cs = getComputedStyle(el), host = { flex: cs.flex, alignSelf: cs.alignSelf, gridColumn: cs.gridColumn, gridRow: cs.gridRow, margin: cs.margin };
    if (cs.position === "absolute" || cs.position === "fixed") {
      Object.assign(host, { position: cs.position, zIndex: cs.zIndex, width: el.offsetWidth + "px", left: el.offsetLeft + "px", top: el.offsetTop + "px" });
      Object.assign(el.style, { position: "relative", inset: "auto", width: "100%", margin: "0" });
    } else if (cs.display.startsWith("inline")) {
      Object.assign(host, { display: "inline-block", verticalAlign: cs.verticalAlign });
      el.style.margin = "0";
    } else {
      host.width = el.offsetWidth + "px";
      el.style.margin = "0";
      el.style.width = "100%";
    }
    return host;
  }
  function wrapOnce(el, kind, props) {
    if (el.dataset.fx) return;
    el.dataset.fx = kind;
    el.dataset.fxStyle = el.getAttribute("style") || "";   // 효과를 풀 때 되돌릴 원래 인라인 스타일
    const layout = adopt(el), entry = kind === "voice" ? FX.voice(el, props) : kind === "metal" ? FX.metal(el, props) : FX.beam(el, props);
    Object.assign(entry.host.style, layout);
  }

  /* ── 04. ENHANCE ──────────────────────────────────────────────── */
  // [대상 목록] 선택자 → 효과. 시선이 흩어지지 않도록 화면마다 "지금 할 행동" 하나에만 빛을 둔다
  //   (주요 CTA · 결제 진행 · 긴급 카드). 대화 입력부의 Voice Glow는 대화 중에만 보인다.
  // 요소가 다시 그려지지 않고 클래스만 바뀌는 경우(선택 해제·버튼 비활성화)에는
  // 더 이상 선택자에 맞지 않는 요소의 효과를 풀어 원래 자리로 되돌린다.
  const TARGETS = [
    // LAB 시험 후 제외: metal-fx(액체 금속 테두리)는 축소된 기기 화면에서 위치가 어긋나고 버튼 폭을 깨뜨려 빼고 원래 빛줄기로 둔다
    // v327: 주 버튼 빛줄기는 뺐다(사용자) — 거의 보이지 않으면서 버튼마다 그림판을 다시 그렸다
    [".stage-situation .emergency-island", "beam", ALERT],
    ['.payment[aria-busy="true"]', "beam", PAYING],
    ["#agent-status .voice-input", "voice", VOICE],
  ];
  let queued = false;
  function enhance() {
    queued = false;
    FX.sweep();
    if (capture) return;
    for (const el of document.querySelectorAll("[data-fx]")) {
      const rule = TARGETS.find(([sel, kind]) => kind === el.dataset.fx && el.matches(sel));
      if (!rule) { FX.unwrap?.(el); delete el.dataset.fx; el.style.cssText = el.dataset.fxStyle || ""; delete el.dataset.fxStyle; }
    }
    for (const [sel, kind, props] of TARGETS) document.querySelectorAll(sel).forEach((el) => wrapOnce(el, kind, props));
    orbs();
  }
  // LAB: Thinking Orbs — 지금 하고 있는 일의 점 자리에 그 일을 닮은 작은 구(20px)를 띄운다
  //   긴급: 주변 확인 = searching(지구본을 훑는 선) · 돌아갈 길 찾기 = solving(띠가 풀렸다 맞춰짐) · 재출발 안내 = connecting
  //   결제: 카드사 승인 중 = working
  const ORB_OF = (el) => {
    if (el.closest(".pay-status.processing")) return "working";
    const step = el.closest(".emergency-steps .route-step.now");
    if (!step) return null;
    const i = [...step.parentElement.children].indexOf(step);
    return i <= 3 ? "searching" : i === 4 ? "solving" : "connecting";
  };
  function orbs() {
    return;   // v327: 생각하는 구슬은 뺐다(사용자) — 긴급 단계는 원래 점과 도는 고리, 결제 승인 중은 깜빡이는 점
    if (capture) return;
    for (const dot of document.querySelectorAll(".emergency-steps .route-step > i, .pay-status.processing > i")) {
      const want = ORB_OF(dot), have = dot.querySelector(".fx-orb");
      if (have && have.dataset.state === want) continue;
      have?.remove();
      dot.classList.toggle("has-orb", Boolean(want));
      if (!want) continue;
      const span = document.createElement("span");
      span.className = "fx-orb"; span.dataset.state = want;
      dot.append(span);
      FX.orb(span, { state: want, size: 20, theme: "light" });
    }
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(enhance); } };

  /* ── 05. ENTRY POINT ──────────────────────────────────────────── */
  new MutationObserver(schedule).observe(document.querySelector("#device") || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state", "data-expanded", "class", "aria-busy", "disabled"] });
  addEventListener("hashchange", schedule);
  window.seroFxEnhance = enhance;   // v215: 화면 전환 중에는 motion.js가 그리기 직후 바로 불러, 버튼 빛이 한 프레임 늦게 튀어나오지 않게 한다
  enhance();
})();
