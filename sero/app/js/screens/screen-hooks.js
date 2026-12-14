/* ================================================================
   SERO 화면 훅 — 렌더 직후 처리와 입력 즉시 반영
   ----------------------------------------------------------------
   rebuild.js에서 화면 템플릿을 뺀 나머지(렌더 후처리, 입력 리스너)를 옮긴 파일.
   render()를 한 번 감싼다. 로드 순서: live-map.js 다음, motion.js 앞. (motion.js가 이 render를 다시 감싼다)

   CODE INDEX
   01. RENDER HOOK            (지도 마운트, Agent 요약 라벨, 이동 정보 스트립)
   02. INPUT LISTENERS        (조명·좌석 입력을 호 다이얼에 즉시 반영, 검색 시 지도 갱신)
   03. ENTRY POINT            (최초 렌더)
   ================================================================ */
(() => {
  /* ── 01. RENDER HOOK ─────────────────────────────────────────── */
  const beforeRender = render;
  let lastShade = null;
  render = function () {
    beforeRender();
    document.querySelector("#device").dataset.visualRevision = "113";
    // 선쉐이드: 다시 그려진 뒤 이전 상태에서 지금 상태로 가림막이 내려오거나 올라가게 한다
    const sc = document.querySelector("#content .shade-control");
    if (sc && lastShade !== null && lastShade !== shade && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      sc.animate([{ "--closed": lastShade ? 1 : 0 }, { "--closed": shade ? 1 : 0 }], { duration: 520, easing: "cubic-bezier(.2,.75,.2,1)" });
    lastShade = sc ? shade : null;
    if (typeof mountSeroMaps === "function") mountSeroMaps();
    // v462: 차량 환경 조절 판 높이 = 오른쪽 타임라인 카드 높이(위끝까지 맞춤, 경유지로 타임라인이 늘어나도 따라간다)
    const envGrid = document.querySelector("#content .stage-environment .environment-grid"), envTl = document.querySelector("#content .stage-environment .journey-timeline");
    if (envGrid && envTl && window.SERO_DEVICE !== "phone") envGrid.style.setProperty("--env-h", envTl.offsetHeight + "px");
    // v231: 탑승 화면에 새로 들어오면 차가 오른쪽에서 전진해 들어와 멈춘다 (같은 화면을 다시 그릴 때는 이미 서 있다)
    const car = document.querySelector("#content .side-figure");
    if (car && lastScreen !== "start" && document.documentElement.dataset.capture !== "true") car.classList.add("is-arriving");
    else if (car && Date.now() - arrivedAt < 4000) {   // v363: 들어오는 시간 3초 + 멈춤 반동   // 들어오는 도중 다시 그려져도 처음부터 다시 하지 않고 이어서
      car.style.setProperty("--since", `-${Date.now() - arrivedAt}ms`);
      car.classList.add("is-arriving");
    }
    if (car && lastScreen !== "start") arrivedAt = Date.now();
    lastScreen = current;
    // v245: 검색 결과가 칸 아래로 더 있으면 끝을 흐리게 — 다 내려 보면 흐림을 걷는다
    const list = document.querySelector("#destination-results");
    if (list) {
      const edge = () => { list.dataset.more = String(list.scrollHeight - list.scrollTop - list.clientHeight > 4); };
      list.addEventListener("scroll", edge, { passive: true });
      requestAnimationFrame(edge);
    }
  };
  let lastScreen = null, arrivedAt = 0;

  const beforeLauncher = renderVoiceLauncher;
  renderVoiceLauncher = function () {
    beforeLauncher();
    const agent = document.querySelector("#agent-status");
    if (!agent) return;
    // 탑승·주행·긴급(주행에서 이어지는 화면)의 여정 수치는 지도 카드에 모으고, 나머지 화면은 Agent에 유지한다.
    const strip = agent.querySelector(".agent-trip");
    strip.hidden = true;   // v116: 도착 예정·요금은 여정 카드(또는 결제 줄) 한 곳에만
    agent.dataset.trip = String(!strip.hidden);
    const labels = strip.querySelectorAll(":scope>div>span");
    if (current === "edit") {
      labels[0].textContent = "현재 도착 예정";
      labels[1].textContent = "현재 예상 요금";
    } else if (["arrived", "ended"].includes(journeyPhase)) {
      labels[0].textContent = "도착 시간";
      labels[1].textContent = "이용 요금";
    }
  };

  /* ── 02. INPUT LISTENERS ─────────────────────────────────────── */
  document.addEventListener("input", (e) => {
    const range = e.target.dataset.range;
    // v115 조절 카드: --v와 눈금(온도), 점 글자(조명)를 값에 맞춘다
    const ctl = e.target.closest(".ctl, .cc");
    // v231 조절 카드: 상태 한마디도 값에 맞춘다
    const cap = ctl?.querySelector(`.cc-caption[data-caption="${range}"]`);
    if (cap && screenViews._ccCaption?.[range]) cap.textContent = screenViews._ccCaption[range](Number(e.target.value));
    // v283: 막대의 위 겹(먹색 위 흰 글자)도 값을 따라간다 (아래 겹 값은 app.js가 바꾼다)
    const mirror = ctl?.querySelector("[data-cc-mirror]"), metric = ctl?.querySelector(".metric");
    if (mirror && metric) mirror.innerHTML = metric.innerHTML;
    if (ctl) {
      const v = (Number(e.target.value) - Number(e.target.min)) / (Number(e.target.max) - Number(e.target.min));
      ctl.style.setProperty("--v", v);
      ctl.querySelectorAll(".arc-ticks line").forEach((t) => t.classList.toggle("on", Number(t.dataset.at) <= v + 1e-6));
      if (range === "seat") ctl.querySelector(".fan-fill")?.setAttribute("d", screenViews._seatFanPath(v));
      if (range === "light") { const d = ctl.querySelector("#light-dots"); if (d) d.innerHTML = screenViews._dotNumber(e.target.value); }
    }
    // 호 다이얼: 손잡이·채운 호(--ratio)와 눈금 진하기를 값에 맞춘다
    if (range === "light") e.target.closest(".light-control")?.style.setProperty("--brightness", Number(e.target.value) / 100);
    if (range === "light") document.querySelector(".generated-cabin")?.style.setProperty("--light", Number(e.target.value) / 100);   // 실내 그림의 빛도 함께
    if (range === "seat") {
      const dial = e.target.closest(".arc-dial"), ratio = Number(e.target.value) / Number(e.target.max);
      dial?.style.setProperty("--ratio", ratio);
      dial?.querySelectorAll(".arc-ticks line").forEach((t) => t.classList.toggle("on", Number(t.dataset.at) <= ratio + 1e-6));
    }
    if (e.target.id === "destination-search" && typeof refreshSeroMapPlaces === "function") refreshSeroMapPlaces();
  });

  /* ── 03. ENTRY POINT ─────────────────────────────────────────── */
  render();
  resize();
})();
