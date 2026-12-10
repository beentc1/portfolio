/* ================================================================
   주행 ↔ 긴급: 장면 위 조각 이어 쓰기
   ----------------------------------------------------------------
   v305: 주행 중 영상 보기는 뺐다(사용자 요청). 왼쪽 자리는 늘 주행 상황(drive-2d.js)이다.
   주행 ↔ 긴급으로 화면이 다시 그려져도 길 안내 박스(.nav-box)와 위쪽 수치(.drive-hud, v329)는
   새로 만든 것과 바꿔치기하지 않고 원래 요소를 그대로 옮겨 꽂는다 — 사라졌다 나타나지 않고, 줄어들던 숫자도 이어진다.
   ================================================================ */
(() => {
  const PARTS = [".nav-box", ".drive-hud"];
  const kept = {};
  function carry() {
    for (const sel of PARTS) {
      const slot = document.querySelector(`#content :is(.stage-driving, .stage-situation) ${sel}`);
      if (!slot) { if (kept[sel]?.isConnected === false) continue; kept[sel] = null; continue; }
      if (kept[sel] && kept[sel] !== slot && !kept[sel].isConnected) { slot.replaceWith(kept[sel]); continue; }
      kept[sel] = slot;
    }
  }
  new MutationObserver(carry).observe(document.querySelector("#content"), { childList: true, subtree: true });
  carry();
})();
