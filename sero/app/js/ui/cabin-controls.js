/* ================================================================
   호 다이얼 끌기와 슬라이더 읽기 문구
   ----------------------------------------------------------------
   차량 환경의 호 다이얼(templates.js arcDial)을 포인터로 끌어 값을 바꾼다.
     · 좌석: 다이얼 안의 슬라이더 값을 바꾸고 input 이벤트를 보낸다 (키보드 화살표도 슬라이더가 그대로 받는다)
     · 온도: 끄는 동안은 손잡이·수치만 미리 움직이고, 놓으면 − / + 버튼을 눌러 app.js의 온도 처리를 그대로 쓴다
   조명은 세로 슬라이더를 그대로 끈다(브라우저 기본 동작). 슬라이더의 aria-valuetext도 여기서 갱신한다.

   CODE INDEX
   01. GEOMETRY              (포인터 위치 → 호 위 비율 0~1)
   02. DRAG                  (좌석·조명·온도별 반영)
   03. LISTENERS             (포인터, 입력)
   ================================================================ */
(() => {
  /* ── 01. GEOMETRY ────────────────────────────────────────────── */
  // svg data-arc="cx cy from to": 회전 중심과 각도 범위(위쪽 0°, 오른쪽 +). 포인터의 각도를 from~to 사이 비율로 바꾼다.
  function ratioAt(svg, event) {
    const rect = svg.getBoundingClientRect(), box = svg.viewBox.baseVal;
    const scale = Math.min(rect.width / box.width, rect.height / box.height);
    const left = rect.left + (rect.width - box.width * scale) / 2, top = rect.top + (rect.height - box.height * scale) / 2;
    const [cx, cy, from, to] = svg.dataset.arc.split(" ").map(Number);
    const x = (event.clientX - left) / scale - cx, y = cy - (event.clientY - top) / scale;
    const deg = Math.atan2(x, Math.max(y, -Math.abs(x))) * 180 / Math.PI;
    return Math.min(1, Math.max(0, (deg - from) / (to - from)));
  }

  /* ── 02. DRAG ────────────────────────────────────────────────── */
  let drag = null;
  function paint(dial, ratio) {
    dial.style.setProperty("--ratio", ratio);
    dial.querySelectorAll(".arc-ticks line").forEach((t) => t.classList.toggle("on", Number(t.dataset.at) <= ratio + 1e-6));
  }
  function update(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const ratio = ratioAt(drag.svg, event);
    if (drag.input) {
      const input = drag.input, value = Math.round(Number(input.min) + ratio * (Number(input.max) - Number(input.min)));
      if (Number(input.value) !== value) {
        input.value = String(value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    } else {
      // 온도: 1° 단위로 미리 보여주기
      drag.target = Math.round(TEMP_RANGE[0] + ratio * (TEMP_RANGE[1] - TEMP_RANGE[0]));
      paint(drag.dial, (drag.target - TEMP_RANGE[0]) / (TEMP_RANGE[1] - TEMP_RANGE[0]));
      const value = drag.dial.closest(".setting")?.querySelector(".metric");
      if (value) value.firstChild.textContent = String(drag.target);
    }
  }
  document.addEventListener("pointerdown", (event) => {
    const dial = event.target.closest('.arc-dial[data-dial="seat"], .arc-dial[data-dial="temp"]');
    if (!dial || event.button !== 0 || event.target.closest("button")) return;
    event.preventDefault();
    const input = dial.querySelector("input[data-range]");
    input?.focus({ preventScroll: true });
    drag = { dial, input, svg: dial.querySelector("svg"), pointerId: event.pointerId, target: null };
    dial.setPointerCapture(event.pointerId);
    update(event);
  });
  document.addEventListener("pointermove", (event) => {
    if (drag) update(event);
  });
  const finish = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { input, target } = drag;
    drag = null;
    if (input) input.dispatchEvent(new Event("change", { bubbles: true }));
    else if (target !== null && typeof temp !== "undefined") {
      // 놓은 온도까지 − / + 를 눌러 맞춘다 (누를 때마다 다시 그려지므로 매번 새로 찾는다)
      for (let guard = 0; temp !== target && guard < 20; guard++) document.querySelector(`[data-action="${target > temp ? "temp-up" : "temp-down"}"]`)?.click();
    }
  };
  document.addEventListener("pointerup", finish);
  document.addEventListener("pointercancel", finish);

  /* ── 03. LISTENERS ───────────────────────────────────────────── */
  document.addEventListener("input", (event) => {
    const input = event.target;
    if (input.dataset.range === "seat") input.setAttribute("aria-valuetext", input.value + "도");
    if (input.dataset.range === "light") input.setAttribute("aria-valuetext", input.value + "퍼센트");
  });
})();

/* v487: 차량 환경 상자 전체 슬라이더(휴대폰 mobile.js와 같은 방식) — 누른 자리로 튀지 않고 끈 만큼만(1:1).
   끄는 동안 값과 실내 사진(조명 밝기)이 바로 바뀌고, 손을 떼면 다시 그린다(remote-bridge가 휴대폰에 보냄). 키보드 화살표도 받는다 */
(() => {
  let hs = null;
  const set = (el, ratio) => {
    const r = Math.max(0, Math.min(1, ratio)), min = +el.dataset.min, max = +el.dataset.max, v = Math.round(min + r * (max - min));
    if (el.dataset.envHs === "seat") seatValue = v; else lightValue = v;
    preset = "직접 설정"; presetKind = "manual";
    el.style.setProperty("--v", r.toFixed(4)); el.setAttribute("aria-valuenow", v);
    el.querySelectorAll("[data-env-hs-value]").forEach((n) => n.textContent = v);
    document.querySelector(".stage-environment .env-photo")?.style.setProperty("--light", lightValue / 100);
  };
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.("[data-env-hs]");
    if (el) { hs = { el, x: e.clientX, base: +getComputedStyle(el).getPropertyValue("--v"), w: el.getBoundingClientRect().width }; el.classList.add("dragging"); }
  });
  addEventListener("pointermove", (e) => { if (hs) set(hs.el, hs.base + (e.clientX - hs.x) / hs.w); });
  addEventListener("pointerup", () => { if (hs) { hs.el.classList.remove("dragging"); hs = null; render(); } });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest?.("[data-env-hs]"), d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!d || !el) return; e.preventDefault();
    const min = +el.dataset.min, max = +el.dataset.max;
    set(el, (+el.getAttribute("aria-valuenow") + d - min) / (max - min)); render();
  });
})();
