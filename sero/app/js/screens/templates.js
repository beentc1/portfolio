/* ================================================================
   SERO 화면 템플릿 — 6개 화면의 마크업
   ----------------------------------------------------------------
   역할 분담 (같은 정보를 두 곳에 두지 않는다)
     · AI Agent(우측 상단 고정): 지금 상황 메시지 (탑승·주행 외 화면은 도착 예정·요금 포함)
     · 우측 조작 패널: 손님이 직접 조작하는 것
     · 좌측 스테이지: 차량·실내·도로 비주얼과 그 위의 고유 정보(선형 인포그래픽)
   상태 바·Agent와 겹치는 화면 제목은 화면에 보이지 않게(sr-only) 두고, 포커스 이동과 스크린리더에만 쓴다.
   app.js의 render()가 screenViews[current]()를 호출해 #content를 채운다.
   다른 스크립트가 참조하는 셀렉터(아래 [훅] 표시)는 이름을 바꾸면 기능이 끊긴다.

   CODE INDEX
   01. CONFIG / CONSTANTS     (이미지 경로, 장면 좌표, 프리셋)
   02. 공통 조각              (숨김 제목, 장면 그림, 콜아웃, 감지 링, 세로 경로선)
   03. 조작 컴포넌트          (호 다이얼, 좌석 1/4 원, 조명 빛줄기, 프리셋 버튼)
   04. 화면: 탑승 확인        (start)
   05. 화면: 주행 상태        (driving)
   06. 화면: 여정 변경        (edit)
   07. 화면: 차량 환경        (environment)
   08. 화면: 긴급 상황        (situation)
   09. 화면: 도착·하차        (arrival)
   10. 화면 등록              (screenViews)
   ================================================================ */

