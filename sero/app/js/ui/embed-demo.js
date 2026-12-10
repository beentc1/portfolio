/* ================================================================
   SERO 임베드 데모 — ?embed&demo 로 열렸을 때만 동작한다.
   ----------------------------------------------------------------
   쇼잉 페이지의 실내 목업(작게 보이는 화면) 안에서도 움직임이 분명히 보이도록,
   화면마다 실제 버튼을 차례로 눌러 큰 상태 변화를 반복한다. 실제 이벤트 처리기를 그대로 쓰므로
   UI가 바뀌어도 이 파일은 버튼(data-*) 이름만 맞으면 된다.
     start   : 탑승 확인 → [출발하기] → 주행 화면 → 다시 탑승 확인
     edit    : 검색 결과를 차례로 골라 경로 미리보기와 전/후 비교가 바뀐다
   ================================================================ */
(() => {
  const params = new URLSearchParams(location.search);
  if (!params.has("embed")) return;
  // v134: 다른 페이지 안에 끼워 넣었을 때는 포커스를 절대 가져가지 않는다.
  // (화면 전환 때 제목·버튼에 포커스를 옮기는 접근성 동작이 바깥 페이지의 키보드 입력을 빼앗았다)
  HTMLElement.prototype.focus = function () {};
  SVGElement.prototype.focus = function () {};
  document.activeElement?.blur?.();
  if (!params.has("demo")) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s) => document.querySelector(s);
  const press = (s) => { const el = q(s); if (el && !el.disabled) { el.click(); return true; } return false; };
  const first = location.hash.slice(1) || "start";

  const loops = {
    async start() {
      for (;;) {
        await sleep(3200);
        press('[data-action="start-ride"]');
        await sleep(6500);
        if (typeof setJourneyPhase === "function") setJourneyPhase("boarding");
        location.hash = "#start";
        await sleep(400);
        if (typeof render === "function") render();
      }
    },
    async edit() {
      let i = 0;
      for (;;) {
        await sleep(2600);
        const opts = [...document.querySelectorAll("button[data-destination]:not([disabled])")];
        if (!opts.length) continue;
        i = (i + 1) % opts.length;
        opts[i].click();
      }
    },
  };
  // 앱이 다 뜬 뒤 시작한다
  const begin = () => (loops[first] || (() => {}))();
  if (document.documentElement.dataset.loading) {
    const wait = setInterval(() => { if (!document.documentElement.dataset.loading) { clearInterval(wait); setTimeout(begin, 800); } }, 200);
  } else setTimeout(begin, 800);
})();
