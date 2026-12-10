/* ================================================================
   화면 전환 모션 — View Transitions
   ----------------------------------------------------------------
   go/render를 감싸 화면 이동을 View Transition으로 잇는다. 모션 줄이기·캡처·숨김 탭에서는 즉시 이동한다.
   출발은 지도 카드가 아래 확인 카드의 자리를 채우는 공유 요소 전환을 쓴다. 목적지 적용·이용 종료는 즉시 처리한다.
   v206: AI 카드·아래 바·지도는 바탕으로 두고 내용만 바꾼다 — 아래 탭끼리는 가로 밀기, 같은 탭 안은 fade through,
   지도는 live-map.js가 한 장을 옮겨 쓰므로 카드 속 지도 ↔ 전체 지도가 실제로 펼쳐지고 접힌다.

   CODE INDEX
   01. INSTALL               (설치 함수, 전환 이름 지정)
   02. TRANSITION CONTROL    (취소, 패널 등장, 즉시 이동)
   03. WRAPPED render / go   (전환 적용)
   ================================================================ */
(() => {
  let installed = false;
  window.installSeroMotion = function() {
    if (installed) return true;
    if (typeof go !== "function" || typeof render !== "function") return false;
    installed = true;
    document.documentElement.dataset.motionSupport = typeof document.startViewTransition === "function" ? "native" : "fallback";
    const coreGo = go, coreRender = render, preference = matchMedia("(prefers-reduced-motion:reduce)");
    let active = null, pending = null, epoch = 0, committing = false, input = null;
    const atomic = /* @__PURE__ */ new Set(["apply-trip", "apply-stopover", "confirm-stopover", "confirm-end"]);
    const MAP_SCREENS = new Set(["start", "driving", "edit", "situation"]);
    const disabled = () => preference.matches || document.hidden || document.documentElement.dataset.capture === "true";
    function decorate() {
      const main = document.querySelector("#content");
      if (!main) return;
      main.style.viewTransitionName = "sero-content";
      for (const [selector, name] of [["#agent-status", "sero-agent"], ["#controls", "sero-controls"], [".status", "sero-status"]]) {
        const element = document.querySelector(selector);
        if (element) element.style.viewTransitionName = name;
      }
      for (const element of document.querySelectorAll("[data-sero-motion-name]")) {
        element.style.viewTransitionName = "none";
        delete element.dataset.seroMotionName;
      }
      const html = document.documentElement, mode = html.dataset.journeyTransition;
      // v206: 바탕은 그대로 두고 내용만 바꾼다. 묶는 것은 진짜로 이어지는 것뿐 —
      //   지도(화면이 바뀌어도 한 장을 옮겨 쓴다), 목적지 변경에서 지도 위에 뜨는 카드, 아래 탭의 선택 표시
      const names = mode === "departure" ? [
        [".journey-overview", "sero-journey-panel"],
        [".journey-figures", "sero-journey-figures"],   // v378: 수치 카드. v427: 탑승 확인의 흰 수치 카드 → 주행의 파란 요금·도착 카드(아래 칸으로 내려가며 색이 바뀐다)
        [".ready-card, .journey-timeline", "sero-journey-switch"],   // v431: 탑승 확인 카드("탑승을 확인했어요") → 주행의 타임라인 카드(같은 아래 자리에서 바뀐다)
        [".boarding-map-view,.drive-route-map", "sero-journey-map"],
        [".boarding-map-place,.drive-route-copy", "sero-journey-place"],
        // v422: 주행 수치 카드가 타임라인 + 파란 띠로 바뀌어, 요금·도착 숫자를 따로 날리면 새 타임라인 위에 겹쳐 보였다 — 카드째 늘어나며 내용이 바뀐다
        [".drive-journey-actions", "sero-journey-actions"]
      ] : mode ? [
        [html.dataset.mapShared === "true" ? (main.querySelector(".map-carrying") ? ".map-carrying" : ".live-map-root") : "", "sero-map"],
        [".destination-panel", "sero-float-1"],
        [".edit-panel", "sero-float-2"]
      ] : [];
      for (const [selector, name] of names) {
        const element = selector && main.querySelector(selector);
        if (element) { element.style.viewTransitionName = name; element.dataset.seroMotionName = "true"; }
      }
      // v251: 주행 → 긴급 — 오른쪽 카드는 주행 카드 그대로 있다가, 사고 차량을 인식하는 순간 긴급 카드로 바뀐다
      const card = mode === "halt" ? main.querySelector(".journey-stack") || main.querySelector(".drive-route") : null;   // v378: 주행 카드는 두 장 묶음째
      if (card) { card.style.viewTransitionName = "sero-halt-card"; card.dataset.seroMotionName = "true"; }
      const message = mode && mode !== "departure" ? document.querySelector("#agent-status .agent-message") : null;
      if (message) { message.style.viewTransitionName = "sero-agent-message"; message.dataset.seroMotionName = "true"; }
      // 주행 → 긴급: 주행 장면은 같은 캔버스가 이어서 그리므로 옛 화면 사진과 겹치지 않게 따로 묶는다 (v186)
      const scene = mode === "halt" || html.dataset.resume ? main.querySelector(".drive3d") : null;   // LAB: 다시 출발(긴급 → 주행)도 같은 장면이 이어진다
      if (scene) { scene.style.viewTransitionName = "sero-drive-scene"; scene.dataset.seroMotionName = "true"; }
      // v195: 안내 박스도 같은 자리에서 이어지게 묶는다 (사라졌다 나타나지 않게)
      const chip = mode === "halt" || html.dataset.resume ? main.querySelector(".nav-box") : null;
      if (chip) { chip.style.viewTransitionName = "sero-drive-chip"; chip.dataset.seroMotionName = "true"; }
      const hud = mode === "halt" || html.dataset.resume ? main.querySelector(".drive-hud") : null;   // v329: 위쪽 수치도 같은 자리에서 이어진다
      // v373: 장면 폭이 바뀌므로(위젯이 빠지며 넓어짐) 수치를 한 덩어리로 묶으면 늘어난다 — 왼쪽(현재 속도)·오른쪽(제한 속도·앞차 거리)을 따로 묶어 각자 자리로 미끄러지게
      if (hud) for (const [sel, n] of [[".dh-speed", "sero-hud-l"], [".dh-right", "sero-hud-r"]]) { const e = hud.querySelector(sel); if (e) { e.style.viewTransitionName = n; e.dataset.seroMotionName = "true"; } }
      // v373: 주행 ↔ 긴급 — 왼쪽 위젯 두 개는 왼쪽으로 밀려 나가고(돌아올 땐 거꾸로 들어오고) 그 자리로 주행 장면이 넓어진다(effects.css 맨 아래)
      const widgets = mode === "halt" || html.dataset.resume ? main.querySelector(".driving-widgets") : null;
      if (widgets) { widgets.style.viewTransitionName = "sero-drive-widgets"; widgets.dataset.seroMotionName = "true"; }
      const destination = main.querySelector(".start-copy h1,.drive-place h1,.arrival-copy h1");
      if (destination && typeof trip !== "undefined" && destination.textContent.trim() === trip.name) {
        destination.style.viewTransitionName = "sero-destination";
        destination.dataset.seroMotionName = "true";
      }
    }
    function cancel() {
      epoch++;
      pending = null;
      active?.skipTransition();
      active = null;
      clearMode();
    }
    function clearMode() {
      const html = document.documentElement;
      delete html.dataset.journeyTransition; delete html.dataset.arrive; delete html.dataset.axis; delete html.dataset.mapShared; delete html.dataset.mapDir; delete html.dataset.resume; html.style.removeProperty("--halt-delay");
    }
    // 새 지도 타일이 준비되면 새 스냅샷을 잡는다. 느린 네트워크에서는 전환을 지연시키지 않는다.
    function waitForJourneyMap() {
      const root = document.querySelector("#content .live-map-root");
      if (!root || root.dataset.mapTilesReady === "true") return Promise.resolve();
      return new Promise(resolve => {
        const finish = () => { observer.disconnect(); clearTimeout(timer); resolve(); };
        const observer = new MutationObserver(() => { if (root.dataset.mapTilesReady === "true") finish(); });
        const timer = setTimeout(finish, 450);
        observer.observe(root, { attributes: true, attributeFilter: ["data-map-tiles-ready"] });
      });
    }
    function reveal() {
      if (disabled()) return;
      const panel = document.querySelector("#content .boarding-island,#content .drive-journey,#content .drive-readout,#content .proposal-island,#content .cabin-island,#content .emergency-island,#content .arrival-island");
      panel?.animate?.([{ opacity: 0.65, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: "cubic-bezier(.2,.7,.2,1)" });
    }
    // v224: 새 화면은 한 덩어리로 나타나지 않고, 왼쪽 무대 → 오른쪽 카드 순서로 하나씩, 아래에서 살짝 올라오며 들어온다.
    //       차량 환경의 조절 카드 네 장, 탑승 화면의 두 카드처럼 카드 묶음은 낱장으로 나눠 들인다. 새 화면 그림은 살아 있는 화면이라 그대로 보인다
    function enter() {
      const html = document.documentElement, stage = document.querySelector("#content > *");
      if (!stage) return;
      const blocks = [];
      for (const el of stage.children) {
        if (el.matches(".sr-only, .side-figure, .side-pool") || (el.matches(".live-map-root") && html.dataset.mapShared === "true")) continue;
        if (html.dataset.resume && el.matches(".driving-widgets")) continue;   // v373: 다시 출발 — 위젯은 전환 그림이 왼쪽에서 밀어 넣는다   // 탑승 차는 스스로 후진해 들어온다
        if (el.matches(".panel-stack")) blocks.push(...el.children);
        else if (el.matches(".cabin-island")) blocks.push(...el.querySelectorAll(":scope > .preset-row, :scope > .environment-grid > *"));
        else blocks.push(el);
      }
      // v387: 탑승 확인 — 차가 오른쪽에서 들어와 카드 자리를 지나간 뒤에 오른쪽 카드가 뒤늦게 나타난다(사용자). 차 진입 3초 중 약 1.4초
      const arriving = stage.matches(".stage-start") && stage.querySelector(".side-figure");
      const base = arriving ? 1400 : html.dataset.mapDir === "expand" ? 440 : html.dataset.mapDir === "shrink" ? 60 : 200;
      blocks.forEach((el, i) => el.animate([{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }], { duration: 560, delay: base + i * 70, easing: "cubic-bezier(.3,0,.2,1)", fill: "backwards" }));
      // v395: 주소로 바로 열었을 때(전환 그림 없이)도 AI 카드는 오른쪽 카드들 바로 앞 순서로 늦게
      if (arriving && !html.dataset.journeyTransition) document.querySelector("#agent-status")?.animate([{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }], { duration: 560, delay: base - 70, easing: "cubic-bezier(.3,0,.2,1)", fill: "backwards" });
    }
    // 지도 창의 모서리: 카드 속 지도는 위쪽만 둥글고 전체 지도는 각져 있다. 크기와 함께 모서리도 이어서 바뀌게 한다
    function mapRadius() {
      const root = document.querySelector("#content .live-map-root"), holder = root?.closest(".drive-route-map,.boarding-map-view") || root;
      return holder ? getComputedStyle(holder).borderRadius : "0px";
    }
    function immediate(screen, args) {
      cancel();
      const before = current, result = coreGo.apply(this, args);
      decorate();
      if (before !== current) { if (current === "start") enter(); else reveal(); }   // v387: 주소로 바로 열어도 탑승 확인 카드는 차가 지나간 뒤에
      return result;
    }
    // v226: 아래 탭의 선택 판을 지금 탭 뒤에 놓는다. 탭이 바뀌었으면 옛 자리에서 새 자리로 미끄러진다 (버튼·글자는 움직이지 않는다)
    let pillAt = null, keptLiquid = null;
    function placePill() {
      const pill = document.querySelector("#controls .fx-liquid .nav-pill") || document.querySelector("#controls .nav-pill"), tab = document.querySelector("#controls .control-nav button.active");
      if (!pill || !tab) return;
      const to = { x: tab.offsetLeft, w: tab.offsetWidth }, from = pillAt;
      if (!to.w) return;   // 아직 배치 전 — 다음 기회(load·resize)에 놓는다
      Object.assign(pill.style, { width: to.w + "px", transform: `translateX(${to.x}px)` });
      const run = () => {
        const timing = window.SERO_SPRING || { duration: 560, easing: "cubic-bezier(.45,0,.2,1)" };   // v250: 스프링(micro-fx.js)
        pill.animate([{ width: from.w + "px", transform: `translateX(${from.x}px)` }, { width: to.w + "px", transform: `translateX(${to.x}px)` }], timing);
        // 글자색은 판이 떠날 때 회색으로, 판이 도착할 때 흰색으로 — 판 밖에서 흰 글자가 하얀 바탕에 묻히지 않게
        const grey = getComputedStyle(document.documentElement).getPropertyValue("--g600").trim() || "#595D61";
        const left = [...tab.parentElement.querySelectorAll("button")].find((b) => b.offsetLeft === from.x);
        left?.animate([{ color: "#FFFFFF" }, { color: "#FFFFFF", offset: 0.15 }, { color: grey, offset: 0.45 }], { duration: timing.duration || 560, fill: "backwards" });
        tab.animate([{ color: grey }, { color: grey, offset: 0.55 }, { color: "#FFFFFF", offset: 0.85 }], { duration: timing.duration || 560, fill: "backwards" });
        tab.querySelector(".icon")?.animate([{ color: grey }, { color: grey, offset: 0.55 }, { offset: 0.85 }], { duration: timing.duration || 560 });
        tab.animate([{ transform: "scale(1)" }, { transform: "scale(.96)", offset: 0.25 }, { transform: "scale(1)" }], { duration: 560, easing: "cubic-bezier(.3,0,.2,1)" });   // 눌린 탭이 살짝 눌렸다 돌아온다
      };
      const changed = pillAt && (pillAt.x !== to.x || pillAt.w !== to.w) && !disabled();
      pillAt = to;
      if (!changed) return;
      // 화면 전환 중이면 옛 화면이 멈춰 있는 동안 끝나 버리지 않게, 전환 그림이 준비된 뒤에 시작한다 (Safari는 이 멈춤이 길다)
      if (committing && active) {
        const pill2 = pill, keep = [pill2.style.width, pill2.style.transform];
        Object.assign(pill.style, { width: from.w + "px", transform: `translateX(${from.x}px)` });
        active.ready.finally(() => { [pill2.style.width, pill2.style.transform] = keep; run(); });
      } else run();
    }
    // v245: 차량 환경 프리셋도 같은 방식 — 진한 판 하나가 고른 칸으로 미끄러지고, 칸 글자는 제자리에서 색만 바뀐다
    let presetAt = null;
    function placePresetPill() {
      const pill = document.querySelector("#content .preset-pill"), on = document.querySelector("#content .presets button.selected");
      if (!pill) { presetAt = null; return; }
      if (!on) { pill.style.opacity = "0"; presetAt = null; return; }
      const to = { x: on.offsetLeft, w: on.offsetWidth }, from = presetAt;
      if (!to.w) return;
      Object.assign(pill.style, { opacity: "1", width: to.w + "px", transform: `translateX(${to.x}px)` });
      if (from && (from.x !== to.x || from.w !== to.w) && !disabled())
        pill.animate([{ width: from.w + "px", transform: `translateX(${from.x}px)` }, { width: to.w + "px", transform: `translateX(${to.x}px)` }], window.SERO_SPRING || { duration: 460, easing: "cubic-bezier(.45,0,.2,1)" });   // v250: 스프링
      presetAt = to;
    }
    addEventListener("load", () => { placePill(); placePresetPill(); });
    addEventListener("resize", () => { placePill(); placePresetPill(); });
    document.fonts?.ready.then(() => { placePill(); placePresetPill(); });
    requestAnimationFrame(() => { placePill(); placePresetPill(); });   // 첫 화면은 이 파일이 감싸기 전에 그려졌다
    // v229: 같은 화면을 다시 그릴 때(선택·토글 등) 버튼이 새로 만들어져 색이 한 프레임에 바뀐다.
    //       그리기 전 모습을 기억해 두었다가, 같은 버튼의 새 모습으로 이어서 바뀌게 한다 (선택됨 ↔ 아님)
    const LOOK = ["backgroundColor", "color", "borderColor", "boxShadow"];
    const lookTargets = () => document.querySelectorAll("#content button, #content [role=switch], #content [aria-pressed], #content [aria-checked], #agent-status button, #modal button");
    const lookKey = (el) => [el.tagName, el.dataset.action || "", el.dataset.screen || "", el.dataset.value || el.dataset.preset || el.dataset.track || el.dataset.id || "", (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40)].join("|");
    function readLooks() {
      const map = new Map();
      for (const el of lookTargets()) { const cs = getComputedStyle(el), key = lookKey(el); if (!map.has(key)) map.set(key, LOOK.map((k) => cs[k])); }
      return map;
    }
    function carryLooks(before) {
      if (!before || disabled()) return;
      for (const el of lookTargets()) {
        const was = before.get(lookKey(el));
        if (!was) continue;
        const cs = getComputedStyle(el), now = LOOK.map((k) => cs[k]);
        if (now.every((v, i) => v === was[i])) continue;
        const from = {}, to = {};
        LOOK.forEach((k, i) => { if (now[i] !== was[i]) { from[k] = was[i]; to[k] = now[i]; } });
        el.animate([from, to], { duration: 360, easing: "cubic-bezier(.3,0,.2,1)" });
        for (const icon of el.querySelectorAll(".icon")) icon.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 360, easing: "ease-out" });
      }
    }
    render = function(...args) {
      if (active && !committing) cancel();
      const screenBefore = typeof current !== "undefined" ? current : null, looks = committing ? null : readLooks();
      const result = coreRender.apply(this, args);
      if (looks && (typeof current === "undefined" || current === screenBefore)) carryLooks(looks);
      placePill();
      placePresetPill();
      decorate();
      return result;
    };
    go = function(screen, ...rest) {
      const args = [screen, ...rest];
      if (rest[0]?.fromHash) {
        if (screen === current && location.hash.slice(1) === current) return;
        return immediate.call(this, screen, args);
      }
      if (pending?.screen === screen) return;
      const action = input?.action;
      const canAnimate = !disabled() && navigator.onLine !== false && typeof document.startViewTransition === "function" && screen !== current && !atomic.has(action) && !document.querySelector(".dialog,#agent-status[data-expanded=true] .voice-dialog");
      if (!canAnimate) return immediate.call(this, screen, args);
      const boardingDeparture = current === "start" && screen === "driving";
      cancel();
      if (boardingDeparture) document.documentElement.dataset.journeyTransition = "departure";
      const haltHandoff = current === "driving" && screen === "situation";
      if (haltHandoff) document.documentElement.dataset.journeyTransition = "halt";
      else if (!boardingDeparture) {
        // v227: 들어오는 방향은 하나로 — 내용은 늘 아래에서 살짝 올라오며 나타나고, 옆으로 움직이는 것은 아래 탭의 선택 판뿐이다
        document.documentElement.dataset.journeyTransition = "fade";
      }
      if (current === "situation" && screen === "driving") document.documentElement.dataset.resume = "true";
      if (screen === "start") document.documentElement.dataset.arrive = "true";   // v395: 탑승 확인 — AI 카드도 차가 지나간 뒤 카드들과 함께(effects.css)
      document.documentElement.dataset.mapShared = String(!haltHandoff && screen !== "start" && MAP_SCREENS.has(current) && MAP_SCREENS.has(screen));   // v387: 탑승 확인으로 갈 땐 지도도 카드와 함께 늦게 나타난다   // 긴급: 지도는 카드째로 바뀐다
      // 지도가 전체로 펼쳐지는지(목적지 변경으로) 카드로 접히는지 — 밑에 깔린 화면을 언제 바꿀지가 달라진다
      const mapShared = document.documentElement.dataset.mapShared === "true";   // 지도 없는 화면(차량 환경 등)으로 가면 펼침·접힘이 아니다
      document.documentElement.dataset.mapDir = !mapShared ? "" : screen === "edit" && current !== "edit" ? "expand" : current === "edit" && screen !== "edit" ? "shrink" : "";
      decorate();
      const radiusFrom = mapRadius();
      const token = epoch, receiver = this;
      let committed = false;
      pending = { screen, token };
      try {
        const transition = document.startViewTransition(async () => {
          if (token !== epoch) return;
          committing = true;
          try {
            coreGo.apply(receiver, args);
            committed = true;
            await Promise.resolve();   // 새 화면에 주행 장면·상태 칩이 옮겨 붙는 MutationObserver가 먼저 돌게
            if (haltHandoff) document.documentElement.style.setProperty("--halt-delay", Math.round(window.SeroDrive2D?.detectIn?.() ?? 1400) + "ms");
            window.seroFxEnhance?.();
            decorate();
            pending = null;
            if (boardingDeparture) await waitForJourneyMap();
          } finally {
            committing = false;
          }
        });
        active = transition;
        transition.ready.then(() => {
          if (!boardingDeparture && !haltHandoff) enter();
          if (document.documentElement.dataset.mapShared !== "true" || boardingDeparture) return;
          // v231: 펼칠 때는 처음부터 네 모서리 모두 둥글게 커지다가 다 펼쳐진 뒤에 각지고, 접을 때는 거꾸로 — 먼저 둥글어진 뒤 카드 모양으로 들어간다
          const dir = document.documentElement.dataset.mapDir, R = "27px";
          const corners = dir === "expand" ? [{ borderRadius: radiusFrom }, { borderRadius: R, offset: 0.12 }, { borderRadius: R, offset: 0.86 }, { borderRadius: "0px" }]
            : dir === "shrink" ? [{ borderRadius: "0px" }, { borderRadius: R, offset: 0.14 }, { borderRadius: R, offset: 0.88 }, { borderRadius: mapRadius() }]
            : [{ borderRadius: radiusFrom }, { borderRadius: mapRadius() }];
          document.documentElement.animate(corners, { duration: 900, easing: "linear", pseudoElement: "::view-transition-group(sero-map)" });
        }).catch(() => {
        });
        transition.updateCallbackDone.catch((error) => {
          if (token === epoch) {
            pending = null;
            if (typeof reportError === "function") reportError(error);
            else console.error(error);
          }
        });
        transition.finished.catch(() => {
        }).finally(() => {
          if (active === transition) {
            active = null;
            pending = null;
            clearMode();
          }
        });
      } catch (error) {
        if (!committed && token === epoch) {
          pending = null;
          return immediate.call(receiver, screen, args);
        }
      }
    };
    function rememberInput(event) {
      const button = event.target.closest?.("button");
      const context = { action: button?.dataset.action || "", screen: button?.dataset.screen || button?.dataset.scenario || "" };
      if (active && pending && (event.type === "click" || ["Enter", " ", "1", "2", "3", "4", "5", "6"].includes(event.key)) && context.screen !== pending.screen) cancel();
      input = context;
      queueMicrotask(() => {
        if (input === context) input = null;
      });
    }
    document.addEventListener("click", rememberInput, true);
    document.addEventListener("keydown", rememberInput, true);
    preference.addEventListener?.("change", () => {
      if (preference.matches) active?.skipTransition();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) active?.skipTransition();
    });
    window.addEventListener("pagehide", () => active?.skipTransition());
    decorate();
    return true;
  };
})();
