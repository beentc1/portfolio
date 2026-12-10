/* ================================================================
   실내 조작 모션 — 조명·좌석·온도·선쉐이드
   ----------------------------------------------------------------
   render를 감싸 실내 미리보기 밝기, 온도 다이얼, 선쉐이드 미리보기를 이전 값에서 새 값으로 부드럽게 잇는다.
   모션 줄이기·캡처·숨김 탭에서는 애니메이션 없이 값만 반영한다.

   CODE INDEX
   01. INSTALL / HELPERS     (설치, 각도·범위 계산)
   02. UPDATE                (현재 값을 미리보기에 반영)
   03. WRAPPED render        (값 변화 애니메이션)
   04. LISTENERS             (입력, 모션 설정, 페이지 종료)
   ================================================================ */
(() => {
  let installed = false;
  window.installSeroCabinMotion = function() {
    if (installed) return true;
    if (typeof render !== "function") return false;
    installed = true;
    const coreRender = render, preference = matchMedia("(prefers-reduced-motion:reduce)");
    let action = "", angleAnimation = null, numberAnimation = null, detailAnimations = [];
    const disabled = () => preference.matches || document.hidden || document.documentElement.dataset.capture === "true";
    const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
    const pose = () => -(clamp(seatValue, 0, 30) - 8) * 0.75;
    function visibleAngle(node) {
      if (!node) return null;
      const transform = getComputedStyle(node).transform;
      if (transform && transform !== "none") {
        const match2 = transform.match(/^matrix\(([^)]+)\)$/);
        if (match2) {
          const values = match2[1].split(",").map(Number);
          return Math.atan2(values[1], values[0]) * 180 / Math.PI;
        }
      }
      const match = node.style.transform.match(/rotate\((-?[\d.]+)deg\)/);
      return match ? Number(match[1]) : pose();
    }
    function update() {
      const generated = document.querySelector(".stage-environment .generated-cabin");
      if (generated) {
        const level = clamp(lightValue, 0, 100) / 100;
        generated.style.setProperty("--cabin-preview-light", String(0.86 + level * 0.18));
        generated.dataset.light = String(lightValue);
        generated.dataset.shade = String(shade);
        const image = generated.querySelector("img");
        if (image) image.alt = `SERO 실내 미리보기, 조명 ${lightValue}%, 선쉐이드 ${shade ? "닫힘" : "열림"}`;
      }
      const context = document.querySelector(".cabin-context");
      if (context) context.style.setProperty("--cabin-shell-brightness", String(0.94 + clamp(lightValue, 0, 100) / 100 * 0.06));
      const svg = document.querySelector("#content .rendered-seat");
      if (!svg) return null;
      const lean = clamp(seatValue, 0, 30), angle = pose(), back = svg.querySelector(".seat-back-render");
      svg.setAttribute("aria-label", `오른쪽 뒷좌석, 등받이 기울기 ${lean}도`);
      svg.classList.add("cabin-responsive-seat");
      svg.style.setProperty("--cabin-product-brightness", String(lightValue <= 50 ? 0.78 + clamp(lightValue, 0, 50) / 50 * 0.22 : 1 + (clamp(lightValue, 50, 100) - 50) / 50 * 0.05));
      const halo = svg.querySelector('ellipse[fill="url(#lounge-floor)"]');
      if (halo) {
        halo.classList.add("cabin-floor-halo");
        halo.style.opacity = String(0.35 + clamp(lightValue, 0, 100) / 100 * 0.65);
      }
      if (back) {
        back.style.transformOrigin = "264.5px 390px";
        back.style.transform = `rotate(${angle}deg)`;
      }
      const arc = svg.querySelector(".seat-angle");
      if (arc) arc.setAttribute("d", `M264.5 262A127 127 0 0 0 ${264.5 - 127 * Math.sin(lean * Math.PI / 180)} ${389 - 127 * Math.cos(lean * Math.PI / 180)}`);
      const degree = svg.querySelector(".seat-degree");
      if (degree) degree.textContent = lean + "°";
      const radians = angle * Math.PI / 180;
      const anchorX = 264.5 + (365 - 264.5) * Math.cos(radians) - (235 - 390) * Math.sin(radians);
      const anchorY = 390 + (365 - 264.5) * Math.sin(radians) + (235 - 390) * Math.cos(radians);
      const callout = svg.querySelector(".seat-callout-line"), anchor = svg.querySelector(".seat-callout-anchor");
      if (callout) callout.setAttribute("d", `M${anchorX.toFixed(2)} ${anchorY.toFixed(2)}L440 235H468`);
      if (anchor) {
        anchor.setAttribute("cx", anchorX);
        anchor.setAttribute("cy", anchorY);
      }
      return back;
    }
    render = function(...args) {
      const oldBack = document.querySelector("#content .seat-back-render"), oldAngle = visibleAngle(oldBack);
      const oldTemp = document.querySelector("#content .temperature .metric")?.textContent;
      const oldShade = document.querySelector("#content .shade-preview")?.dataset.closed;
      detailAnimations.forEach((animation) => animation?.cancel());
      detailAnimations = [];
      angleAnimation?.cancel();
      numberAnimation?.cancel();
      const result = coreRender.apply(this, args), back = update();
      if (back && oldAngle !== null && Math.abs(oldAngle - pose()) > 0.01 && !disabled()) {
        angleAnimation = back.animate?.([{ transform: `rotate(${oldAngle}deg)` }, { transform: `rotate(${pose()}deg)` }], { duration: 600, easing: "cubic-bezier(.2,.75,.2,1)" });
        const position = (a) => {
          const radians = a * Math.PI / 180;
          return [264.5 + 100.5 * Math.cos(radians) + 155 * Math.sin(radians), 390 + 100.5 * Math.sin(radians) - 155 * Math.cos(radians)];
        };
        const [fromX, fromY] = position(oldAngle), [toX, toY] = position(pose());
        const line = document.querySelector(".seat-callout-line"), anchor = document.querySelector(".seat-callout-anchor");
        if (line) detailAnimations.push(line.animate?.([{ d: `path('M${fromX} ${fromY}L440 235H468')` }, { d: `path('M${toX} ${toY}L440 235H468')` }], { duration: 600, easing: "cubic-bezier(.2,.75,.2,1)" }));
        if (anchor) detailAnimations.push(anchor.animate?.([{ transform: `translate(${fromX - toX}px,${fromY - toY}px)` }, { transform: "translate(0px,0px)" }], { duration: 600, easing: "cubic-bezier(.2,.75,.2,1)" }));
      }
      const number = document.querySelector("#content .temperature .metric");
      if (number && oldTemp !== void 0 && oldTemp !== number.textContent && ["temp-up", "temp-down"].includes(action) && !disabled()) {
        numberAnimation = number.animate?.([{ opacity: 0.45, transform: `translateY(${action === "temp-up" ? 2 : -2}px)` }, { opacity: 1, transform: "translateY(0)" }], { duration: 180, easing: "cubic-bezier(.2,.75,.2,1)" });
      }
      const dial = document.querySelector(".temperature-dial .dial-value");
      if (dial && oldTemp && parseFloat(oldTemp) !== temp && !disabled()) detailAnimations.push(dial.animate?.([{ strokeDasharray: `${(parseFloat(oldTemp) - 18) * 10} 100` }, { strokeDasharray: `${(temp - 18) * 10} 100` }], { duration: 380, easing: "cubic-bezier(.2,.75,.2,1)" }));
      const sheet = document.querySelector(".shade-preview .shade-sheet"), hem = document.querySelector(".shade-preview .shade-hem");
      const windowShade = document.querySelector(".cabin-window-shade");
      if (windowShade && oldShade !== void 0 && oldShade === "true" !== shade && !disabled()) detailAnimations.push(windowShade.animate?.([{ opacity: oldShade === "true" ? 0.88 : 0 }, { opacity: shade ? 0.88 : 0 }], { duration: 500, easing: "cubic-bezier(.2,.75,.2,1)" }));
      if (sheet && oldShade !== void 0 && oldShade === "true" !== shade && !disabled()) {
        detailAnimations.push(sheet.animate?.([{ transform: `scaleY(${oldShade === "true" ? 1 : 7 / 38})` }, { transform: `scaleY(${shade ? 1 : 7 / 38})` }], { duration: 500, easing: "cubic-bezier(.2,.75,.2,1)" }));
        detailAnimations.push(hem.animate?.([{ transform: `translateY(${oldShade === "true" ? 0 : -31}px)` }, { transform: `translateY(${shade ? 0 : -31}px)` }], { duration: 500, easing: "cubic-bezier(.2,.75,.2,1)" }));
      }
      return result;
    };
    document.addEventListener("click", (event) => {
      const next = event.target.closest?.("button")?.dataset.action || "";
      action = next;
      queueMicrotask(() => {
        if (action === next) action = "";
      });
    }, true);
    document.addEventListener("input", (event) => {
      if (!["seat", "light"].includes(event.target.dataset.range)) return;
      if (event.target.dataset.range === "seat") {
        angleAnimation?.cancel();
        angleAnimation = null;
      }
      update();
      const message = document.querySelector("#agent-status .agent-message");
      if (typeof updateSeroAgentMessage === "function") updateSeroAgentMessage();
      else if (message && typeof agentMessage === "function") message.textContent = agentMessage();
    });
    preference.addEventListener?.("change", () => {
      if (preference.matches) {
        angleAnimation?.cancel();
        numberAnimation?.cancel();
        detailAnimations.forEach((a) => a?.cancel());
        update();
      }
    });
    window.addEventListener("pagehide", () => {
      angleAnimation?.cancel();
      numberAnimation?.cancel();
      detailAnimations.forEach((a) => a?.cancel());
    });
    update();
    return true;
  };
})();
