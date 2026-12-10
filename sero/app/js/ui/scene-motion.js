/* ================================================================
   문 열림 크로스페이드
   ----------------------------------------------------------------
   도착 화면에서 문이 열리거나 닫히면 이전 차량 그림(.exit-object>.arrival-graphic)을 겹쳐 두고 0.38초 동안 서서히 바꾼다.

   CODE INDEX
   01. INSTALL               (render 감싸기와 크로스페이드)
   ================================================================ */
(() => {
  let installed = false;
  window.installSeroSceneMotion = function() {
    if (installed || typeof render !== "function") return;
    installed = true;
    const core = render, preference = matchMedia("(prefers-reduced-motion:reduce)");
    let lastDoor = doors;
    render = function(...args) {
      const changed = lastDoor !== doors, old = current === "arrival" && changed ? document.querySelector(".exit-object>.arrival-graphic") : null;
      const animate = old && !preference.matches && document.documentElement.dataset.capture !== "true" && typeof old.animate === "function";
      const prior = animate ? old.cloneNode(true) : null;
      const result = core.apply(this, args);
      lastDoor = doors;
      if (prior) {
        const next = document.querySelector(".exit-object>.arrival-graphic"), host = next?.parentElement;
        if (next && host) {
          prior.setAttribute("aria-hidden", "true");
          prior.removeAttribute("role");
          Object.assign(prior.style, { position: "absolute", inset: "0", pointerEvents: "none" });
          host.appendChild(prior);
          // v231: 문 열린 그림이 살짝 다가오며 차오르고, 하차 방향 선이 차에서 보도 쪽으로 그어진다
          const timing = { duration: 640, easing: "cubic-bezier(.3,0,.2,1)" };
          next.animate([{ opacity: 0, transform: "scale(.985)" }, { opacity: 1, transform: "none" }], timing);
          const curve = next.querySelector(".exit-path.open .exit-curve"), head = next.querySelector(".exit-path.open .exit-head");
          curve?.animate([{ clipPath: "inset(0 100% 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 700, delay: 260, easing: "cubic-bezier(.3,0,.2,1)", fill: "backwards" });
          head?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 860, fill: "backwards" });
          next.querySelector(".callout.mini.active .callout-ring")?.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.25)", opacity: 1, offset: .6 }, { transform: "scale(1)", opacity: 1 }], { duration: 700, delay: 200, easing: "ease-out", fill: "backwards" });
          prior.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.catch(() => {
          }).finally(() => prior.remove());
        }
      }
      return result;
    };
  };
})();