// 내부 이름이 다른 스크립트의 전역과 겹치지 않도록 즉시 실행 함수로 감싸고 screenViews만 내보낸다.
const screenViews = (() => {
/* ── 01. CONFIG / CONSTANTS ───────────────────────────────────── */
const SCENE_PATH = "assets/images/scenes/";
// [조절값] 장면 이미지 원본 크기. 선형 인포그래픽 SVG는 이 좌표계를 그대로 쓴다.
const SCENE_BOX = { vehicle: [1536, 1024], cabin: [1536, 1024], road: [1670, 941] };
// [조절값] 기본 프리셋(이름·온도·조명). 클릭 시 적용값은 app.js 클릭 핸들러가 정한다.
const BUILTIN_PRESETS = [
  { name: "기본", temp: 22, light: 50, icon: "car" },
  { name: "집중", temp: 22, light: 80, icon: "light" },
  { name: "휴식", temp: 23, light: 20, icon: "seat" },
];
// 좌석·온도 범위는 app.js의 SEAT_RANGE·TEMP_RANGE 하나만 쓴다. (호출 시점에 읽으므로 로드 순서와 무관)

/* ── 02. 공통 조각 ────────────────────────────────────────────── */
const esc = (s) => escapeHTML(String(s));
const label = (s) => `<span class="label">${s}</span>`;
const stage = (name, html) => `<div class="new-stage stage-${name}">${html}</div>`;

// 숨김 제목: 화면 이동 시 포커스를 받는 h1. cls는 motion.js가 찾는 기존 클래스를 함께 붙인다. [훅]
const hiddenTitle = (cls, text) => `<header class="sr-only ${cls}"><h1>${esc(text)}</h1></header>`;

// 장면 그림. 이미지와 같은 좌표계의 SVG를 아래(under: 바닥 링 등)와 위(over: 콜아웃)에 겹친다.
function sceneFigure(name, alt, kind, over = "", under = "") {
  const [w, h] = SCENE_BOX[kind === "road" ? "road" : kind === "cabin" ? "cabin" : "vehicle"];
  const svg = (cls, body) => `<svg class="scene-lines ${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
  // v417: 도로 장면 그림(주행·긴급)은 3D 장면 뒤에서 늘 숨겨져 있다(.ride-sight·.halt-screen > .generated-figure visibility hidden) — 그림은 받지 않고 크기만 남긴다
  const img = kind === "road" ? `<img alt="${esc(alt)}" width="${w}" height="${h}" data-scene="${name}">` : `<img src="${SCENE_PATH}${name}.png" alt="${esc(alt)}">`;
  return `<figure class="generated-figure generated-${kind}">${under ? svg("under", under) : ""}${img}${over ? svg("over", over) : ""}</figure>`;
}

// 콜아웃: 기준점(x,y)에서 꺾인 선을 그어 라벨을 단다. dir은 라벨 방향(1=오른쪽, -1=왼쪽).
function callout(x, y, lx, ly, title, value, dir = 1, tone = "") {
  const end = lx + dir * 150;
  const tx = dir > 0 ? lx + 14 : lx - 14, anchor = dir > 0 ? "start" : "end";
  return `<g class="callout ${tone}"><circle class="callout-ring" cx="${x}" cy="${y}" r="18"/><circle class="callout-dot" cx="${x}" cy="${y}" r="6"/>` +
    `<path class="callout-halo" d="M${x} ${y}L${lx} ${ly}H${end}"/><path class="callout-line" d="M${x} ${y}L${lx} ${ly}H${end}"/>` +
    `<text class="callout-title" x="${tx}" y="${ly - 16}" text-anchor="${anchor}">${title}</text>` +
    `<text class="callout-value" x="${tx}" y="${ly + 40}" text-anchor="${anchor}">${value}</text></g>`;
}

// 바닥 감지 링: 차량 아래 점선 타원 — 이미지보다 아래 레이어(under)에 둔다.
const sensingRing = (cx, cy, rx, ry) =>
  `<ellipse class="sensing-ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/><ellipse class="sensing-ring inner" cx="${cx}" cy="${cy}" rx="${rx * 0.86}" ry="${ry * 0.8}"/>`;

// 세로 경로선: 점과 선으로 이은 단계 목록 (여정 변경 경로, 긴급 경과, 도착 기록, 큰 지도 다음 안내)
// steps: [{ title, sub, meta, tone }] — tone: done(지난 단계) · now(지금) · next(앞으로) · new(새로 바뀜) · gone(빠짐) · alert
function routeSteps(cls, steps, ariaLabel) {
  return `<ol class="route-steps ${cls}" aria-label="${ariaLabel}">` + steps.map((st) =>
    `<li class="route-step ${st.tone || ""}"><i aria-hidden="true"></i><div><strong>${esc(st.title)}</strong>${st.sub ? `<span>${esc(st.sub)}</span>` : ""}</div>${st.meta ? `<em>${esc(st.meta)}</em>` : ""}</li>`).join("") + `</ol>`;
}

/* ── 03. 조작 컴포넌트 ────────────────────────────────────────── */
// 호 다이얼: 큰 원의 윗부분을 얕은 호로 긋고, 호 바깥에 눈금, 호 위에 손잡이를 둔다 (레퍼런스: Air Condition 다이얼).
// 손잡이 위치·채운 호는 CSS 변수 --ratio(0~1)로 정해, 슬라이더를 끄는 동안에도 다시 그리지 않고 따라간다.
// 끌기는 cabin-controls.js가 svg의 data-*를 읽어 처리한다. [훅] .arc-dial[data-dial]
const ARC = { cx: 120, cy: 272, r: 230, span: 28 };   // [조절값] 원 중심·반지름, 좌우 각도(°) — styles의 .arc-knob 회전축·각도와 같게
const ARC_TICKS = 40;                                  // [조절값] 모든 다이얼의 눈금 수(같은 밀도로 보이게). 10칸마다 긴 눈금
const arcPoint = (deg, r = ARC.r) => [ARC.cx + r * Math.sin(deg * Math.PI / 180), ARC.cy - r * Math.cos(deg * Math.PI / 180)];
function arcDial(kind, ratio, inner = "") {
  const steps = ARC_TICKS;
  const [x0, y0] = arcPoint(-ARC.span), [x1, y1] = arcPoint(ARC.span);
  const path = `M${x0.toFixed(2)} ${y0.toFixed(2)}A${ARC.r} ${ARC.r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  // 눈금: 10칸마다 길게, 5칸마다 중간, 나머지는 번갈아 짧게 — 현재 값까지는 진하게
  const ticks = Array.from({ length: steps + 1 }, (_, i) => {
    const deg = -ARC.span + (2 * ARC.span * i) / steps, len = i % 10 === 0 ? 18 : i % 5 === 0 ? 12 : i % 2 ? 6 : 8;
    const [ax, ay] = arcPoint(deg, ARC.r + 7), [bx, by] = arcPoint(deg, ARC.r + 7 + len);
    return `<line class="${i / steps <= ratio + 1e-6 ? "on" : ""}" data-at="${(i / steps).toFixed(4)}" x1="${ax.toFixed(2)}" y1="${ay.toFixed(2)}" x2="${bx.toFixed(2)}" y2="${by.toFixed(2)}"/>`;
  }).join("");
  return `<div class="arc-dial instrument-dial" data-dial="${kind}" style="--ratio:${ratio}">` +
    `<svg viewBox="0 0 240 78" data-arc="${ARC.cx} ${ARC.cy} ${-ARC.span} ${ARC.span}" aria-hidden="true"><g class="arc-ticks">${ticks}</g>` +
    `<path class="arc-track" d="${path}"/><path class="arc-fill" d="${path}" pathLength="100"/>` +
    `<g class="arc-knob"><circle cx="${ARC.cx}" cy="${ARC.cy - ARC.r}" r="9"/><circle cx="${ARC.cx}" cy="${ARC.cy - ARC.r}" r="3"/></g></svg>${inner}</div>`;
}

// 좌석 기울기: 옆에서 본 좌석을 선(스트로크)으로 그리고, 등받이 축을 중심으로 1/4 원 슬라이더를 둔다 (레퍼런스: 좌석 부채꼴).
// 등받이·강조 부채꼴·손잡이는 --ratio(0~1)로 SEAT_ARC.from°~to°만큼 기운다. 끌기는 cabin-controls.js가 data-arc를 읽는다. [훅]
const SEAT_ARC = { cx: 86, cy: 100, r: 112, from: 4, to: 56 };   // [조절값] 회전축·반지름, 0°일 때와 최대일 때 등받이 각도
function seatDial(value) {
  const { cx, cy, r } = SEAT_ARC, at = (deg, rr = r) => [cx + rr * Math.sin(deg * Math.PI / 180), cy - rr * Math.cos(deg * Math.PI / 180)].map((v) => v.toFixed(2)).join(" ");
  // 눈금은 등받이가 움직이는 범위(from~to)에만 둔다 — 온도 다이얼과 같은 길이 규칙(10칸 길게·5칸 중간)
  const ratio = value / SEAT_RANGE[1], n = 26;
  const ticks = Array.from({ length: n + 1 }, (_, i) => {
    const deg = SEAT_ARC.from + (SEAT_ARC.to - SEAT_ARC.from) * i / n, len = i % 13 === 0 ? 16 : i % 2 ? 6 : 9;
    return `<line class="${i / n <= ratio + 1e-6 ? "on" : ""}" data-at="${(i / n).toFixed(4)}" x1="${at(deg, r + 6).split(" ")[0]}" y1="${at(deg, r + 6).split(" ")[1]}" x2="${at(deg, r + 6 + len).split(" ")[0]}" y2="${at(deg, r + 6 + len).split(" ")[1]}"/>`;
  }).join("");
  const range = `M${at(SEAT_ARC.from)}A${r} ${r} 0 0 1 ${at(SEAT_ARC.to)}`;
  return `<div class="arc-dial seat-dial instrument-dial" data-dial="seat" style="--ratio:${ratio}">` +
    `<svg viewBox="-6 -40 222 158" data-arc="${cx} ${cy} ${SEAT_ARC.from} ${SEAT_ARC.to}" aria-hidden="true">` +
    `<path class="seat-guide" d="M${at(0)}A${r} ${r} 0 0 1 ${at(90)}"/><g class="arc-ticks">${ticks}</g>` +
    `<path class="arc-track" d="${range}"/><path class="arc-fill" d="${range}" pathLength="100"/>` +
    `<g class="seat-rot"><path class="seat-axis" d="M${cx} ${cy}V${cy - r}"/><g class="arc-knob-shape"><circle cx="${cx}" cy="${cy - r}" r="9"/><circle cx="${cx}" cy="${cy - r}" r="3"/></g>` +
    `<path class="seat-stroke" d="M78 96 74 34Q73 24 82 22H89Q98 23 97 32L93 98"/><path class="seat-stroke" d="M78 16Q78 6 87 6Q96 6 96 16L95 19H79Z"/></g>` +
    `<path class="seat-stroke" d="M90 98Q92 106 84 106H14Q6 106 6 99V96Q6 89 13 89L80 88Q88 88 90 96Z"/><path class="seat-stroke" d="M22 106 20 114H76L74 106"/></svg>` +
    `<input aria-label="좌석 기울기" type="range" min="0" max="${SEAT_RANGE[1]}" value="${value}" data-range="seat"></div>`;
}

// 조명: 아래 광원에서 위로 퍼지는 빛줄기. 가운데 세로선 위 손잡이를 위아래로 끌어 밝기를 정한다 (레퍼런스: 조명 슬라이더).
// 빛의 세기·손잡이 높이는 CSS 변수 --brightness(0~1)로 정한다. [훅] .light-control input[data-range="light"]
function lightControl(value) {
  return `<div class="light-control" style="--brightness:${value / 100}"><i class="light-beam" aria-hidden="true"></i><i class="light-cap" aria-hidden="true"></i>` +
    `<i class="light-axis" aria-hidden="true"></i><i class="light-source" aria-hidden="true"></i><b class="light-handle" aria-hidden="true"></b>` +
    `<input aria-label="실내 조명 밝기" aria-orientation="vertical" type="range" min="0" max="100" value="${value}" data-range="light"></div>`;
}

// 선쉐이드: 옆창을 선으로 그리고 가림막이 위에서 내려온다. 그림 전체가 열기·닫기 버튼이다. [훅] data-action="shade"
function shadeControl(closed) {
  return `<button class="shade-control" data-action="shade" aria-pressed="${closed}" aria-label="선쉐이드 ${closed ? "열기" : "닫기"}" style="--closed:${closed ? 1 : 0}">` +
    `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><clipPath id="shade-window"><path d="M46 104 62 30Q66 16 80 16H174Q188 16 192 30L204 104Z"/></clipPath></defs>` +
    `<path class="shade-glass" d="M46 104 62 30Q66 16 80 16H174Q188 16 192 30L204 104Z"/><path class="shade-glint" d="M92 92 128 34M112 92 140 46"/>` +
    `<g clip-path="url(#shade-window)"><g class="shade-sheet"><rect x="40" y="-90" width="170" height="106"/>${[...Array(9)].map((_, i) => `<line x1="40" x2="210" y1="${-80 + i * 11}" y2="${-80 + i * 11}"/>`).join("")}</g></g>` +
    `<path class="shade-frame" d="M46 104 62 30Q66 16 80 16H174Q188 16 192 30L204 104Z"/><path class="shade-sill" d="M30 104H218"/>` +
    `<g class="shade-hem"><path d="M48 16H200"/><g class="arc-knob-shape"><circle cx="124" cy="16" r="9"/><circle cx="124" cy="16" r="3"/></g></g></svg></button>`;
}

// 프리셋: 하나의 트랙 안의 분절 버튼 (상자 대신 선택된 칸만 진하게)
const presetButton = (p, ic, kind = "builtin", index) =>
  `<button ${kind === "builtin" ? `data-preset="${esc(p.name)}"` : `data-saved-setting="${index}"`} class="${presetKind === kind && preset === p.name ? "selected" : ""}" aria-pressed="${presetKind === kind && preset === p.name}" title="${esc(p.name)} · ${p.temp}° · 조명 ${p.light}%">${icon(ic)}<b>${esc(p.name)}</b></button>`;

const cityMap = (opts) => typeof seroCityMap === "function" ? seroCityMap(opts) : "";

// 탑승·주행에서 같은 순서로 읽는 여정 수치. 지도와 같은 카드에 배치한다.
// v116: 손님이 판단에 쓰는 두 숫자만 — 도착 예정 · 예상 요금 (v231: 'n분 후'는 빼고 시각만)
function journeyMetrics(includeRemaining = false) {
  // v385: 예상 요금(왼쪽) · 도착 예정(오른쪽, 오른쪽 정렬) — 두 숫자가 카드 양끝에 붙어 가운데가 비고, 시선은 왼쪽에서 시작해 도착 시각에서 끝난다(사용자)
  return `<dl class="journey-metrics drive-figures" aria-label="예상 요금과 도착 예정">` +
    `<div class="drive-figure journey-primary jf-fare"><dt>예상 요금</dt><dd class="number">${money(trip.fare)}<small>원</small></dd></div>` +
    `<div class="drive-figure journey-primary jf-eta"><dt>도착 예정</dt><dd class="number">${trip.eta}${includeRemaining ? `<small class="eta-in">${trip.minutes}분 후</small>` : ""}</dd></div></dl>`;
}



/* ── 03b. 화면: 승객 확인 (v297) ─────────────────────────────── */
// 처음 탔을 때 한 번: 휴대폰에 뜬 여섯 자리를 입력한다. v298: 로고·질문·번호·숫자판을 모두 화면 가운데에 세운다(사용자 구성)
// 안내 줄 하나가 틀림·확인 소식도 맡는다
const pinNote = () => pinState === "wrong" ? "번호가 달라요. 휴대폰에 뜬 번호를 다시 입력해 주세요." : pinState === "ok" ? "확인됐어요." : "확인을 위해 PIN 번호를 입력해 주세요.";
function verifyView() {
  const slot = (i) => `<i class="${pinEntry[i] ? "on" : i === pinEntry.length ? "now" : ""}">${pinEntry[i] || ""}</i>`;
  const key = (k) => `<button data-pin="${k}">${k}</button>`;
  return stage("verify", hiddenTitle("verify-copy", "승객 확인") +
    `<section class="solo pin-entry" data-state="${pinState}" aria-label="승객 확인"><span class="wordmark">SERO</span>` +
    `<h2><em class="pin-name">김민지</em>님 맞으신가요?</h2><p class="solo-note pin-note" role="status">${pinNote()}</p>` +
    `<div class="pin-slots" aria-hidden="true"><span>${[0, 1, 2].map(slot).join("")}</span><span>${[3, 4, 5].map(slot).join("")}</span></div>` +
    `<div class="pin-pad" role="group" aria-label="숫자판">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(key).join("")}<span></span>${key(0)}<button class="quiet" data-pin="back" aria-label="지우기">${icon("erase")}</button></div></section>`);
}

/* ── 04. 화면: 탑승 확인 ─────────────────────────────────────── */
// 스테이지: 차량 + 번호판·내 좌석 콜아웃 / 패널: 지도·도착 정보와 탑승 확인은 분리한다.
function startView() {
  const rows = [["car", "예약 차량", "SERO 042"], ["person", "탑승자", "김민지 님"], ["door", "문", "모두 닫힘"], ["belt", "안전벨트", "착용 완료"]];
  // 좌표는 boarding.png(1536×1024) 기준
  // v116: 이미 탄 손님에게 번호판은 필요 없다 — 내 좌석만
  // v140: 정측면 이미지를 크게 — 차 뒤쪽 절반(뒷문·뒷바퀴·테일램프)이 화면 왼쪽 끝에서 잘려 들어온다
  return stage("start",
    hiddenTitle("start-copy", "탑승 확인") +
    // v231: 차가 뒤로 들어와 멈춘다 — 같은 그림에서 바퀴 두 개만 동그랗게 떼어 굴린다(좌표는 side.png 1881×836 기준, 반지름 150)
    // v340: 바닥과 그림자는 js/scene/side-shadow.js가 캔버스(.side-floor)로 그린다 — 고정된 천장 조명을 차가 가린 자리
    // v343: 바닥에 비친 차(.side-reflect), 차 위 그늘(.side-shade — 아래쪽 바닥 가까이 어둡게 + 조명 밖에서 들어올 때 차 전체가 어둡다가 밝아짐)
    // v338: 차체(.side-body)만 서스펜션으로 기울고, 타이어(.side-tire, 같은 그림에서 떼어 냄)와 그림자는 바닥에 남는다
    `<figure class="side-figure"><div class="side-car"><div class="side-reflect" aria-hidden="true"><i class="side-reflect-img"></i><i class="side-wheel front"></i><i class="side-wheel rear"></i></div><div class="side-body"><img src="${SCENE_PATH}side.png" alt="예약한 SERO 자율주행 차량 옆모습"></div>` +
    `<i class="side-tire front" aria-hidden="true"></i><i class="side-tire rear" aria-hidden="true"></i>` +
    `<i class="side-wheel front" aria-hidden="true"></i><i class="side-wheel rear" aria-hidden="true"></i><i class="side-shade" aria-hidden="true"></i><i class="side-dim" aria-hidden="true"></i></div></figure>` +
    `<div class="panel-stack boarding-island"><section class="boarding-map card glass journey-overview" aria-label="목적지와 이동 정보"><div class="journey-main"><div class="boarding-map-view">${cityMap({ compact: true })}</div>` +
    `<div class="boarding-map-place">${icon("pinFill")}<div><strong>${esc(trip.name)}</strong><p>${esc(trip.address || "")}</p></div></div></div></section>` +
    // v378: 지도·목적지 카드와 도착 예정·요금 카드를 나눈다(사용자). 주행으로 넘어가면 이 카드가 아래로 늘어나 경로까지 한 상자에 담긴다
    `<section class="journey-figures card glass jt-fare" aria-label="예상 요금과 도착 예정"><div class="journey-details jt-band">${journeyMetrics(false)}</div></section>` +   // v431: 탑승 확인도 파란 요금·도착 카드(사용자)
    // v231: 확인 항목 나열 대신 손님을 맞는 한마디 (확인은 이미 끝났으니 출발만 남았다고 알려 준다)
    `<section class="ready-card card glass" aria-label="탑승 확인"><div class="ready-done ready-welcome" title="${rows.map((r) => r[1] + " " + r[2]).join(" · ")}">${icon("check")}<b>김민지 님, 탑승을 확인했어요.</b><span>출발 버튼을 누르면 바로 출발할게요.</span></div>` +
    `<div class="bottom-note"><button class="btn primary" data-action="start-ride">출발하기</button></div></section></div>`);   // v378: 화살표 뺌
}

// v310: 다음 안내 — 주행 장면 왼쪽 아래의 내비게이션 박스(방향 · 남은 거리 · 어디로). 긴급으로 넘어가도 사고를 인식하기 전까지 그대로 이어진다
// v328: 주행 장면 위쪽 수치 — 왼쪽 끝 현재 속도, 오른쪽 끝 제한 속도와 앞차 거리. 상자 없이 글자만(값은 drive-2d.js가 채운다)
const driveHud = () => `<div class="drive-hud" aria-hidden="true"><p class="dh-speed"><b data-hud-speed>47</b><span>km/h</span></p>` +
  `<dl class="dh-right"><div><dd>60<small>km/h</small></dd><dt>제한 속도</dt></div><div><dd><span data-hud-gap>50</span><small>m</small></dd><dt>앞차 거리</dt></div></dl></div>`;
function navBox() {
  const turn = trip.route.nextTurn, ic = turn === "우회전" ? "turnRight" : turn === "좌회전" ? "turnLeft" : "straight";
  return `<div class="nav-box" aria-label="다음 안내">${icon(ic)}<div><b class="nav-dist">${trip.route.nextDistance}m</b><span>${esc(trip.route.waypoint)} 방면 ${esc(turn)}</span></div></div>`;
}
function driveProgress() {
  const p = movingProgress(), left = Math.max(0.1, trip.distance * (1 - p));
  // v375: 카드 아래 빈자리(약 130px)를 출발지 → 도착지 경로로 채운다 — 막대 양끝에 장소와 시각, 아래에 남은 거리(micro-fx.js가 .dp-labels b를 갱신)
  return `<div class="drive-progress dp-route" style="--p:${p}" aria-label="여정 진행 ${Math.round(p * 100)}%, ${JOURNEY.depart} ${esc(tripOrigin.name)} 출발, ${esc(trip.name)} ${arrivalTime()} 도착 예정">` +
    `<div class="dp-ends" aria-hidden="true"><div><b>${esc(tripOrigin.name)}</b></div><div><b>${esc(trip.name)}</b></div></div>` +   // v397: 출발·도착 시각 줄은 위 수치와 겹쳐 뺐다
    `<div class="dp-track"><i></i><b></b></div>` +
    `<div class="dp-labels"><span><b class="number">${left.toFixed(1)}km</b> 남음</span></div></div>`;
}

/* ── 05. 화면: 주행 상태 ─────────────────────────────────────── */
function drivingView() {
  return stage("driving",
    hiddenTitle("drive-place", "주행 상태") +
    // v358: 세 열 — 왼쪽 위젯(날씨·음악), 가운데 주행 장면(원래 높이 그대로, 다음 안내 박스는 장면 안 왼쪽 아래), 오른쪽 목적지 정보(원래 자리)
    `<div class="driving-widgets">${driveWeather()}${driveMusic()}</div>` +
    navBox() +
    // [훅] drive-2d.js가 여기에 실시간 장면을 붙인다(없으면 대표 이미지)
    `<section class="ride-cinema" data-view="sight" aria-label="주행 상황"><div class="ride-sight">${sceneFigure("driving-ar", "파란 직진 AR 경로를 따라 이동하는 SERO", "road")}${driveHud()}</div></section>` +
    journeyCard());
}
// v371~373: 날씨 위젯 — 도착지의 날씨(위 왼쪽 "도착지" · 목적지 이름 · 주소, 아이콘·도착 시각 없음 — 사용자). 하늘 위 구름 두 층이 천천히 흐른다(assets/images/weather-cloud-a·b.png, tools/weather-clouds.py)
//   비 버전(weatherKind "rain"): 회색 하늘·어두운 구름·빗줄기(weather-rain.png). 카드를 누르면 두 버전이 바뀐다(데모), 주소 ?weather=rain 으로도. 값은 예시
const WEATHER = { cloud: { sky: "구름 조금", temp: 19, rain: 10 }, rain: { sky: "비", temp: 14, rain: 80 } };
function driveWeather() {
  const w = WEATHER[weatherKind] || WEATHER.cloud;
  return `<section class="drive-widget drive-weather card" data-kind="${weatherKind}" data-action="weather-toggle" role="button" tabindex="0" aria-label="도착지 ${esc(trip.name)} 날씨, ${w.sky} ${w.temp}도, 강수 확률 ${w.rain}퍼센트. 누르면 다른 날씨 예시로 바뀝니다">` +
    `<div class="dw-sky" aria-hidden="true"><i class="dw-cloud dw-cloud-b"></i><i class="dw-cloud dw-cloud-a"></i><i class="dw-rain"></i><i class="dw-rain dw-rain-far"></i></div>` +
    `<div class="dw-top" aria-hidden="true"><div class="dw-where"><small>도착지</small><b>${esc(trip.name)}</b><span>${esc(trip.address || "")}</span></div><span class="dw-cond">${w.sky}</span></div>` +
    // v388: 왼쪽 강수 확률(작게) · 오른쪽 기온(가장 크게). v393: 날씨 상태(구름 조금·비)는 위 오른쪽 끝, "도착지"와 같은 줄
    `<div class="dw-bottom" aria-hidden="true"><div class="dw-rainp"><span>강수 확률</span><b>${w.rain}%</b></div><div class="dw-right"><b>${w.temp}°</b></div></div></section>`;
}
// v372: 음악 위젯 — 앨범 표지가 카드 전체에 깔린 형태(사용자 레퍼런스). 위: Apple Music · 순위 알약, 가운데: 곡·가수 + 큰 재생 버튼, 아래: 이전·진행 막대·다음·목록.
//   표지는 실제 앨범 그림이 없어 곡마다 정해지는 색 그림(.music-cover). 고르기 전에도 차트 1위를 띄워 두고 바로 재생
function driveMusic() {
  const t = musicNow(), on = music;
  return `<section class="drive-widget drive-music card${on ? " is-playing" : ""}" data-track="${t.id}" style="--h1:${t.hue};--h2:${t.hue2}" aria-label="음악 ${esc(t.name)} ${esc(t.artist)} ${on ? "재생 중" : "일시 정지"}">` +
    musicCover(t, "dm-art") +
    `<div class="dm-top"><span class="dm-src">${on ? `<span class="dm-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>재생 중` : `${icon("music")}Apple Music`}</span><span class="dm-pill">TOP 100</span></div>` +
    `<div class="dm-mid"><div class="dm-copy"><b>${esc(t.name)}</b><span>${esc(t.artist)}</span></div>` +
    `<button type="button" class="dm-play" data-action="music" aria-label="${on ? "일시 정지" : "재생"}">${icon(on ? "pause" : "play")}</button></div>` +
    `<div class="dm-bar"><button type="button" data-action="music-prev" aria-label="이전 곡">${icon("prev")}</button>` +
    `<div class="dm-progress" data-music-progress style="--p:${(musicPos / t.sec).toFixed(4)}"><i></i></div>` +
    `<button type="button" data-action="music-next" aria-label="다음 곡">${icon("next")}</button>` +
    `<button type="button" data-action="music-choose" aria-label="Top 100에서 곡 고르기">${icon("list")}</button></div></section>`;
}
// 차량 환경 화면도 같은 여정 카드를 쓴다.
// v422: 주행·차량 환경 수치 카드 위쪽 — 출발 / 현재(지금 달리는 길) / (경유지) / 목적지, 오른쪽 끝에 시각
function journeyTimeline() {
  const rows = [["past", "출발", tripOrigin.name, JOURNEY.depart], ["now", "현재", trip.route?.road || "", "지금"]];
  if (trip.stopover) rows.push(["stop", "경유지", trip.stopover, ""]);
  rows.push(["dest", "목적지", trip.name, ""]);   // v451: 목적지 시각 삭제 — 아직 도착 전이고, 파란 카드의 도착 예정과 겹친다(사용자)
  return `<ol class="jt" aria-label="이동 경로">` + rows.map(([k, label, name, time]) => `<li class="jt-row jt-${k}"><i aria-hidden="true"></i><span class="jt-label">${label}</span><b class="jt-name">${esc(name)}</b><span class="jt-time number">${time}</span></li>`).join("") + `</ol>`;
}
function journeyCard() {
  // v378: 두 카드 — 지도·목적지(탑승 확인과 같은 크기) / 도착 예정·요금 + 경로(탑승 확인의 수치 카드가 아래로 늘어난 것)
  return `<div class="panel-stack journey-stack"><section class="drive-route card glass journey-overview" aria-label="목적지"><div class="journey-main"><div class="drive-route-map" aria-label="목적지까지 이동 경로">${cityMap({ compact: true })}</div>` +
    `<div class="drive-route-copy">${icon("pinFill")}<div><strong>${esc(trip.name)}</strong><p>${esc(trip.address || "")}</p></div></div></div></section>` +
    `<section class="journey-figures card glass jt-fare" aria-label="예상 요금과 도착 예정"><div class="drive-journey journey-details jt-band">${journeyMetrics()}</div></section>` +
    `<section class="journey-timeline card glass jt-card" aria-label="이동 경로">${journeyTimeline()}</section></div>`;   // v431: 파란 카드는 탑승 확인과 같은 자리(가운데), 타임라인은 아래 — 탑승 확인 카드가 타임라인으로 바뀐다(사용자)   // v427: 흰 타임라인 카드 / 파란 요금·도착 카드로 나눔(사용자). 파란 카드가 탑승 확인의 수치 카드를 이어받는다(전환)   // v422: 레퍼런스(사용자) — 위 출발·현재·목적지 타임라인, 아래 파란 요금·도착 띠. 진행 막대·남은 거리는 타임라인의 "현재"가 대신한다   // v355: 목적지 변경 버튼은 아래 막대의 '목적지 변경'과 같은 기능이라 뺐다
}
/* ── 06. 화면: 여정 변경 ─────────────────────────────────────── */
// 스테이지: 전체 지도 + 변경 전후 비교 / 패널: 검색·저장 장소·결과·경유지
function editView() {
  const isStop = editMode === "stopover", t = previewTrip(), target = isStop ? destinations[selectedStopover] || trip : t;
  const confirmed = hasEditSelection(), same = !isStop && t.id === trip.id, d = t.minutes - trip.minutes;
  const saved = [["home", "home", "집"], ["work", "work", "직장"], ["coex", "pin", "학교"]].map((r) =>
    `<button data-place="${r[0]}" class="${confirmed && activeSelectionId() === r[0] ? "active" : ""}" aria-pressed="${confirmed && activeSelectionId() === r[0]}" ${isStop && r[0] === trip.id ? "disabled" : ""}>${icon(r[1])}<div><b>${r[2]}</b><span>${destinations[r[0]].name}</span></div></button>`).join("");
  const applyDisabled = !canEditTrip() || !confirmed || same || (isStop && selectedStopover === trip.id);
  // 경로선: 고르기 전에는 지금 경로, 고른 뒤에는 바뀔 경로(새 지점 강조, 빠지는 목적지는 흐리게)
  const shown = confirmed ? t : trip, steps = [{ title: "현재 위치", sub: `${routeDetails(trip).road} 주행 중`, tone: "done" }];
  if (shown.stopover) steps.push({ title: shown.stopover, sub: "경유지", tone: confirmed && shown.stopoverId !== trip.stopoverId ? "new" : "next" });
  if (confirmed && !same && !isStop && t.id !== trip.id) steps.push({ title: trip.name, sub: "바뀌면 빠지는 목적지", tone: "gone" });
  steps.push({ title: shown.name, sub: shown.address, tone: confirmed && !same && !isStop ? "new" : "next" });
  return stage("edit",
    cityMap({ preview: true }) +
    hiddenTitle("edit-copy", isStop ? "경유지 추가" : "여정 변경") +
    `<div class="panel-stack edit-col"><section class="panel glass search-island destination-panel">` +
    `<h2 class="edit-ask">${isStop ? "어디에 들를까요?" : "목적지를 어디로 변경할까요?"}</h2>` +
    `<label class="search">${icon("search")}<input id="destination-search" aria-label="${isStop ? "경유지" : "목적지"} 검색" placeholder="장소, 주소 검색" value="${esc(destinationQuery)}"></label>` + (isStop ? "" : placePresets()) +
    // v124: 저장한 장소 칸은 없애고, 검색 결과(연관 장소)를 더 보여 준다
    `<div id="destination-results">${destinationResults()}</div>` +
    (shown.stopover || (isStop && confirmed) ? `<div class="journey-result-label">${confirmed ? "바뀔 경로" : "지금 경로"}</div>` + routeSteps("edit-route", steps, confirmed ? "바뀔 경로" : "지금 경로") : "") +
    (!isStop && trip.stopover ? `<button class="option add-option" data-action="add-stop">${icon("minus")}<strong>${esc(trip.stopover)} 경유 빼기</strong></button>` : "") + `</section>` +
    `<section class="stage-foot glass proposal-island edit-panel">${!confirmed ? editPrompt() : ""}<div class="selection-details" ${!confirmed ? "hidden" : ""}>` +
    // v305: 현재 목적지와 변경 후 목적지를 이어진 두 줄로 같이 보여 주고, 그 아래 시간·요금이 얼마나 달라지는지
    `<div class="change-summary" aria-label="변경 전후 비교"><ol class="change-places">` +
    (isStop ? `<li class="to"><span>들를 곳</span><b>${esc(target.name)}</b></li><li class="from"><span>목적지</span><b>${esc(trip.name)}</b></li>`
      : `<li class="from"><span>현재 목적지</span><b>${esc(trip.name)}</b></li><li class="to"><span>변경 후 목적지</span><b>${esc(target.name)}</b></li>`) + `</ol>` +
    `<dl class="change-compare">` +
    `<div class="change-row"><dt>도착</dt><dd class="was">${trip.eta}</dd><dd class="arw">${icon("arrow")}</dd><dd class="now"><b class="number">${t.eta}</b></dd><dd class="delta">${d > 0 ? "+" : ""}${d}분</dd></div>` +
    `<div class="change-row"><dt>요금</dt><dd class="was">${money(trip.fare)}</dd><dd class="arw">${icon("arrow")}</dd><dd class="now"><b class="number">${money(t.fare)}<small>원</small></b></dd><dd class="delta">${signedMoney(t.fare - trip.fare)}원</dd></div>` +
    `</dl></div>` +
    // v129: 위쪽 탭 대신, 고른 장소를 어떻게 쓸지 맨 아래에서 고른다 — 경유지로 들르기 / 이 목적지로 바꾸기
    `<div class="bottom-note edit-actions">` +
    (isStop ? "" : `<button class="btn outline" data-action="apply-as-stop" ${applyDisabled || trip.stopover ? "disabled" : ""}>경유지로 들르기</button>`) +
    `<button class="btn primary" data-action="${isStop ? "apply-stopover" : "apply-trip"}" ${applyDisabled ? "disabled" : ""}>${isStop ? "이곳에 들르기" : same ? "지금 목적지예요" : "이 목적지로 변경"}</button></div></div></section></div>`);
}

/* ── 차량 환경 조절 카드 (v115) ──────────────────────────────── */
// 온도: 서리 유리 카드 + 얕은 호 게이지(눈금·현재 표시 점)  · 레퍼런스 pinterest_07
// 좌석: 연회색 판 + 좌석 그림 + 등받이 축에서 펼친 부채꼴 + 수치 상자  · 레퍼런스 pinterest_14
// 조명: 짙은 블루 유리 카드 + 점 글자 수치 + 반쯤 빛나는 손잡이 슬라이더  · 레퍼런스 08
// 선쉐이드: 창밖 풍경 위 서리 유리 띠 + 내려오는 가림막  · 레퍼런스 pinterest_05·06
// 모든 값은 투명한 input[type=range]가 받는다. [훅] input[data-range] · data-action="shade"
// 좌석 부채꼴: 세로(0°)에서 등받이 각도(4°+기울기)까지
const seatFanPath = (v) => { const a = (4 + v * 30) * Math.PI / 180; return `M150 150L150 26A124 124 0 0 1 ${(150 + 124 * Math.sin(a)).toFixed(1)} ${(150 - 124 * Math.cos(a)).toFixed(1)}Z`; };
const GAUGE = { cx: 120, cy: 196, r: 166, span: 40 };
function tempCard(value) {
  const v = (value - TEMP_RANGE[0]) / (TEMP_RANGE[1] - TEMP_RANGE[0]), { cx, cy, r, span } = GAUGE;
  const pt = (deg, rr) => [cx + rr * Math.sin(deg * Math.PI / 180), cy - rr * Math.cos(deg * Math.PI / 180)];
  const ticks = Array.from({ length: 41 }, (_, i) => {
    const deg = -span + 2 * span * i / 40, big = i % 10 === 0, mid = i % 5 === 0;
    const [ax, ay] = pt(deg, r - (big ? 14 : mid ? 10 : 6)), [bx, by] = pt(deg, r);
    return `<line class="${big ? "big" : ""}" data-at="${(i / 40).toFixed(3)}" x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/>`;
  }).join("");
  const labels = [0, 1].map((k) => { const [x, y] = pt(-span + 2 * span * k, r + 14); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${Math.round(TEMP_RANGE[0] + k * (TEMP_RANGE[1] - TEMP_RANGE[0]))}</text>`; }).join("");
  const [mx, my] = pt(0, r);
  return `<div class="setting ctl ctl-temp" style="--v:${v.toFixed(4)}">` +
    `<div class="ctl-head"><span class="setting-title">온도</span></div>` +
    `<span class="setting-value metric" id="temp-value">${value}<small>°C</small></span>` +
    `<div class="ctl-gauge"><svg viewBox="0 0 240 84" aria-hidden="true"><g class="arc-ticks">${ticks}</g><g class="gauge-labels">${labels}</g>` +
    `<g class="gauge-mark"><line x1="${mx}" y1="${my - 22}" x2="${mx}" y2="${my + 6}"/><circle cx="${mx}" cy="${my}" r="9" class="halo"/><circle cx="${mx}" cy="${my}" r="4.5"/></g></svg>` +
    `<input type="range" min="${TEMP_RANGE[0]}" max="${TEMP_RANGE[1]}" step="1" value="${value}" data-range="temp" aria-label="실내 온도" aria-valuetext="${value}도"></div>` +
    `<div class="ctl-steps">${button("", "temp-down", "ghost", "minus").replace("<button", `<button${value <= TEMP_RANGE[0] ? " disabled" : ""}`)}${button("", "temp-up", "ghost", "plus").replace("<button", `<button${value >= TEMP_RANGE[1] ? " disabled" : ""}`)}</div></div>`;
}
function seatCard(value) {
  const v = value / SEAT_RANGE[1];
  // 옆에서 본 좌석(왼쪽을 본다). 등받이·머리받이는 축(150,150)을 중심으로 기운다
  const seat = `<svg class="seat-art" viewBox="0 0 280 200" aria-hidden="true"><defs>` +
    `<linearGradient id="seat-back" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#E4E6E8"/><stop offset="1" stop-color="#B9BDC2"/></linearGradient>` +
    `<linearGradient id="seat-cush" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#DEE0E3"/><stop offset="1" stop-color="#B4B8BD"/></linearGradient>` +
    `<radialGradient id="seat-fan" cx="150" cy="150" r="124" gradientUnits="userSpaceOnUse"><stop offset=".2" stop-color="#087CFF" stop-opacity=".06"/><stop offset="1" stop-color="#087CFF" stop-opacity=".42"/></radialGradient></defs>` +
    `<path class="fan-track" d="M150 26A124 124 0 0 1 266.5 107.6"/><circle class="fan-end" cx="266.5" cy="107.6" r="3"/>` +
    `<path class="fan-fill" d="${seatFanPath(v)}" fill="url(#seat-fan)"/>` +
    `<circle class="fan-dot" cx="150" cy="26" r="3"/>` +
    `<ellipse cx="104" cy="186" rx="76" ry="6" fill="#15181B" opacity=".12"/>` +
    `<path d="M62 168h92M80 168v14M138 168v14M70 182h80" stroke="#909397" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M40 150Q36 134 52 132L138 136Q158 138 158 154V158Q158 170 146 170H54Q40 170 40 158Z" fill="url(#seat-cush)" stroke="#AFB2B5" stroke-width="1"/>` +
    `<path d="M48 136Q60 133 136 137" stroke="#FFFFFF" stroke-opacity=".9" stroke-width="2" fill="none" stroke-linecap="round"/>` +
    `<g class="seat-back"><path d="M140 152L132 62Q131 48 145 46H156Q170 48 169 62L166 152Z" fill="url(#seat-back)" stroke="#AFB2B5" stroke-width="1"/>` +
    `<path d="M137 62Q137 52 147 51" stroke="#FFFFFF" stroke-opacity=".9" stroke-width="2" fill="none" stroke-linecap="round"/>` +
    `<path d="M144 46V38M158 46V38" stroke="#909397" stroke-width="3" stroke-linecap="round"/>` +
    `<rect x="136" y="16" width="30" height="24" rx="10" fill="url(#seat-back)" stroke="#AFB2B5" stroke-width="1"/>` +
    `<circle class="fan-knob" cx="150" cy="26" r="0"/></g>` +
    `<circle cx="150" cy="150" r="5" fill="#FFFFFF" stroke="#15181B" stroke-width="2"/></svg>`;
  return `<div class="setting ctl ctl-seat" style="--v:${v.toFixed(4)}">${seat}` +
    `<div class="ctl-head"><span class="setting-title">좌석 기울기</span></div>` +
    `<span class="setting-value metric" id="seat-value">${value}<small>°</small></span>` +
    `<input class="ctl-range" type="range" min="0" max="${SEAT_RANGE[1]}" step="1" value="${value}" data-range="seat" aria-label="좌석 기울기" aria-valuetext="${value}도"></div>`;
}
// 점 글자(5×7): 조명 수치
const DOT_FONT = { 0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110", 2: "01110 10001 00001 00010 00100 01000 11111", 3: "11110 00001 00001 01110 00001 00001 11110",
  4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110", 6: "00110 01000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000",
  8: "01110 10001 10001 01110 10001 10001 01110", 9: "01110 10001 10001 01111 00001 00010 01100" };
