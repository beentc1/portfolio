/* ================================================================
   SERO 모바일 화면 — 휴대폰 전용 UI (지도 + 바텀 시트)
   ----------------------------------------------------------------
   뼈대: 지도가 화면 전체에 깔리고, 아래 시트를 엄지로 끌어올려 조작한다. 탭 막대가 없다 —
        여정 단계에 따라 시트 내용이 바뀌고, 목적지·차량 환경은 시트의 타일을 눌러 들어갔다가 ‹ 로 돌아온다.
   휴대폰용으로 새로 만든 부품: 끌어올리는 시트 · 밀어서 실행(출발·다시 출발·문 열기) · 빠른 조작 타일 ·
        온도 눈금자 · 가로 슬라이더(좌석·조명) · 조작 타일 · 검색 결과 줄(+몇 분) · 긴급 단계 점
   원본에서 가져오는 재료: 실제 지도(live-map) · 실내 그림(가리개·조명 반응) · 문 열린 차 그림 · 아이콘 · 색·글꼴 토큰 ·
        긴급 단계 목록·결제 단계 체크 · 앱 동작(data-action) — 그래서 디스플레이와 그대로 맞물린다.

   CODE INDEX
   01. PARTS        (지도 바탕 · 시트 · 밀어서 실행 · 타일 · 수치)
   02. HOME         (탑승 · 주행 · 긴급 · 도착 · 내린 뒤)
   03. PLACES       (목적지: 지도 미리보기 + 검색 + 결과 / 비교)
   04. CABIN        (차량 환경)
   05. INSTALL
   ================================================================ */