function dotNumber(str, gap = 7, rad = 2.3) {
  const chars = String(str).split(""), w = chars.length * 6 * gap - gap;
  let dots = "";
  chars.forEach((ch, k) => (DOT_FONT[ch] || "").split(" ").forEach((row, y) => row.split("").forEach((on, x) => {
    dots += `<circle cx="${(k * 6 + x) * gap + rad}" cy="${y * gap + rad}" r="${rad}"${on === "1" ? "" : ' class="off"'}/>`;
  })));
  return `<svg class="dot-num" viewBox="0 0 ${w + rad * 2} ${6 * gap + rad * 2}" width="${w + rad * 2}" height="${6 * gap + rad * 2}" aria-hidden="true">${dots}</svg>`;
}
function lightCard(value) {
  return `<div class="setting ctl ctl-light" style="--v:${(value / 100).toFixed(4)}">` +
    `<div class="ctl-head"><span class="setting-title">조명</span></div>` +
    `<span class="setting-value metric" id="light-value">${value}<small>%</small></span>` +
    `<div class="light-slider"><i class="ls-rest"></i><i class="ls-fill"></i><i class="ls-ghost"></i><b class="ls-knob"></b>` +
    `<input type="range" min="0" max="100" step="1" value="${value}" data-range="light" aria-label="실내 조명 밝기" aria-valuetext="${value}퍼센트"></div></div>`;
}
// v118: 음악 카드 — 조절 카드와 같은 크기의 한 칸 (선쉐이드 자리). 고르기 전에는 고르기, 고른 뒤에는 재생·일시 정지
function musicCard() {
  const tr = musicSelected ? musicChoices.find((t) => t.id === musicTrack) : null;
  return `<div class="setting ctl ctl-music${music ? " is-playing" : ""}">` +
    `<div class="ctl-head"><span class="setting-title">음악</span>${music ? `<span class="media-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>` : ""}</div>` +
    `<button type="button" class="music-art" data-action="music-choose" aria-label="${tr ? "다른 음악 고르기" : "음악 고르기"}">${musicCover(musicNow())}${tr ? `<span class="music-art-tag">${icon("music")}다른 음악</span>` : ""}</button>` +
    `<div class="music-foot"><div><b>${tr ? esc(tr.name) : "음악 고르기"}</b><span>${tr ? (music ? "지금 재생 중" : "일시 정지") : "고르면 바로 재생해요."}</span></div>` +
    (tr ? `<button type="button" class="music-play" data-action="music" aria-label="${music ? "음악 일시 정지" : "음악 재생"}">${icon(music ? "pause" : "play")}</button>`
        : `<button type="button" class="music-play" data-action="music-choose" aria-label="음악 고르기">${icon("play")}</button>`) +
    `</div></div>`;
}