(() => {
  /* ── 01. PARTS ───────────────────────────────────────────────── */
  const CAR = { ...screenViews };
  const parse = (html) => { const t = document.createElement("template"); t.innerHTML = html; return t.content; };
  const pick = (root, sel) => root.querySelector(sel)?.outerHTML || "";
  const esc = (s) => escapeHTML(String(s));
  window.seroMobileUI = window.seroMobileUI || { picked: false, snap: "peek", payOpen: false };
  const ui = window.seroMobileUI;
  // 지도 바탕: 원본 지도 마크업(live-map이 실제 지도를 붙인다). 시트가 가리지 않는 위쪽 영역에 경로가 맞춰진다
  const mapBg = (root, sel, tone = "") => `<div class="m-mapbg ${tone}">${pick(root, sel)}<i class="m-mapfade" aria-hidden="true"></i></div>`;
  const page = (name, bg, sheet) => `<div class="new-stage m-page stage-${name}">${bg}${sheet}</div>`;
  // 바텀 시트: 손잡이 + 늘 보이는 부분(main) + 끌어올리면 보이는 부분(more)
  const sheet = (cls, main, more = "") => `<section class="m-bs ${cls}" data-snap="${ui.snap}"><div class="m-bs-grab" data-m-grab><i></i></div><div class="m-bs-main">${main}</div>${more ? `<div class="m-bs-more">${more}</div>` : ""}</section>`;
  // 밀어서 실행: 손잡이를 끝까지 밀면 안에 숨긴 원본 버튼(data-action)을 누른다 — 실수로 눌리면 안 되는 동작용
  const slide = (action, label, tone = "") => `<div class="m-slide ${tone}" data-m-slide><button class="m-slide-real" data-action="${action}" tabindex="-1" aria-hidden="true"></button>` +
    `<span class="m-slide-fill" aria-hidden="true"></span><span class="m-slide-label">${label}</span><span class="m-slide-knob" role="button" tabindex="0" aria-label="${label}">${icon("arrow")}</span></div>`;
  const tile = (attrs, ic, label, value, on = false) => `<button class="m-tile${on ? " on" : ""}" ${attrs}><span class="m-tile-ic">${icon(ic)}</span><span class="m-tile-label">${label}</span><b class="m-tile-value">${value}</b></button>`;
  // 여정 수치: 도착 예정과 예상 요금은 손님에게 같은 무게 — 똑같은 두 칸(라벨 위·숫자 아래, 같은 크기). size: "l" 탑승 / "m" 주행
  // v427: 출발 / 현재(지금 달리는 길) / (경유지) / 목적지 — 차 화면 journeyTimeline과 같은 줄
  const timeline = () => {
    const rows = [["past", "출발", tripOrigin.name, JOURNEY.depart], ["now", "현재", trip.route?.road || "", "지금"]];
    if (trip.stopover) rows.push(["stop", "경유지", trip.stopover, ""]);
    rows.push(["dest", "목적지", trip.name, ""]);   // v92: 목적지 시각 삭제 — 아직 도착 전이고, 위 도착 예정과 겹친다(사용자)
    return `<ol class="m-jt" aria-label="이동 경로">` + rows.map(([k, label, name, time]) => `<li class="m-jt-row m-jt-${k}"><i aria-hidden="true"></i><span class="m-jt-label">${label}</span><b class="m-jt-name">${esc(name)}</b><span class="m-jt-time">${time}</span></li>`).join("") + `</ol>`;
  };
  const tripLine = (t, size = "l") => `<dl class="m-figs ${size}"><div><dt>예상 요금</dt><dd>${money(t.fare)}<small>원</small></dd></div><div class="m-figs-eta"><dt>도착 예정</dt><dd>${t.eta}</dd></div></dl>`;   // v57: 차와 같이 요금 왼쪽 · 도착 예정 오른쪽(오른쪽 정렬)
  // 바뀌는 값 비교: 지금 → 바뀐 뒤를 같은 줄에, 달라지는 만큼을 끝에 세운다
  const change = (t, was) => `<dl class="m-change">` +
    `<div><dt>도착</dt><dd class="was">${was.eta}</dd><dd class="arrow">${icon("arrow")}</dd><dd class="now">${t.eta}</dd><dd class="delta">${t.minutes - was.minutes > 0 ? "+" : ""}${t.minutes - was.minutes}분</dd></div>` +
    `<div><dt>요금</dt><dd class="was">${money(was.fare)}</dd><dd class="arrow">${icon("arrow")}</dd><dd class="now">${money(t.fare)}원</dd><dd class="delta">${signedMoney(t.fare - was.fare)}원</dd></div></dl>`;
  const row = (attrs, ic, label, sub = "") => `<button class="m-rowbtn" ${attrs}><span class="m-rowbtn-ic">${icon(ic)}</span><span class="m-rowbtn-copy"><b>${label}</b>${sub ? `<span>${sub}</span>` : ""}</span>${icon("chevron")}</button>`;
  const stopTag = () => trip.stopover ? `<em class="m-tag">${esc(trip.stopover)} 경유</em>` : "";
  const liveMap = (c) => mapBg(c, ".live-map-root");
  const PRESETS = [["기본", "car"], ["집중", "light"], ["휴식", "seat"]];   // 원본 기본 설정 세 가지(값은 원본 앱이 정한다)

  /* ── 02. HOME ────────────────────────────────────────────────── */
  // v297 승객 확인: 차 화면에 입력할 번호를 크게 보여 준다. 차에서 확인되면 같이 넘어간다
  function verify() {
    // v45: 차 그림 대신 승객과 차가 같은 자리에 겹친 확대 지도 — 다음 화면(탑승 확인)과 같은 지도 바탕으로 이어진다
    const pickupMap = (typeof seroCityMap === "function" ? seroCityMap({ compact: true }) : "").replace(   // v416: 지도 스크립트보다 먼저 그려질 때 오류(seroCityMap is not defined)가 나던 것 — 차 화면 templates.js와 같은 확인
      '<div class="live-map-root', '<div data-map-focus="pickup" class="live-map-root');
    return page("verify", `<div class="m-mapbg m-pickup">${pickupMap}<i class="m-mapfade" aria-hidden="true"></i></div>`, sheet("m-home m-pin",
      `<h2 class="m-title">차량에 탑승 후 아래<br>PIN 번호를 입력해 주세요.</h2>` +
      `<p class="m-pin-code" data-m-pin aria-label="PIN 번호 ${pin.split("").join(" ")}"><span>${pin.slice(0, 3)}</span><span>${pin.slice(3)}</span></p>` +
      `<p class="m-pin-note">입력하면 자동으로 넘어가요.</p>`));
  }
  function start() {
    const c = parse(CAR.start());
    return page("start", liveMap(c), sheet("m-home",
      `<h2 class="m-title m-dest-title">${icon("pinFill")}${esc(trip.name)}${stopTag()}</h2><p class="m-sub">${esc(trip.address || "")}</p>` +
      `<div class="m-jt-fare">${tripLine(trip, "m")}</div>` +   // v431: 탑승 확인도 파란 요금·도착 카드(주행과 같은 것)
      slide("start-ride", "밀어서 출발"),
      row('data-screen="edit"', "route", "목적지 변경", "출발 전에도 변경할 수 있어요.") + row('data-screen="environment"', "climate", "차량 환경", "온도, 좌석, 조명을 바꿀 수 있어요.")));
  }
  function driving() {
    const c = parse(CAR.driving()), r = routeDetails(), p = movingProgress();
    const turn = r.nextTurn === "우회전" ? "turnRight" : r.nextTurn === "좌회전" ? "turnLeft" : "straight";
    // v57: 순서 = 목적지 → 도착 정보(요금·도착 예정·진행) → 환경 조절(타일), 다음 안내는 v60부터 지도 위 상자. 목적지 변경·정차 요청은 시트를 올리면(사용자)
    // v60: 다음 안내(좌회전 등)는 시트에서 빼서 지도 왼쪽 위 상자로 — 차 화면의 안내 박스와 같은 역할
    const navBox = `<div class="m-navbox" role="status"><span class="m-navbox-ic">${icon(turn)}</span><div><b data-m-dist>${r.nextDistance}m 앞 ${esc(r.nextTurn)}</b><span>${esc(r.waypoint)} 방면</span></div></div>`;
    return page("driving", liveMap(c) + navBox, sheet("m-home",
      // v427: 차 화면과 같은 구성(사용자) — 출발·현재·목적지 타임라인(시트 위, 상자 없음) + 파란 요금·도착 카드. 진행 막대·남은 거리는 뺐다
      `<div class="m-journey"><h2 class="m-title m-dest-title">${icon("pinFill")}${esc(trip.name)}${stopTag()}</h2><p class="m-sub">${esc(trip.address || "")}</p>` +
      `<div class="m-jt-fare">${tripLine(trip, "m")}</div>` + timeline() + `</div>`,   // v85: 파란 요금·도착 카드를 위, 타임라인을 아래로(사용자)
      // 시트를 올리면: 목적지 변경 / 차량 환경 / 정차 요청(모두 같은 줄 모양)
      row('data-screen="edit"', "route", "목적지 변경", "다른 곳으로 바꾸거나 경유지를 넣을 수 있어요.") +
      // v88: 온도·좌석·음악 타일 대신 탑승 확인과 같은 "차량 환경" 줄(사용자)
      row('data-screen="environment"', "climate", "차량 환경", "온도, 좌석, 조명을 바꿀 수 있어요.") +
      row(`data-action="safe-stop" aria-pressed="${stopRequested}"`, "stop", stopRequested ? "정차 요청 중" : "정차 요청", stopRequested ? "누르면 요청을 취소할 수 있어요." : "가까운 안전한 곳을 찾아 세워요.")));
  }
  function situation() {
    const c = parse(CAR.situation());
    // v93: 주행 시트와 같은 구조(사용자) — 제목(핀만 빨강) + 회색 안내 한 줄(차 장면의 지침 문구) + 타임라인과 같은 점·선 단계 목록 + 버튼.
    //   분홍 지도·빨간 아이콘 상자·분홍 안내 상자·진행 막대는 뺐다. 단계 목록은 mobile.js paintHalt가 차가 보낸 진행으로 채운다
    return page("situation", mapBg(c, ".live-map-root"), sheet("m-home m-halt",
      `<h2 class="m-title m-dest-title m-halt-title">${icon("pinFill")}<span data-m-halt-title>${esc(routeDetails().road)}에 정차</span></h2>` +
      `<p class="m-sub" data-m-halt-sub>문을 열지 말고 벨트를 맨 채 기다려 주세요.</p>` +
      `<ol class="m-jt m-hsteps" data-m-steps aria-label="진행 단계"></ol>` +
      // v94: 차와 같은 방식 — 상담원 연결 버튼 하나, 재출발 준비가 끝나면 옆에 같은 크기의 다시 출발하기(mobile.js paintHalt가 넣는다)
      `<div class="m-acts m-halt-acts" data-m-halt-acts><button class="btn outline" data-action="support" aria-pressed="${supportRequested}">${icon("support")}${supportRequested ? "연결 요청 중" : "상담원 연결"}</button></div>` +
      // 원본 단계 목록은 진행을 읽어 가는 원천이라 남기되 보이지 않게
      `<div class="m-halt-src" hidden aria-hidden="true">${pick(c, ".halt-body")}</div>`));
  }
  // v305: 차 화면과 같은 순서 — 한마디 · 출발/도착/소요 시간 · 결제. 결제가 끝나면 문·트렁크, 이용 종료를 누르면 마무리
  // v106: 도착 결제 위쪽 = 차 옆모습 대신 뒷좌석에서 본 열린 문과 도착지 사진(arrival-door.jpg, 사용자)
  function arrival() {   // v112: 영수증 구조(차와 같은 CAR._finReceipt) — 제목 / 큰 금액 / 굵은 두 줄 / 옅은 세 줄 / 할 일 상자
    const [title, note] = CAR._arrivalCopy();
    const marker = `<i class="payment-inline" hidden></i>`;   // 원본 결제 처리: 화면에 결제 칸이 있으면 대화상자를 따로 띄우지 않는다
    return page("arrival", `<div class="m-exit m-pincar m-arrive-photo"><img src="assets/images/scenes/arrival-door.jpg" alt="문이 열린 SERO 뒷좌석에서 본 도착지 건물 입구"></div>`, sheet("m-home m-pin m-arrived m-rc",
      `<h2 class="m-title">${CAR._markName(title)}</h2><p class="m-pin-note">${esc(note).replace(/\n/g, "<br>")}</p>` + CAR._finReceipt("phone") + marker));
  }

  /* ── 03. PLACES ──────────────────────────────────────────────── */
  // 검색 결과 줄: 장소 이름·주소만. v409: 줄마다 붙던 "+N분 / HH:MM 도착" 미리보기 삭제(사용자) — 고르면 비교 시트에서 본다
  window.seroMobileResults = function() {
    const q = destinationQuery.replace(/\s/g, "");
    const list = Object.entries(destinations).filter(([id, d]) => id !== trip.id && (q || !savedPlaces.includes(id)) && (d.name + d.address).replace(/\s/g, "").includes(q));
    if (!list.length) return `<p class="m-empty">검색 결과가 없어요.<br>다른 장소로 검색해 주세요.</p>`;
    return list.map(([id, d]) => `<button class="m-result" data-destination="${id}"><span class="m-place-ic">${icon(id === "home" ? "home" : id === "work" ? "work" : "pin")}</span><span class="m-result-copy"><b>${esc(d.name)}</b><span>${esc(d.address)}</span></span></button>`).join("");
  };
  function edit() {
    const c = parse(CAR.edit()), chosen = ui.picked && hasEditSelection() && selectedDestination !== trip.id, t = chosen ? candidateTrip() : null;
    const top = `<div class="m-topbar"><button class="m-back" data-screen="driving" aria-label="돌아가기">${icon("chevron")}</button></div>`;
    const search = `<h2 class="m-title">목적지를 어디로 변경할까요?</h2><label class="m-search">${icon("search")}<input id="destination-search" type="search" autocomplete="off" aria-label="목적지 검색" placeholder="장소, 주소 검색" value="${esc(destinationQuery)}"></label>` + placePresets();
    // 원본 입력 처리가 찾는 칸(선택 내용·주 버튼) — 화면에는 안 보인다
    const compat = `<div class="edit-panel" hidden><div class="selection-details"></div><button class="btn primary"></button></div>`;
    const body = chosen
      ? `<ol class="change-places"><li class="from"><span>현재 목적지</span><b>${esc(trip.name)}</b></li><li class="to"><span>변경 후 목적지</span><b>${esc(t.name)}</b></li></ol>` + change(t, trip) +
        `<div class="m-acts stack"><button class="btn primary" data-action="apply-trip">이 목적지로 변경</button>` +
        (trip.stopover ? "" : `<button class="btn outline" data-action="apply-as-stop">경유지로 들르기</button>`) +
        `<button class="m-textbtn" data-m-close>다른 장소 보기</button></div>`
      : search +
        (trip.stopover ? row('data-action="add-stop"', "minus", `${esc(trip.stopover)} 경유 빼기`) : "") +
        `<div class="m-results" id="destination-results">${window.seroMobileResults()}</div>`;
    return page("edit", mapBg(c, ".live-map-root") + top, sheet(chosen ? "m-compare" : "m-places", body + compat));
  }

  /* ── 04. CABIN ───────────────────────────────────────────────── */
  const hslide = (key, label, ic, value, max, unit) =>
    `<div class="m-hs" data-m-hs="${key}" data-max="${max}" style="--v:${(value / max).toFixed(4)}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}">` +
    // v57: 상자 전체가 슬라이더 — 채워진 만큼 어두운 면이 차오르고, 그 위 글자는 흰색(같은 줄을 한 번 더 겹쳐 잘라 보인다)
    `<span class="m-hs-line">${icon(ic)}<b>${label}</b><em><span data-m-hs-value>${value}</span>${unit}</em></span>` +
    `<span class="m-hs-on" aria-hidden="true"><span class="m-hs-line">${icon(ic)}<b>${label}</b><em><span data-m-hs-value>${value}</span>${unit}</em></span></span></div>`;
  function environment() {
    // v417: 차 카드 그림(휴대폰엔 안 씀)은 읽기 전에 뺀다 — 그대로 읽으면 그림 4장을 받아 왔다
    const c = parse(CAR.environment().replace(/<span class="env-art[^"]*"[^>]*>\s*<img[^>]*>\s*<\/span>/g, "")), manual = presetKind === "manual", idx = PRESETS.findIndex(([n]) => presetKind === "builtin" && n === preset);
    const top = `<div class="m-topbar clear"><button class="m-back" data-screen="driving" aria-label="돌아가기">${icon("chevron")}</button></div>`;
    return page("environment", `<div class="m-cabin">${pick(c, ".generated-cabin")}</div>` + top, sheet("m-env",
      `<div class="m-seg" data-manual="${manual || idx < 0}" role="group" aria-label="환경 설정"><i class="m-seg-pill" style="--i:${Math.max(0, idx)}"></i>${PRESETS.map(([n]) => `<button data-preset="${n}" aria-pressed="${presetKind === "builtin" && preset === n}">${n}</button>`).join("")}</div>` +
      `<div class="m-temp"><span class="m-temp-label">${icon("climate")}실내 온도</span><button class="m-step" data-action="temp-down" aria-label="1도 낮추기" ${temp <= TEMP_RANGE[0] ? "disabled" : ""}>${icon("minus")}</button><b class="setting-value" data-m-temp>${temp}<small>°C</small></b><button class="m-step" data-action="temp-up" aria-label="1도 높이기" ${temp >= TEMP_RANGE[1] ? "disabled" : ""}>${icon("plus")}</button></div>` +
      // v55: 차 화면처럼 — 온도만 어둡고 크게, 나머지(좌석·조명 슬라이더, 햇빛 가리개 토글)는 같은 크기 한 줄씩. 그림·'열림' 글자 없음
      `<div class="m-hsgroup">${hslide("seat", "좌석 기울기", "seat", seatValue, SEAT_RANGE[1], "°")}${hslide("light", "조명", "light", lightValue, 100, "%")}` +
      `<button class="m-hs m-shade" data-action="shade" aria-pressed="${shade}" aria-label="햇빛 가리개 ${shade ? "올리기" : "내리기"}"><span class="m-hs-line">${icon("window")}<b>햇빛 가리개</b><span class="switch${shade ? " on" : ""}" aria-hidden="true"><i></i></span></span></button></div>`));
  }

  /* ── 05. INSTALL ─────────────────────────────────────────────── */
  Object.assign(screenViews, { verify, start, driving, situation, arrival, edit, environment });
})();