/* ── 차량 환경 조절 카드 (v231) ──────────────────────────────── */
// 네 장이 같은 해부: 위 = 아이콘·이름, 가운데 = 큰 수치와 상태 한마디, 아래 = 카드 폭의 막대(끌어서 조절, 채운 길이 = --v).
// 막대 위의 투명한 input[type=range]가 값을 받는다. [훅] input[data-range] · #temp-value · #seat-value · #light-value · .cc-caption
const ccCaption = {
  temp: (v) => v <= 20 ? "시원하게" : v >= 25 ? "따뜻하게" : "알맞게",
  seat: (v) => v === 0 ? "똑바로 세움" : v < 10 ? "살짝 젖힘" : "편하게 젖힘",
  light: (v) => v === 0 ? "꺼짐" : v < 35 ? "은은하게" : v < 75 ? "알맞게" : "밝게",
};
const ccHead = (ic, name, extra = "") => `<div class="cc-head"><span class="cc-icon">${icon(ic)}</span><span class="setting-title">${name}</span>${extra}</div>`;
const ccBar = (kind, min, max, value, ic, label, text) =>
  `<div class="cc-bar cc-bar-${kind}"><i class="cc-fill" aria-hidden="true"></i><span class="cc-bar-icon" aria-hidden="true">${icon(ic)}</span>` +
  `<input type="range" min="${min}" max="${max}" step="1" value="${value}" data-range="${kind}" aria-label="${label}" aria-valuetext="${text}"></div>`;
// v283: 조작 형태는 눈금자(온도)와 두꺼운 막대(좌석·조명) 둘. 막대는 채워진 곳 먹색·흰 글자, 빈 곳 회색·먹색 글자 — 같은 줄을 두 겹 놓고 위 겹을 값만큼 잘라 보인다
const ccLine = (ic, name, value, attrs = "") => `<span class="cc-line">${icon(ic)}<b>${name}</b><em ${attrs}>${value}</em></span>`;
function ccSlider(kind, name, ic, value, max, unit, label, text) {
  const shown = `${value}<small>${unit}</small>`;
  return `<div class="setting cc cc-${kind}" style="--v:${(value / max).toFixed(4)}"><div class="cc-bar cc-bar-${kind}">` +
    ccLine(ic, name, shown, `class="setting-value metric" id="${kind}-value"`) + `<span class="cc-on" aria-hidden="true">${ccLine(ic, name, shown, "data-cc-mirror")}</span>` +
    (kind === "seat"
      // v295: 좌석 = 눈금자 + 바늘(uberdesigner warp cards 참고). 0~최대각, 큰 눈금 5°마다
      ? `<span class="cc-gauge cc-ruler" aria-hidden="true">${Array.from({ length: max + 1 }, (_, i) => `<i class="${i % 5 === 0 ? "big" : ""}" style="--i:${i}">${i % 10 === 0 ? `<b>${i}°</b>` : ""}</i>`).join("")}<em></em></span>`
      // v295: 조명 = 밝기 막대 10칸이 차오른다(손전등처럼). 칸마다 --i, 켜짐 정도는 CSS가 --v로 계산
      : `<span class="cc-gauge cc-bars" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</span>`) +
    `<input type="range" min="0" max="${max}" step="1" value="${value}" data-range="${kind}" aria-label="${label}" aria-valuetext="${text}"></div></div>`;
}
function ccShade(closed) {
  return `<button type="button" class="env-control env-shade" data-action="shade" aria-pressed="${closed}" aria-label="햇빛 가리개 ${closed ? "올리기" : "내리기"}">` +
    `<span class="env-label">${icon("window")}햇빛 가리개</span>` +
    `${climateImage(closed ? "shade-closed" : "shade-open")}` +
    `<span class="env-card-footer"><span class="env-shade-state">${closed ? "닫힘" : "열림"}</span><span class="switch${closed ? " on" : ""}" aria-hidden="true"><i></i></span></span></button>`;
}
function tempDial(v) {
  const N = 41, R = 132, r = 112, cx = 150, cy = 150, from = -210, span = 240;
  const lines = Array.from({ length: N }, (_, i) => {
    const t = i / (N - 1), ang = (from + span * t) * Math.PI / 180, big = i % 4 === 0;
    const x1 = cx + Math.cos(ang) * (big ? r - 8 : r), y1 = cy + Math.sin(ang) * (big ? r - 8 : r), x2 = cx + Math.cos(ang) * R, y2 = cy + Math.sin(ang) * R;
    return `<line data-at="${t.toFixed(4)}" class="${t <= v + 1e-6 ? "on" : ""}${big ? " big" : ""}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }).join("");
  return `<svg class="ct-dial-svg" viewBox="0 0 300 300" aria-hidden="true"><g class="arc-ticks">${lines}</g></svg>`;
}
const CLIMATE_IMAGE_PATH = "assets/images/climate/";
const CLIMATE_IMAGES = { temp: "temperature", seat: "seat-v3", light: "lighting" };
function climateImage(name) {
  return `<span class="env-art env-art-${name}" aria-hidden="true"><img src="${CLIMATE_IMAGE_PATH}${name}.png" alt="" width="660" height="660" decoding="async"></span>`;
}
// v460: 차량 환경 = 실내 사진 바탕 + 아래 한 줄 카드 네 장(사용자 시안, 카드 2번 — 라벨 / 큰 숫자 / 아래 꽉 찬 − | + 두 칸)
const ENV_ICON = { temp: "climate", seat: "seat", light: "light" };   // v464: 이름 옆 아이콘 다시(사용자)
// v487: 휴대폰(mobile-views.js environment)과 같은 조절 판 — 슬라이더는 cabin-controls.js가 끈다([data-env-hs])
const envSlide = (key, label, ic, value, min, max, unit) =>
  `<div class="envm-hs" data-env-hs="${key}" data-min="${min}" data-max="${max}" style="--v:${((value - min) / (max - min)).toFixed(4)}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}">` +
  `<span class="envm-line">${icon(ic)}<b>${label}</b><em><span data-env-hs-value>${value}</span>${unit}</em></span>` +
  `<span class="envm-on" aria-hidden="true"><span class="envm-line">${icon(ic)}<b>${label}</b><em><span data-env-hs-value>${value}</span>${unit}</em></span></span></div>`;
function envPanel() {
  const idx = BUILTIN_PRESETS.findIndex((p) => presetKind === "builtin" && preset === p.name);
  return `<section class="env-board cabin-island envm" aria-label="차량 환경 조절">` +
    `<div class="envm-seg" data-manual="${idx < 0}" role="group" aria-label="환경 설정"><i class="envm-pill" style="--i:${Math.max(0, idx)}"></i>${BUILTIN_PRESETS.map((p, i) => `<button data-preset="${esc(p.name)}" aria-pressed="${i === idx}">${esc(p.name)}</button>`).join("")}</div>` +
    `<div class="envm-temp"><span class="envm-temp-label">${icon("climate")}실내 온도</span><button class="envm-step" data-action="temp-down" aria-label="1도 낮추기"${temp <= TEMP_RANGE[0] ? " disabled" : ""}>${icon("minus")}</button><b class="setting-value" id="temp-value">${temp}<small>°C</small></b><button class="envm-step" data-action="temp-up" aria-label="1도 높이기"${temp >= TEMP_RANGE[1] ? " disabled" : ""}>${icon("plus")}</button></div>` +
    `<div class="envm-group">${envSlide("seat", "좌석 기울기", "seat", seatValue, ...SEAT_RANGE, "°")}${envSlide("light", "조명", "light", lightValue, 0, 100, "%")}` +
    `<button class="envm-hs envm-shade" data-action="shade" aria-pressed="${shade}" aria-label="햇빛 가리개 ${shade ? "올리기" : "내리기"}"><span class="envm-line">${icon("window")}<b>햇빛 가리개</b><span class="switch${shade ? " on" : ""}" aria-hidden="true"><i></i></span></span></button></div></section>`;
}
function envCard(kind, name, value, unit, min, max, label) {
  const step = (dir, disabled, action, glyph) => `<button type="button" class="env-card-btn" data-action="${kind}-${dir}" aria-label="${label} ${action}"${disabled ? " disabled" : ""}>${icon(glyph)}</button>`;
  return `<div class="env-card env-card-${kind}"><span class="env-card-label">${icon(ENV_ICON[kind])}${name}</span><span class="setting-value env-card-num" id="${kind}-value">${value}<small>${unit}</small></span>` +
    `<span class="env-card-split">${step("down", value <= min, "내리기", "minus")}${step("up", value >= max, "올리기", "plus")}</span></div>`;
}
function envShadeCard(closed) {
  // 지금 상태 칸은 파랑(누를 수 없음), 다른 칸을 누르면 바뀐다
  const btn = (txt, on) => `<button type="button" class="env-card-btn env-card-text${on ? " on" : ""}"${on ? ' aria-pressed="true" disabled' : ' data-action="shade"'}>${txt}</button>`;
  return `<div class="env-card env-card-shade"><span class="env-card-label">${icon("window")}햇빛 가리개</span><span class="setting-value env-card-num env-card-word">${closed ? "닫힘" : "열림"}</span>` +
    `<span class="env-card-split">${btn("열기", !closed)}${btn("닫기", closed)}</span></div>`;
}
function climateControl(kind, name, ic, value, unit, min, max, label) {
  const step = (dir, disabled, action, glyph) => `<button type="button" class="env-step" data-action="${kind}-${dir}" aria-label="${label} ${action}"${disabled ? " disabled" : ""}>${icon(glyph)}</button>`;
  const meter = kind === "temp" ? "" : `<i class="env-image-meter" aria-hidden="true" style="--fill:${(value - min) / (max - min) * 100}%"></i>`;
  return `<div class="setting env-control env-${kind}"><span class="env-label">${icon(ic)}${name}</span>` +
    `<div class="env-control-body"><span class="env-image-readout"><span class="setting-value env-number" id="${kind}-value">${value}<small>${unit}</small></span>${meter}</span>` +
    climateImage(CLIMATE_IMAGES[kind]) + `</div>` +
    `<div class="env-card-footer"><span class="env-caption">${ccCaption[kind](value)}</span><span class="env-adjust">${step("down", value <= min, "내리기", "minus")}${step("up", value >= max, "올리기", "plus")}</span></div></div>`;
}
function ccTemp(value) {
  const [lo, hi] = TEMP_RANGE, v = (value - lo) / (hi - lo);
  const step = (action, ic, off, label) => `<button type="button" class="cc-step" data-action="${action}" aria-label="${label}"${off ? " disabled" : ""}>${icon(ic)}</button>`;
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => `<i style="--at:${i}">${(lo + i) % 2 === 0 ? `<b>${lo + i}</b>` : ""}</i>`).join("");
  return `<div class="setting cc cc-temp" style="--v:${v.toFixed(4)};--n:${hi - lo}"><div class="ct-top"><span class="setting-title">실내 온도</span><span class="cc-caption" data-caption="temp">${ccCaption.temp(value)}</span></div>` +
    // v295: 눈금 다이얼(uberdesigner home widgets 참고) — 240° 호에 눈금 41개, 값까지 켜진다. 색은 22°보다 낮으면 파랑, 높으면 주황 쪽으로
    `<div class="ct-main">${step("temp-down", "minus", value <= lo, "1도 낮추기")}<div class="ct-dial">${tempDial(v)}<span class="setting-value metric" id="temp-value">${value}<small>°C</small></span></div>${step("temp-up", "plus", value >= hi, "1도 높이기")}</div>` +
    `<div class="ct-ruler"><div class="ct-ticks">${ticks}</div><span class="ct-mark" aria-hidden="true"></span><input type="range" min="${lo}" max="${hi}" step="1" value="${value}" data-range="temp" aria-label="실내 온도" aria-valuetext="${value}도"></div></div>`;
}
const ccSeat = (value) => ccSlider("seat", "좌석 기울기", "seat", value, SEAT_RANGE[1], "°", "좌석 기울기", value + "도");
const ccLight = (value) => ccSlider("light", "조명", "light", value, 100, "%", "실내 조명 밝기", value + "퍼센트");
function ccMusic() {
  const tr = musicSelected ? musicChoices.find((t) => t.id === musicTrack) : null;
  const eq = music ? `<span class="media-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>` : "";
  return `<div class="setting cc cc-music${music ? " is-playing" : ""}"><button type="button" class="cc-track" data-action="music-choose" aria-label="${tr ? "다른 음악 고르기" : "음악 고르기"}">${musicCover(musicNow())}` +
    `<span><b>${tr ? esc(tr.name) : "음악"}</b><small>${tr ? esc(tr.artist) : "Apple Music 인기곡 Top 100"}</small></span>${eq}</button>` +
    (tr ? `<button type="button" class="cc-play" data-action="music" aria-label="${music ? "음악 일시 정지" : "음악 재생"}">${icon(music ? "pause" : "play")}</button>`
        : `<button type="button" class="cc-play" data-action="music-choose" aria-label="음악 고르기">${icon("play")}</button>`) + `</div>`;
}

/* ── 07. 화면: 차량 환경 ─────────────────────────────────────── */
// 스테이지: 실내 렌더(조명·선쉐이드가 밝기로 반영됨) + 조절 대상 좌석 콜아웃 / 패널: 프리셋과 조작. 수치는 패널에만 둔다.
function environmentView() {
  // 좌표는 cabin.png(1536×1024) 기준. 실내 그림 위 반응형 인포그래픽 — 수치 없이 상태만 보여준다
  //   · 선쉐이드: 뒷좌석 쪽 창 두 장에 가림막(닫힘일 때 내려온다)
  //   · 조명: 천장 안쪽 테두리를 따라 퍼지는 빛(밝기만큼)
  //   · 온도: 뒷좌석 송풍구에서 오른쪽 뒷좌석으로 흐르는 바람(낮을수록 진하고 빠르게)
  //   · 좌석: 조절 대상 좌석 바닥의 선택 링 + 콜아웃
  const cool = 1 - (temp - TEMP_RANGE[0]) / (TEMP_RANGE[1] - TEMP_RANGE[0]);
  const windows = ["M209 226 336 213 304 318 197 312Z", "M418 199 688 171 686 284 396 317Z"];
  const cabinLayer = `<g class="cabin-fx" style="--cool:${cool.toFixed(3)}">` +
    `<defs><linearGradient id="shade-fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sf-a"/><stop offset="1" class="sf-b"/></linearGradient>` +
    `<filter id="cabin-soft" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="10"/></filter></defs>` +
    windows.map((d) => `<path class="cabin-shade" d="${d}"/>`).join("") +
    `<path class="cabin-glow" d="M206 206 L902 110 L1290 178" filter="url(#cabin-soft)"/><path class="cabin-glow-line" d="M206 206 L902 110 L1290 178"/>` +
    [0, 1, 2].map((i) => `<path class="cabin-air" style="--i:${i}" d="M${752 - i * 6} ${514 + i * 10}C${640 - i * 20} ${470 + i * 14} ${470 - i * 10} ${400 + i * 22} ${300 + i * 8} ${420 + i * 26}"/>`).join("") + `</g>`;
  const over = cabinLayer;   // v116: 내 좌석은 탑승 화면에서 이미 알려 준다
  // v231: 바닥에 닿는 그림자 — 차체 아래 가장자리(차 그림의 밑선을 따라)에 진한 접지 그림자, 그 둘레로 넓고 옅은 그림자. 공중에 떠 보이지 않게
  const cabinGround = `<defs><filter id="cabin-ground-near" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>` +
    `<filter id="cabin-ground-far" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="46"/></filter></defs>` +
    `<path class="cabin-ground far" filter="url(#cabin-ground-far)" d="M170 860 L560 860 L690 1010 L1470 760 L1430 690 L690 900 L560 800 L200 800Z"/>` +
    `<path class="cabin-ground near" filter="url(#cabin-ground-near)" d="M250 862 L560 856 L686 958 L1412 730 L1396 700 L690 920 L562 836 L262 838Z"/>`;
  return stage("environment",
    hiddenTitle("environment-copy", "차량 환경 · 오른쪽 뒷좌석") +
    // v460: 실내 사진이 값을 보여 준다 — 조명은 밝기, 햇빛 가리개는 창 위쪽이 어두워지며 내려오고, 온도는 22°에서 멀수록 옅은 파랑/주황 기운
    `<div class="env-photo" aria-hidden="true" style="--light:${lightValue / 100};--shade:${shade ? 1 : 0};--tint:${temp < 22 ? "var(--rgb-blue)" : "255, 140, 60"};--tint-a:${Math.min(0.14, Math.abs(temp - 22) * 0.025).toFixed(3)}"><img src="assets/images/climate/cabin-front.jpg" alt=""><i class="env-photo-shade"></i><i class="env-photo-tint"></i></div>` +
    sceneFigure("cabin", "SERO의 앞뒤 좌석, 센터콘솔과 대시보드", "cabin", over, cabinGround).replace('class="generated-figure generated-cabin"', `class="generated-figure generated-cabin" data-shade="${shade}" style="--light:${lightValue / 100}"`) +
    // v293: 실내 그림 대신 조절판이 왼쪽 큰 자리를 쓴다(그림은 휴대폰 화면이 가져다 쓰므로 마크업에만 남기고 차 화면에선 숨김), 오른쪽은 주행 화면과 같은 여정 카드
    // v485: 오른쪽 열 = 조절 판(세로 한 줄). 지도·타임라인은 뺐다(사용자), 왼쪽은 실내 사진만
    `<div class="panel-stack journey-stack env-stack">` +   // v486: 요금·도착 카드도 뺐다(사용자) — 오른쪽 열 = AI 카드 + 조절 판
    // v487: 휴대폰 차량 환경 UI를 그대로(사용자) — 프리셋 세그먼트 / 어두운 온도 카드(− 숫자 +) / 상자 전체 슬라이더(좌석·조명, 끈 만큼 어둡게 차오름) / 햇빛 가리개 스위치 줄
    envPanel() + `</div>`);
}

/* ── 08. 화면: 긴급 상황 ─────────────────────────────────────── */
// 주행 화면에서 이어지는 화면: 같은 영상 자리·같은 여정 카드에 급제동 상황이 끼어든다. 여정 수치는 주행처럼 카드에 둔다.
function situationView() {
  // 좌표는 emergency-ar.png(1670×941) 기준
  const over = callout(812, 405, 560, 150, "정차 이유", "전방 사고 차량", -1, "alert");
  return stage("situation",
    hiddenTitle("emergency-copy", "긴급 정차") +
    // 주행 화면의 안내 박스를 ride-cinema.js가 그대로 옮겨 꽂는다
    navBox() +
    // 영상 자리: 보던 영상이 멈추고 같은 화면이 전방 센서 뷰로 바뀐다
    `<section class="ride-cinema halt-cinema" aria-label="전방 센서 뷰"><div class="cinema-screen halt-screen">` +
    sceneFigure("emergency-ar", "전방 사고 차량과 빨간 장애물 경고", "road", over) +
    driveHud() + `<div class="halt-warning" role="alert">${icon("door")}<div><strong>문을 열지 말고 벨트를 맨 채 기다려 주세요.</strong><span>주변에 차량이 지나가고 있어요.</span></div></div></div></section>` +
    // 우측: 주행 화면의 여정 카드를 그대로 이어 쓰고, 수치 아래에 정차 경과와 도움 버튼을 둔다
    // v400: 정차 위치 카드와 진행 단계 카드를 나눈다(주행 화면의 지도 카드 / 수치 카드처럼). 핀은 채운 핀
    `<div class="panel-stack journey-stack halt-stack"><section class="drive-route halt-route card glass journey-overview" aria-label="정차 위치"><div class="journey-main"><div class="drive-route-map" aria-label="정차 위치">${cityMap({ compact: true })}</div>` +
    `<div class="drive-route-copy">${icon("pinFill")}<div><strong>${esc(trip.route.road)}에 정차</strong></div></div></div></section>` +
    `<section class="halt-route halt-steps card glass" aria-label="정차 후 진행 상황">` +
    // v116: 지금 손님에게 필요 없는 요금·'도착 확인 중'은 뺀다. 단계는 지금 + 다음 두 줄
    // v231: 짐작한 수치(대기 시간·도착 예정) 대신, 차가 실제로 한 일과 할 일을 차례로 — 지난 일 · 지금 · 다음
    `<div class="halt-body">` + routeSteps("emergency-steps", [
      // v288: 이미 끝난 세 단계는 한 줄로 접는다 — 지금 할 일(주변 확인)이 먼저 읽히게
      { title: "안전하게 정차", sub: "관제센터에 알리고 비상등을 켰어요.", meta: JOURNEY.brake, tone: "done" },   // v355: 정차 이유(사고 차량)는 장면 표시와 AI가 이미 알린다
      { title: "주변 확인 중", sub: "센서로 주변 차량과 사람을 확인하고 있어요.", meta: "지금", tone: "now alert" },
      { title: "돌아갈 길 찾기", sub: "막힌 차선을 피해 갈 수 있는지 살펴요.", tone: "next" },
      { title: "재출발 안내", sub: "안전이 확인되면 출발 전에 알려드릴게요.", tone: "next" },
    ], "정차 후 진행 상황") + `<div class="halt-help">${button(supportRequested ? "연결 요청 중" : "상담원 연결", "support", "outline", "support")}</div></div></section></div>`);
}

/* ── 09. 화면: 도착·결제·이용 종료 (v305) ─────────────────────── */
// 승객 확인 화면과 같은 틀 — 로고 · 한마디 · 출발/도착/소요 시간 · 결제. 결제가 끝나면 뒷문·트렁크가 나타나고, 이용 종료를 누르면 같은 틀로 마무리한다
function arrivalCopy() {   // 휴대폰도 같은 문구를 쓴다
  if (journeyPhase === "ended") return ["김민지 님, 이용해 주셔서 고마워요.", "영수증은 등록한 이메일로 보냈어요."];
  if (doors) return ["오른쪽 뒷문이 열렸어요.", "주변을 확인하고 내려 주세요."];
  if (paymentState === "paid") return ["결제가 끝났어요.", "짐을 챙겨 오른쪽 뒷문으로 내려 주세요."];
  if (paymentState === "processing") return ["결제하고 있어요.", "잠시만 기다려 주세요."];
  return [`${trip.name}에 도착했어요.`, "이용은 편안하셨나요?\n요금을 확인하고 결제해 주세요."];   // v391
}
// v391: 제목 속 목적지 이름만 시그니처 파랑(승객 확인의 이름과 같은 결) — 휴대폰도 쓴다
const markName = (title) => esc(title).replace(esc(trip.name), `<em class="pin-name">${esc(trip.name)}</em>`);
// v451: 출발·도착 = 두 점짜리 가로 경로(사용자) — 위 점선 경로(출발 회색 링 ─ 도착 파란 점, v453: 소요 시간은 뺐다), 아래 양끝에 장소와 시각. 차·휴대폰 같은 마크업
const tripSummary = () => `<div class="fin-trip fin-route" role="group" aria-label="이동 요약"><div class="fr-track"><i class="fr-dot fr-from" aria-hidden="true"></i><span class="fr-line"></span><i class="fr-dot fr-to" aria-hidden="true"></i></div>` +
  `<div class="fr-end"><b>${esc(tripOrigin.name)}</b><span>${JOURNEY.depart} 출발</span></div><div class="fr-end fr-end-to"><b>${esc(trip.name)}</b><span>${arrivalTime()} 도착</span></div></div>`;
// v477: 도착 결제 = 영수증 구조(사용자 레퍼런스) — 제목 / 큰 금액 / 굵은 두 줄(출발, 도착) / 옅은 세 줄(거리, 카드, 결제 상태) / 할 일 상자(글자 왼쪽, 흰 네모 화살표 오른쪽). 차와 휴대폰 같은 마크업
const finStatus = () => paymentState === "paid" ? "결제 완료" : paymentState === "processing" ? "카드사 승인 중" : "결제 전";
// v479: 할 일은 원래 버튼(.btn) — 주 버튼 파랑, 같이 놓이는 트렁크 등은 테두리 버튼, 둘이면 같은 폭 두 칸
const finBtn = (label, action, kind, extra = "", ic = "") => `<button class="btn ${kind}" data-action="${action}"${extra}>${ic ? icon(ic) : ""}${esc(label)}</button>`;
function finActs(device) {
  if (journeyPhase === "ended") return device === "phone" ? finBtn("영수증 받기", "send-receipt", "outline", "", "card") + finBtn("두고 내린 물건", "support", "outline", "", "bag") : "";
  if (paymentState === "pending") return finBtn("결제하기", "pay-now", "primary");
  if (paymentState === "processing") return `<button class="btn primary pay-busy" disabled><svg class="payment-spinner" viewBox="0 0 48 48" aria-hidden="true"><circle class="ring-track" cx="24" cy="24" r="19"/><circle class="ring-progress" cx="24" cy="24" r="19"/></svg>승인을 기다리고 있어요</button>`;
  return finBtn(trunk ? "트렁크 닫기" : "트렁크 열기", "trunk", "outline", ` aria-pressed="${trunk}"`, "bag") + (doors ? finBtn("이용 종료", "end-ride", "primary") : finBtn("오른쪽 뒷문 열기", "open-door", "primary"));
}
const finReceipt = (device) => `<section class="fin-rc" data-state="${paymentState}" aria-label="이용 요금"><div class="fin-rc-box"><div class="fin-rc-amt"><span>이용 요금</span><b>${money(trip.fare)}<small>원</small></b></div>` +   // v478: 금액 오른쪽, 왼쪽에 이용 요금
  `<dl class="fin-rc-rows"><div class="place"><dt>출발지</dt><dd>${esc(tripOrigin.name)}</dd></div><div class="place"><dt>도착지</dt><dd>${esc(trip.name)}</dd></div>` +   // v479: 시각은 빼고 이름만

  `<div><dt>이동 거리</dt><dd>${trip.distance}km</dd></div><div><dt>결제 카드</dt><dd>개인 카드 4821</dd></div><div><dt>결제 상태</dt><dd>${finStatus()}</dd></div></dl></div>` +   // v483: 금액~결제 상태를 한 상자(.fin-rc-box, 차만 W100)
  `<div class="fin-acts${device === "phone" ? " m-acts" : ""}${journeyPhase !== "ended" && paymentState === "paid" || journeyPhase === "ended" && device === "phone" ? " two" : ""}">${finActs(device)}</div></section>`;
function arrivalView() {
  const [title, note] = arrivalCopy(), ended = journeyPhase === "ended";
  return stage("arrival",
    hiddenTitle("arrival-copy", `${trip.name} ${ended ? "이용 종료" : "도착"}`) +
    `<section class="solo fin fin-receipt" data-payment="${paymentState}" data-ended="${ended}" aria-label="${ended ? "이용 종료" : "도착과 결제"}"><div class="fin-col"><h2>${markName(title)}</h2><p class="solo-note" role="status">${esc(note).replace(/\n/g, "<br>")}</p>` +
    finReceipt("car") + `</div></section>`);
}

/* ── 10. 화면 등록 ────────────────────────────────────────────── */
// app.js의 render()가 이 객체에서 현재 화면 함수를 찾는다. (app.js보다 먼저 로드)
return {
  verify: verifyView, _pinNote: pinNote, _arrivalCopy: arrivalCopy, _markName: markName, _tripSummary: tripSummary, _finReceipt: finReceipt,
  start: startView,
  driving: drivingView,
  edit: editView,
  environment: environmentView,
  // v115 조절 카드: 입력 중 즉시 다시 그릴 때 screen-hooks가 쓴다
  _seatFanPath: seatFanPath, _dotNumber: dotNumber, _ccCaption: ccCaption,
  situation: situationView,
  arrival: arrivalView,
};
})();
