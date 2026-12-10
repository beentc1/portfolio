/* ================================================================
   SERO 앱 코어 — 상태, 데이터, 화면 이동, 이벤트
   ----------------------------------------------------------------
   화면 마크업은 js/screens/templates.js(screenViews)가 만들고, 이 파일은 상태와 동작을 맡는다.
   뒤에 로드되는 voice.js·screen-hooks.js·motion.js·cabin-motion.js·scene-motion.js가 render()를 차례로 감싼다.
   ※ render/go/toast/button/icon 등은 다른 파일이 전역으로 참조한다. 이름을 바꾸면 기능이 끊긴다.

   CODE INDEX
   01. CONFIG / CONSTANTS     (조절값, 아이콘 경로, 화면 목록)
   02. STATE                  (여정·환경·음악·결제 상태)
   03. DATA / MODEL           (목적지, 현재 여정, 저장한 설정)
   04. HELPERS                (금액·조사·시간 계산)
   05. TRIP LOGIC             (여정 계산, 편집 선택, 여정 단계, 상태 문구)
   06. FOCUS / DIALOG BASE    (포커스 기억·복원, 대화상자 배경 차단)
   07. RENDER / NAVIGATION    (render, go, toast, 확인 대화상자)
   08. SETTINGS STORAGE       (내 설정 저장)
   09. MUSIC                  (Web Audio 합성 재생, 음악 고르기)
   10. PRESETS                (프리셋 적용, 설정 저장 대화상자)
   11. UI EVENT LISTENERS     (클릭, 입력, 키보드, 그리드)
   12. LAYOUT                 (기기 화면 크기 맞춤)
   13. ENTRY POINT            (최초 화면 결정과 렌더)
   ================================================================ */

/* ── 01. CONFIG / CONSTANTS ───────────────────────────────────── */
const TEMP_RANGE = [18, 28];            // [조절값] 실내 온도 범위(°C)
const SEAT_RANGE = [0, 30];             // [조절값] 좌석 기울기 범위(°)
const SAVED_SETTINGS_MAX = 3;           // [조절값] 저장할 수 있는 내 설정 수
const SETTING_NAME_MAX = 12;            // [조절값] 내 설정 이름 최대 글자 수
const PAYMENT_DEMO_MS = 2400;           // [조절값] 결제 데모 처리 시간 (LAB: 세 단계가 차례로 체크될 시간)
const TOAST_MS = 3500;                  // [조절값] 토스트 표시 시간
// 아이콘: js/core/icons.js의 SERO_ICONS (24×24 · 선 1.75 · 둥근 끝). 없는 이름은 car로 대신한다.
const icon = (n) => `<svg class="icon icon-${n}" viewBox="0 0 24 24" aria-hidden="true">${SERO_ICONS[n] || SERO_ICONS.car}</svg>`;
// 화면 목록: [id, 영문 이름, 한글 이름] — 리뷰 바와 키보드 1~6 순서
const screens = [["verify", "Passenger Check", "승객 확인"], ["start", "Ride Start", "탑승 확인"], ["driving", "Driving Status", "주행 상태"], ["edit", "Edit Trip", "여정 변경"], ["environment", "Ride Environment", "차량 환경"], ["situation", "Situation Response", "긴급 상황"], ["arrival", "Arrival", "도착 하차"]];

/* ── 02. STATE ────────────────────────────────────────────────── */
let editMode = "destination", selectedStopover = null, stopoverConfirmed = false, destinationQueryBeforeStopover = "";
// v372: 음악 = Apple Music 한국 인기곡 Top 100(2026-12-05 차트, rss.marketingtools.apple.com). 예전 분위기 세 가지(잔잔한 멜로디·가벼운 리듬·고요한 앰비언트)와 합성음은 뺐다.
//   실제 음원은 없다 — 재생은 화면 표시(진행 막대)만, 곡 길이도 예시 값. 표지는 v373부터 실제 앨범 그림(assets/music/covers)
const MUSIC_CHART_DATE = "12월 5일";
const MUSIC_CHART = [["체포하겠어","아일릿"],["NEON","A2O & A2O LITE"],["Love Options","베스티"],["꿈꾸던 어른이 되었나요?","머무르"],["With","리센느"],["REDRED","코르티스"],["KISS N TELL","aespa"],["백화요란 (Inside Out)","리센느"],["RUDE!","Hearts2Hearts"],["Love is Blind (feat. Jung Kook)","코드 쿤스트"],["삐그덕 (feat. 아이유)","Crush"],["LOVE ATTACK","리센느"],["Angel Bite","투모로우바이투게더"],["It's Me","아일릿"],["하지하지마","GOT7"],["All I Want for Christmas Is You","Mariah Carey"],["사랑한 만큼","팀"],["SUN KISS","튜이드"],["Rose (feat. Skinny Brown & Homeboy)","양홍원"],["Ling Ling","검정치마"],["Lemon Tang","Hearts2Hearts"],["LEMONADE","aespa"],["Magnetic","아일릿"],["한시 오분 (1:05)","검정치마"],["BAD","에이티즈"],["404 (New Era)","키키"],["Prankstar (feat. DPR IAN)","코드 쿤스트"],["사랑하게 될 거야","한로로"],["외사랑 (feat. 최유리)","진영"],["영원은 그렇듯","리도어"],["Looks Can Kill","아이브"],["눈이 오잖아(feat. 헤이즈)","이무진"],["거리에서","성시경"],["Last Christmas (Single Version)","Wham!"],["Deja Vu","리센느"],["0+0","한로로"],["생각을 멈추다 보면","최유리"],["Unspecial","태연"],["첫 눈","EXO"],["FOCUS","Hearts2Hearts"],["노스탈지아","BIG Naughty"],["입춘","한로로"],["How Sweet","뉴진스"],["거리에서 (feat. ASH ISLAND)","릴러말즈"],["EVERYTHING","검정치마"],["Pop Off Pop Off","키키"],["Kaylee (feat. DIMO REX)","코드 쿤스트"],["And July (feat. DEAN & dj friz)","헤이즈"],["Whiplash","aespa"],["Flying High With U","빈첸"],["Hype Boy","뉴진스"],["Santa Tell Me","Ariana Grande"],["Antifreeze","검정치마"],["Nicole Kidman","ADÉLA"],["Eyes (feat. Crush)","코드 쿤스트"],["Love Love Love (feat. 융진)","에픽하이"],["Attention","뉴진스"],["빌려온 고양이 (Do the Dance)","아일릿"],["Heroine","백 넘버"],["Vancouver","BIG Naughty"],["CRASH","ALLDAY PROJECT"],["STYLE","Hearts2Hearts"],["toxic till the end","로제"],["It's You (feat. NO:EL)","한요한"],["Underneath the Tree","Kelly Clarkson"],["사랑으로","wave to earth"],["사랑은 왜 해","최정철"],["KISS KISS KISS (Prod. by Hukky Shibaseki) [feat. SUNWOO]","나우아임영 & Royal 44"],["그대 작은 나의 세상이 되어","카더가든"],["yours","데이먼스 이어"],["사계","양홍원"],["Antifreeze","백예린"],["ICONIC HEART (Korean Version)","Hearts2Hearts"],["어떻게 이별까지 사랑하겠어, 널 사랑하는 거지","악뮤"],["Next Level","aespa"],["The Chase","Hearts2Hearts"],["Heavy Serenade","NMIXX"],["기립 (GiiiRIP)","BIGBANG"],["Lucky Girl Syndrome","아일릿"],["A","GOT7"],["그녀가 웃잖아","김형중"],["눈사람","정승환"],["그대만 있다면 (영화 '여름날 우리')","Nerd Connection"],["사랑은 봄비처럼...이별은 겨울비처럼","임현정"],["hate that i made you love me","Ariana Grande"],["사쿠란보","최예나"],["사랑합니다...","팀"],["Trip (feat. Hannah)","릴러말즈"],["Jingle Bell Rock","Bobby Helms"],["좋은 밤 좋은 꿈","Nerd Connection"],["Pinball","리센느"],["It's Beginning To Look a Lot Like Christmas","Michael Bublé"],["Pretty Girl","리센느"],["Bloody Paradise","엔하이픈"],["Skrr (feat. 지젤)","김하온"],["널","이소라"],["Sink! (feat. WOODZ)","코드 쿤스트"],["Sunflower (Spider-Man: Into the Spider-Verse)","Post Malone & Swae Lee"],["Moonride","Hearts2Hearts"],["손님","악뮤"]];
const musicChoices = MUSIC_CHART.map(([name, artist], i) => {
  let h = 0; for (const c of name + artist) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return { id: "kr" + (i + 1), rank: i + 1, name, artist, sec: 150 + h % 80, hue: h % 360, hue2: (h >>> 9) % 360 };
});
let weatherKind = new URLSearchParams(location.search).get("weather") === "rain" ? "rain" : "cloud";   // v372: 날씨 위젯 예시 — 구름 조금 / 비
let musicTrack = "kr1", musicPos = 0, musicTimer = null, musicSession = 0, musicSelected = false;
const musicNow = () => musicChoices.find((t) => t.id === musicTrack) || musicChoices[0];
const musicTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
// v372: 음악 표지 — 실제 앨범 표지가 없어서 곡마다 정해지는 두 색으로 그린 그림(app.js musicChoices hue·hue2)
const musicCover = (t, cls = "") =>
  `<span class="music-cover${cls ? " " + cls : ""}" style="--h1:${t.hue};--h2:${t.hue2};background-image:url(assets/music/covers/${t.id}.jpg)" aria-hidden="true"></span>`;   // v373: 실제 앨범 표지(Apple 차트 artwork 400px, assets/music/covers/kr1~100.jpg). 색은 표지가 늦을 때 바탕
let paymentState = "pending", paymentTimer = null;   // v122: 도착하면 결제 전 상태부터 보여 준다
// v297 승객 확인: 휴대폰에 뜬 번호(pin)를 차 화면에 입력한다(pinEntry). 번호는 차가 정하고 휴대폰은 받아서 보여 준다(remote-bridge.js)
const newPin = () => String(Math.floor(100000 + Math.random() * 900000));
let pin = newPin(), pinEntry = "", pinState = "";   // pinState: "" 입력 중 · "wrong" 틀림 · "ok" 확인됨
let journeyPhase = "boarding", stopRequested = false, supportRequested = false, selectionConfirmed = false;
let current = "start", temp = 22, preset = "기본", presetKind = "builtin", changed = false, doors = false, shade = false, music = false, trunk = false, seatValue = 8, lightValue = 50;
// DOM 참조
const content = document.querySelector("#content");

/* ── 03. DATA / MODEL ─────────────────────────────────────────── */
// v285: 출발지 = 인덕원역 앞 흥안대로 승차 지점(역 노드에서 약 50m, 남쪽 방향으로 바로 출발 — 경로는 assets/data/indeogwon-routes.json의 OSRM 실제 도로)
const tripOrigin = { name: "인덕원역7번출구", lngLat: [126.976624, 37.401206] };   // v397: 지도 이름표("현재 인덕원역7번출구")와 같은 탑승지 이름(사용자)
const destinations = { coex: { name: "계원예술대학교", address: "경기도 의왕시 계원대학로 66", lngLat: [126.9803699, 37.3786787], eta: "16:08", minutes: 6, distance: 3.3, left: 1.8, fare: 6400 }, office: { name: "백운호수", address: "경기도 의왕시 백운로 호수 진입부", lngLat: [127.0004135, 37.3807762], eta: "16:15", minutes: 13, distance: 5.4, fare: 7900 }, lakepark: { name: "백운호수 공영주차장", address: "경기도 의왕시 학의동 호수 남쪽 주차장", lngLat: [127.0011, 37.3801], routeAs: "office", eta: "16:16", minutes: 14, distance: 5.5, fare: 8000 }, lakewalk: { name: "백운호수 둘레길 입구", address: "경기도 의왕시 학의동 데크길 시작점", lngLat: [127.0018, 37.3813], routeAs: "office", eta: "16:17", minutes: 15, distance: 5.6, fare: 8100 }, lakecafe: { name: "백운호수 카페거리", address: "경기도 의왕시 학의동 호수 동쪽", lngLat: [127.0029, 37.3822], routeAs: "office", eta: "16:18", minutes: 16, distance: 5.8, fare: 8300 }, lakepark2: { name: "백운호수 수변공원", address: "경기도 의왕시 학의동 호수 북쪽 산책로", lngLat: [127.0007, 37.3829], routeAs: "office", eta: "16:19", minutes: 17, distance: 5.9, fare: 8400 }, work: { name: "직장", address: "경기도 안양시 평촌대로212번길", lngLat: [126.9598, 37.3912], eta: "16:10", minutes: 8, distance: 3.8, fare: 6800 }, home: { name: "집", address: "경기도 의왕시 내손순환로", lngLat: [126.9862, 37.3858], eta: "16:09", minutes: 7, distance: 3.6, fare: 6600 } };
Object.assign(destinations.coex, { id: "coex", route: { road: "흥안대로", waypoint: "계원대학로", nextTurn: "좌회전", nextDistance: 900, instruction: "흥안대로에서 계원대학로로 들어가 계원예술대학교로 이동해요" } });
Object.assign(destinations.office, { id: "office", route: { road: "백운로", waypoint: "백운호수 진입부", nextTurn: "직진", nextDistance: 300, instruction: "계원대학로와 문화예술로를 지나 백운로 방면으로 이동해요" } });
Object.assign(destinations.home, { id: "home", route: { road: "흥안대로", waypoint: "내손로", nextTurn: "좌회전", nextDistance: 500, instruction: "흥안대로에서 내손로로 들어가 집으로 이동해요" } });
Object.assign(destinations.work, { id: "work", route: { road: "흥안대로", waypoint: "평촌대로", nextTurn: "우회전", nextDistance: 600, instruction: "흥안대로에서 평촌대로로 들어가 직장으로 이동해요" } });
// v320 내 장소(승객 프로필): 목적지 변경의 검색창 아래 버튼. +로 더 담는다
let savedPlaces = ["home", "coex", "work"];
const PLACE_PRESET = { home: ["집", "home"], coex: ["학교", "school"], work: ["직장", "work"] };
// v124: 나머지 장소(연관 장소·직장)는 id와 경로 안내를 기준 장소에서 이어 받는다
for (const [id, d] of Object.entries(destinations)) { d.id = d.id || id; if (!d.route) d.route = { ...(destinations[d.routeAs] || destinations.home).route, waypoint: d.name }; }
// [조절값] 이번 이동의 시간표 — 모든 화면의 시계·남은 시간·도착 시각·지도 진행률이 이 값을 읽는다.
// 15:57 탑승 → 15:58 출발 → 16:02 주행(남은 6분·1.8km, 인덕원역 → 계원예술대학교 3.3km) → 16:03 급제동 → 16:05 재출발 → 16:10 도착(정차 2분만큼 늦어짐)
const JOURNEY = { boardingNow: "15:57", depart: "15:58", movingNow: "16:02", brake: "16:03", resume: "16:05", stopMinutes: 2, progress: { boarding: 0, moving: 0.45, waiting: 0.52, arrived: 1, ended: 1 } };
let trip = { ...destinations.coex }, selectedDestination = "office", destinationQuery = "", savedSettings = [];
try {
  const stored = JSON.parse(localStorage.getItem("sero-saved-settings") || "[]");
  savedSettings = Array.isArray(stored) ? stored.filter((p) => p && typeof p.name === "string" && p.name.trim().length > 0 && p.name.length <= SETTING_NAME_MAX && Number.isFinite(p.temp) && p.temp >= TEMP_RANGE[0] && p.temp <= TEMP_RANGE[1] && Number.isFinite(p.seat) && p.seat >= SEAT_RANGE[0] && p.seat <= SEAT_RANGE[1] && Number.isFinite(p.light) && p.light >= 0 && p.light <= 100 && typeof p.shade === "boolean" && typeof p.music === "boolean").slice(0, SAVED_SETTINGS_MAX) : [];
} catch {
}

/* ── 04. HELPERS ──────────────────────────────────────────────── */
// 받침에 따라 "로/으로"를 붙인다 (한글 음절 = 0xAC00 + 초성·중성·종성 조합, 종성 0 또는 ㄹ(8)이면 "로")
const toward = (name) => name + ((name.charCodeAt(name.length - 1) - 44032) % 28 === 0 || (name.charCodeAt(name.length - 1) - 44032) % 28 === 8 ? "로" : "으로");
// v322 문구 규칙(사용자): 가운뎃점은 쓰지 않고(넓은 간격으로), 문장 끝에는 마침표를 찍는다. 두 문장이면 줄을 바꾼다 — 알림·팝업·AI 문구는 여기를 거친다
const GAP = "\u2003";
const plain = (s) => String(s).replace(/[“”‘’"]/g, "").replace(/\s*·\s*/g, GAP).replace(/[.!]\s+/g, ".\n").replace(/([가-힣][요다])$/gm, "$1.");
const money = (n) => n.toLocaleString("ko-KR");
const signedMoney = (n) => (n > 0 ? "+" : "") + money(n);
const signedDistance = (n) => (n > 0 ? "+" : "") + Number(n.toFixed(1));
// 2026-12-09: 목록 안에서만 스크롤 — scrollIntoView는 바깥 페이지(쇼잉·짝 화면에 iframe으로 들어간 경우)까지 스크롤했다
function scrollWithin(el, center = false) {
  if (!el) return;
  const can = (p) => { const cs = getComputedStyle(p); return (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(cs.overflowY)) || (p.scrollWidth > p.clientWidth + 1 && /auto|scroll/.test(cs.overflowX)); };
  let p = el.parentElement; while (p && p !== document.body && !can(p)) p = p.parentElement;
  if (!p || p === document.body) return;
  const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
  if (center) { p.scrollTop += (a.top + a.height / 2) - (b.top + b.height / 2); return; }
  if (a.top < b.top) p.scrollTop -= b.top - a.top; else if (a.bottom > b.bottom) p.scrollTop += a.bottom - b.bottom;
  if (a.left < b.left) p.scrollLeft -= b.left - a.left; else if (a.right > b.right) p.scrollLeft += a.right - b.right;
}
const escapeHTML = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function later(time, minutes) {
  const [h, m] = time.split(":").map(Number);
  const value = h * 60 + m + minutes;
  return String(Math.floor(value / 60) % 24).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}

// 시간표 도우미: 실제 도착 시각(급제동 정차만큼 늦어짐), 지금 시각, 걸린 시간
const delayed = () => trip.id === "coex" && !trip.stopover;   // 시간표는 기본 목적지 이동을 기준으로 한다
// v326: 긴급 정차를 겪은 이동만 2분 늦어진다 — 시계·도착 예정·소요 시간·지도 위치가 모두 이 값을 따른다
let halted = false, haltClock = null;
function setHalted(on) {
  if (on === halted) return;
  halted = on;
  const d = on ? JOURNEY.stopMinutes : -JOURNEY.stopMinutes;
  for (const p of Object.values(destinations)) p.eta = later(p.eta, d);
  trip.eta = later(trip.eta, d);
}
function tickHalt(minutes) {   // 긴급 단계가 끝날 때마다 두 기기 시계도 나아간다
  haltClock = later(JOURNEY.brake, Math.min(minutes, JOURNEY.stopMinutes));
  document.querySelectorAll("#status-clock, [data-ios-clock]").forEach((el) => el.textContent = clockNow());
}
const movingProgress = () => halted ? 0.55 : JOURNEY.progress.moving;
const arrivalTime = () => trip.eta;
const clockNow = () => ({ verify: "15:56", boarding: JOURNEY.boardingNow, moving: halted ? JOURNEY.resume : JOURNEY.movingNow, waiting: haltClock || JOURNEY.brake, arrived: arrivalTime(), ended: arrivalTime() })[journeyPhase] || JOURNEY.movingNow;
const minutesBetween = (a, b) => { const [h1, m1] = a.split(":").map(Number), [h2, m2] = b.split(":").map(Number); return h2 * 60 + m2 - h1 * 60 - m1; };
// 지도 진행률(0~1): live-map.js가 지난 구간·차 위치를 그릴 때 읽는다
// v385: 주행 중엔 진행 막대와 같은 값(liveRoute — 1.5초마다 조금씩 나아감)을 쓴다. 지도 차 위치가 고정값(45%)에 멈춰 막대와 어긋났다(사용자)
// v418: 목적지를 바꾼 여정도 주행 중엔 진행률을 준다(전엔 0 — 지도의 차가 출발지로 돌아갔다). 바뀐 경로에 맞추는 건 live-map.js routeNow
window.seroJourneyProgress = () => journeyPhase === "moving" ? liveRoute().p : ["arrived", "ended"].includes(journeyPhase) ? 1 : JOURNEY.progress[journeyPhase] ?? 0;

/* ── 05. TRIP LOGIC ───────────────────────────────────────────── */
// 경유지가 있으면 +5분, +2,000원, +1.2km (데모 계산값)
function buildTrip(id, stopoverId = null) {
  const base = destinations[id];
  const t = { ...base, route: { ...base.route } };
  if (stopoverId && destinations[stopoverId] && stopoverId !== id) {
    const stop = destinations[stopoverId];
    // v285: 들르는 만큼 — 계원예대 가는 길에 백운호수(주변 장소 포함)에 들르면 실제 경로로 +4.7km·+16분, 그 밖은 +1.2km·+5분. 요금 = 경유 2,000원 + 늘어난 거리 km당 700원
    const [addMin, addKm] = id === "coex" && (stopoverId === "office" || stop.routeAs === "office") ? [16, 4.7] : id === "coex" && stopoverId === "home" ? [8, 2.4] : id === "coex" && stopoverId === "work" ? [13, 3.9] : [5, 1.2];
    Object.assign(t, { stopoverId, stopover: stop.name, minutes: base.minutes + addMin, fare: base.fare + 2e3 + Math.round(addKm * 7) * 100, distance: +(base.distance + addKm).toFixed(1), eta: later(base.eta, addMin) });
    t.route = { ...stop.route, waypoint: stop.name, instruction: `${stop.name}에 들른 뒤 ${toward(base.name)} 이동해요` };
  }
  return t;
}
function candidateTrip() {
  return buildTrip(selectedDestination, trip.stopoverId);
}
function previewTrip() {
  return editMode === "stopover" ? buildTrip(trip.id, selectedStopover) : candidateTrip();
}
function routeDetails(t = trip) {
  return t.route || { road: "도산대로", waypoint: "청담사거리", nextTurn: "우회전", nextDistance: "300m", instruction: "우회전 후 직진해요" };
}
function activeSelectionId() {
  return editMode === "stopover" ? selectedStopover : selectedDestination;
}
function hasEditSelection() {
  return editMode === "stopover" ? stopoverConfirmed : selectionConfirmed;
}
function selectEditPlace(id) {
  if (editMode === "stopover") {
    if (id === trip.id) return;
    selectedStopover = id;
    stopoverConfirmed = true;
  } else {
    selectedDestination = id;
    selectionConfirmed = true;
  }
}
function resetEditMode() {
  destinationQuery = "";
  selectionConfirmed = false;   // v305: 들어올 때마다 아무것도 고르지 않은 채로 — 지도는 지금 경로, 아래 카드는 숨김
  editMode = "destination";
  selectedStopover = null;
  stopoverConfirmed = false;
}
function editPrompt() {
  return `<div class="destination-prompt"><h2>${editMode === "stopover" ? "경유할 곳을 선택해 주세요." : "바꿀 목적지를 선택해 주세요."}</h2><p class="muted">검색 결과나 저장한 장소를 눌러주세요.</p></div>`;
}
function tripChangeNote() {
  if (editMode === "stopover") return `${destinations[selectedStopover]?.name || "선택한 장소"}에 들른 뒤 ${toward(trip.name)} 이동해요.`;
  if (selectedDestination === trip.id) return "지금과 같은 목적지예요. 이동 시간과 요금도 그대로예요.";
  if (trip.stopoverId === selectedDestination) return "경유지가 새 목적지가 되어, 중복 경유는 빼고 이동해요.";
  if (trip.stopover) return `${trip.stopover} 경유는 그대로 유지해요.`;
  return "버튼을 눌러야 목적지가 바뀌어요.";
}
function placePresets() {
  return `<div class="place-presets" role="group" aria-label="내 장소">` + savedPlaces.map((id) => { const [name, ic] = PLACE_PRESET[id] || [destinations[id].name, "pin"], on = hasEditSelection() && activeSelectionId() === id;
    return `<button data-place="${id}" aria-pressed="${on}"${id === trip.id ? " disabled" : ""}>${icon(ic)}${name}</button>`; }).join("") +
    `<button class="add" data-action="add-place" aria-label="내 장소 추가">${icon("plus")}</button></div>`;
}
function addPlaceDialog() {
  beginDialog();
  const left = Object.keys(destinations).filter((id) => !savedPlaces.includes(id));
  document.querySelector("#modal").innerHTML = `<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">어떤 장소를 추가할까요?</h2>` +
    `<div class="place-choices">${left.map((id) => `<button class="option" data-action="save-place" data-id="${id}"><div class="option-icon">${icon("pin")}</div><div><strong>${destinations[id].name}</strong><span>${destinations[id].address}</span></div></button>`).join("") || "<p>모든 장소를 담았어요.</p>"}</div>` +
    `<div class="dialog-actions">${button("닫기", "close-modal", "outline")}</div></section></div>`;
  syncDialogBackground();
  document.querySelector(".dialog button").focus();
}
function destinationResults() {
  const results = Object.entries(destinations).filter(([id, t]) => id !== trip.id && (destinationQuery.trim() || !savedPlaces.includes(id)) && (t.name + t.address).replace(/\s/g, "").includes(destinationQuery.replace(/\s/g, ""))).slice(0, destinationQuery.trim() ? 99 : 4);   // v117: 경유지 고르기에서는 최종 목적지를 목록에서 뺀다
  return results.length ? results.map(([id, t]) => `<button class="option ${hasEditSelection() && activeSelectionId() === id ? "selected" : ""}" data-destination="${id}" ${editMode === "stopover" && id === trip.id ? "disabled" : ""}><div class="option-icon">${icon("pin")}</div><div><strong>${t.name}</strong><span>${t.address}${editMode === "stopover" && id === trip.id ? " · 최종 목적지" : ""}</span></div>${hasEditSelection() && activeSelectionId() === id ? icon("check") : ""}</button>`).join("") : '<p class="empty-results">검색 결과가 없어요.<br>다른 장소로 검색해 주세요.</p>';
}
function canEditTrip() {
  return ["boarding", "moving", "waiting"].includes(journeyPhase);
}
function canRequestStop() {
  return journeyPhase === "moving";   // v117: 이미 멈춘 긴급 정차 중에는 정차 요청이 의미 없다
}
// v288: 주행 중 살아 있는 숫자(다음 안내까지 거리·진행률)를 차와 휴대폰이 같은 값으로 — 각자 열린 시점부터 세지 않고 벽시계 1.5초 칸으로 계산한다
function liveRoute(now = Date.now()) {
  const nd = Number(trip.route?.nextDistance) || 300, steps = Math.max(1, Math.floor((nd - 40) / 20) + 1), k = Math.floor(now / 1500) % steps;
  return { dist: nd - 20 * k, p: Math.min(0.98, movingProgress() + 0.004 * k) };
}
function canOpenExit() {
  return ["arrived", "ended"].includes(journeyPhase);
}
function setJourneyPhase(phase) {
  haltClock = null;
  if (phase === "waiting") setHalted(true);
  if (phase === "verify" || phase === "boarding") setHalted(false);
  journeyPhase = phase;
  if (["boarding", "moving", "waiting"].includes(phase)) {
    doors = false;
    trunk = false;
  }
  if (["arrived", "ended"].includes(phase)) stopRequested = false;
  if (phase === "arrived") { clearTimeout(paymentTimer); paymentState = "pending"; }
  if (phase === "boarding") {
    doors = false;
    trunk = false;
    stopRequested = false;
    supportRequested = false;
  }
  if (phase === "ended") {
    stopRequested = false;
    supportRequested = false;
  }
}
function selectScenario(s) {
  if (["verify", "start", "driving"].includes(s)) setHalted(false);   // 처음부터 다시 보는 이동은 제시간
  clearTimeout(paymentTimer);
  paymentState = "pending";   // v127: 어떤 경로로 들어와도 도착 화면은 결제 대기부터
  resetEditMode();
  doors = false;
  trunk = false;
  stopRequested = false;
  supportRequested = false;
  closeDialog();
  if (s === "start") {
    trip = { ...destinations.coex };
    selectedDestination = "office";
  }
  if (s === "verify") { if (journeyPhase !== "verify") pin = newPin(); pinEntry = ""; pinState = ""; }
  setJourneyPhase({ verify: "verify", start: "boarding", situation: "waiting", arrival: "arrived" }[s] || "moving");
  go(s);
}
function vehicleStatus() {
  if (journeyPhase === "ended") return "이용 종료";
  if (journeyPhase === "boarding") return "모든 문 닫힘";
  // v245: 문 상태는 '탑승 닫힘 → 주행 잠김 → 도착 잠금 풀림'으로 이어 읽히게 — 도착하면 잠금이 풀렸다는 걸 먼저 말한다
  if (journeyPhase === "arrived") return doors ? `오른쪽 뒷문 열림${trunk ? " · 트렁크 열림" : ""}` : `잠금 풀림 · 오른쪽 뒷문으로 내려요${trunk ? " · 트렁크 열림" : ""}`;
  if (stopRequested) return "정차 요청 중";
  return "모든 문 잠김";
}
const button = (text, action, kind = "primary", ic = "") => `<button class="btn ${kind}" data-action="${action}"${action === "temp-up" ? ' aria-label="온도 올리기"' : action === "temp-down" ? ' aria-label="온도 낮추기"' : ""}>${ic ? icon(ic) : ""}${text}</button>`;

/* ── 06. FOCUS / DIALOG BASE ──────────────────────────────────── */
function rememberFocus() {
  const element = document.activeElement;
  if (!element?.matches("button,input,select,textarea,a,summary,[tabindex]")) return null;
  let selector = element.id ? "#" + CSS.escape(element.id) : null;
  if (!selector) {
    const key = [...element.attributes].find((a) => a.name.startsWith("data-"));
    if (key) selector = element.tagName.toLowerCase() + "[" + key.name + '="' + CSS.escape(key.value) + '"]';
  }
  return { element, selector };
}
function restoreFocus(saved) {
  if (!saved) return;
  const target = saved.element.isConnected ? saved.element : saved.selector ? document.querySelector(saved.selector) : null;
  if (target && !target.disabled && !target.closest("[inert]")) {
    target.focus({ preventScroll: true });
    return;
  }
  const heading2 = document.querySelector("#content h1");
  if (heading2 && !heading2.closest("[inert]")) {
    heading2.tabIndex = -1;
    heading2.focus({ preventScroll: true });
  }
}
let modalReturnFocus = null;
function syncDialogBackground() {
  const blocked = Boolean(document.querySelector(".dialog"));
  document.querySelectorAll(".status,#content,#controls,.review,#agent-status").forEach((el) => el.inert = blocked);
}
function beginDialog() {
  if (!document.querySelector(".dialog")) modalReturnFocus = rememberFocus();
}

/* ── 07. RENDER / NAVIGATION ──────────────────────────────────── */
// ※ 다른 파일이 render를 감싼다. 여기서는 화면·상태 바·컨트롤 바를 그리는 기본 동작만 둔다.
function render() {
  const presetScroll = document.querySelector(".presets")?.scrollLeft || 0;
  const focused = rememberFocus();
  document.querySelector("#device").dataset.screen = current;
  content.innerHTML = screenViews[current]();
  const presetRail = document.querySelector(".presets");
  if (presetRail) presetRail.scrollLeft = presetScroll;
  document.querySelector("#status-text").innerHTML = icon("shield") + vehicleStatus();
  const tempStatus = document.querySelector("#temp-status"); if (tempStatus) tempStatus.textContent = temp;
  document.querySelector("#status-clock").textContent = clockNow();
  document.querySelector("#screen-nav").innerHTML = screens.map((s, i) => `<button data-scenario="${s[0]}" class="${current === s[0] ? "active" : ""}" aria-current="${current === s[0] ? "page" : "false"}">${s[2]}</button>`).join("");
  document.querySelector("#controls").innerHTML = `<div class="control-nav"><i class="nav-pill" aria-hidden="true"></i><button data-screen="driving" class="${["start", "driving", "situation", "arrival"].includes(current) ? "active" : ""}" aria-current="${["start", "driving", "situation", "arrival"].includes(current) ? "page" : "false"}">${icon("car")}이동 정보</button><button data-screen="edit" class="${current === "edit" ? "active" : ""}" aria-current="${current === "edit" ? "page" : "false"}" ${!canEditTrip() ? "disabled" : ""}>${icon("route")}목적지 변경</button><button data-screen="environment" class="${current === "environment" ? "active" : ""}" aria-current="${current === "environment" ? "page" : "false"}">${icon("climate")}차량 환경</button></div><div class="control-support">${journeyPhase === "waiting" ? "" : button(supportRequested ? "연결 요청 중" : "도움 요청", "support", "outline", "support")}${canRequestStop() ? button(stopRequested ? "정차 요청 중" : "정차 요청", "safe-stop", "outline", "stop") : ""}</div>`;
  if (journeyPhase === "ended") document.querySelectorAll('#content button:not([data-action="open-door"]):not([data-action="trunk"]):not([data-action="payment-demo"]):not([data-action="send-receipt"]):not([data-action="pay-replay"]):not([data-action="support"]),#content input,.control-nav button').forEach((el) => el.disabled = true);
  if (doors) document.querySelector('[data-action="open-door"]')?.setAttribute("disabled", "");
  syncDialogBackground();
  restoreFocus(focused);
}
function go(s) {
  if (!screens.some((x) => x[0] === s)) return;
  const home = { verify: "verify", boarding: "start", moving: "driving", waiting: "situation", arrived: "arrival", ended: "arrival" }[journeyPhase];
  if (s === "driving" || s === "start" && journeyPhase !== "boarding" || s === "situation" && journeyPhase !== "waiting" || s === "arrival" && !["arrived", "ended"].includes(journeyPhase)) s = home;
  if (s === "edit" && !canEditTrip()) {
    toast("이번 이동의 목적지는 더 이상 바꿀 수 없어요.");
    s = home;
  }
  if (journeyPhase === "ended") s = "arrival";
  if (journeyPhase === "verify" || s === "verify") s = home;   // 확인 전에는 다른 화면으로 못 가고, 확인한 뒤에는 돌아오지 않는다
  if (current === "edit" && s !== "edit") resetEditMode();
  const changedScreen = current !== s;
  current = s;
  location.hash = s;
  render();
  if (changedScreen && !document.querySelector(".dialog,#agent-status[data-expanded=true] .voice-dialog")) {
    const title = document.querySelector("#content h1,#content h2") || content;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
}
function toast(t) {
  const el = document.querySelector("#toast");
  el.textContent = plain(t);
  el.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.remove("show"), TOAST_MS);
}
function closeDialog() {
  if (!document.querySelector(".dialog")) return;
  document.querySelector("#modal").innerHTML = "";
  syncDialogBackground();
  const previous = modalReturnFocus;
  modalReturnFocus = null;
  restoreFocus(previous);
}
function dialog(title, text, confirm, action) {
  beginDialog();
  document.querySelector("#modal").innerHTML = `<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">${title}</h2><p>${plain(text)}</p><div class="dialog-actions">${button("취소", "close-modal", "outline")}${button(confirm, action, "primary")}</div></section></div>`;
  syncDialogBackground();
  document.querySelector(".dialog button").focus();
}

// 결제창: 영수증(구간·요금 내역) + 결제 수단 카드 + 합계·승인 정보. paymentState(pending → processing → paid)에 따라 다시 그린다.
// 요금 내역은 데모 규칙으로 나눈다: 기본요금 3,800원 + 시간 요금 300원 + 경유 2,000원(있을 때) + 나머지는 거리 요금
function fareLines(t) {
  const base = 3800, time = 300, stop = t.stopover ? 2000 : 0, dist = Math.max(0, t.fare - base - time - stop);
  return [["기본요금", "", base], ["거리 요금", `${t.distance}km`, dist], ["시간 요금", "저속 구간 2분", time], ...(stop ? [["경유 요금", t.stopover, stop]] : []), ...(halted ? [["긴급 정차", `${JOURNEY.stopMinutes}분 · 요금에 넣지 않아요.`, 0]] : [])];
}
// v119: 결제 내용 마크업 — 도착 화면 왼쪽 무대에 바로 놓이고(inline), 다른 곳에서는 대화상자로 연다
function paymentMarkup(inline) {
  const st = paymentState, total = trip.fare, approvedAt = arrivalTime() + ":41";
  if (inline) return paymentCard(st, total);
  const head = st === "paid" ? "결제가 완료됐어요." : st === "processing" ? "결제하고 있어요." : "이용 요금을 결제할게요.";
  const lines = fareLines(trip).map(([name, sub, v]) => `<div class="pay-line"><dt>${name}${sub ? `<span>${escapeHTML(sub)}</span>` : ""}</dt><dd>${money(v)}원</dd></div>`).join("");
  const status = st === "paid" ? `<span class="pay-status paid">${icon("check")}승인 완료</span>` : st === "processing" ? `<span class="pay-status processing"><i></i>카드사 승인 중</span>` : `<span class="pay-status pending">결제 대기</span>`;
  const actions = st === "paid"
    ? `${button("영수증 받기", "send-receipt", "outline")}${inline ? "" : button("확인", "close-modal", "primary")}`
    : st === "processing"
      ? `<button class="btn primary pay-busy" disabled><svg class="payment-spinner" viewBox="0 0 48 48" aria-hidden="true"><circle class="ring-track" cx="24" cy="24" r="19"/><circle class="ring-progress" cx="24" cy="24" r="19"/></svg>승인을 기다리고 있어요</button>`
      : `${button("결제하기", "pay-now", "primary")}`;
  return `<section class="${inline ? "payment-inline card" : "dialog"} payment-sheet" data-state="${st}" ${inline ? 'aria-label="이용 요금"' : 'role="dialog" aria-modal="true" aria-labelledby="dialog-title"'}>` +
    `<header class="pay-head"><div><span class="pay-kicker">SERO 이용 요금</span><h2 ${inline ? "" : 'id="dialog-title"'}>${head}</h2></div>${inline ? "" : `<button class="pay-close" data-action="close-modal" aria-label="닫기">${icon("close")}</button>`}</header>` +
    `<div class="pay-body"><section class="pay-receipt" aria-label="요금 내역">` +
    // LAB: 이동 구간은 주행 화면의 진행 막대와 같은 모양 — 끝까지 찬 막대 + 아래 출발·도착 (시각은 굵게)
    `<div class="pay-trip drive-progress" style="--p:1" aria-label="${JOURNEY.depart} ${escapeHTML(tripOrigin.name)} 출발, ${arrivalTime()} ${escapeHTML(trip.name)} 도착"><div class="dp-track"><i></i><b></b></div>` +
    `<div class="dp-labels"><span><b class="number">${JOURNEY.depart}</b> ${escapeHTML(tripOrigin.name)}</span><span>${escapeHTML(trip.name)} <b class="number">${arrivalTime()}</b></span></div></div>` +
    // v231: 거리·소요 시간·차량 칸은 뺐다 — 손님이 요금을 확인할 때 보는 건 출발·도착과 요금 줄이다
    `<dl class="pay-lines">${lines}<div class="pay-line sum"><dt>합계</dt><dd>${money(total)}원</dd></div></dl>` +
    (st === "paid" ? `<dl class="pay-approval"><div><dt>승인 번호</dt><dd>30418827</dd></div><div><dt>승인 시각</dt><dd>2026.10.20 ${approvedAt}</dd></div><div><dt>카드</dt><dd>개인 카드 · 4821</dd></div></dl>` : `<p class="pay-note">요금은 도착 시점에 확정돼요. 긴급 정차로 멈춘 시간은 요금에 넣지 않아요.</p>`) +
    `</section><section class="pay-side" aria-label="결제 수단과 합계">` +
    // 결제 수단: 실제 카드처럼 보이는 미리보기(가상의 카드 — 실제 브랜드 표시 없음)
    `<div class="pay-card" aria-label="등록 카드 끝자리 4821"><span class="pay-card-chip" aria-hidden="true"></span><span class="pay-card-wave" aria-hidden="true"></span><span class="pay-card-no">•••• •••• •••• 4821</span><span class="pay-card-foot"><b>개인 카드</b><span>KIM MINJI</span></span></div>` +
    `<div class="pay-method"><span>등록 카드 · 결제하지 않고 내리면 자동 결제</span></div>` +
    // LAB: 결제 중·결제 후에는 결제 방식 자리에 단계 — 카드 확인 → 카드사 승인 → 영수증 발송이 차례로 체크된다 (Aceternity Multi Step Loader 방식)
    (st === "pending" ? `<dl class="pay-info"><div><dt>결제 방식</dt><dd>일시불</dd></div><div><dt>영수증</dt><dd>${st === "paid" ? "이메일로 보냈어요." : "이메일 발송"}</dd></div></dl>` : `<ol class="pay-steps" data-state="${st}">` + [["card", "카드 확인"], ["shield", "카드사 승인"], ["check", "영수증 이메일 발송"]].map(([ic, t], i) => `<li style="--i:${i}"><span class="ps-dot">${icon("check")}</span>${t}</li>`).join("") + `</ol>`) +
    `<div class="pay-total"><span class="pay-total-label">결제 금액</span><span class="number">${money(total)}<small>원</small></span>${status}</div>` +
    `<div class="pay-progress" aria-hidden="true"><i></i></div>` +
    `<div class="dialog-actions pay-actions">${actions}</div>` +
    (st === "paid" && !inline ? `<button class="pay-replay" data-action="pay-replay">결제 전 상태로 다시 보기</button>` : st === "pending" && !inline ? `<button class="pay-replay" data-action="close-modal">나중에 결제하기</button>` : "") +
    `</section></div></section>`;
}
// v305: 도착 화면 가운데 결제 카드 — 금액 · 카드 · 지금 할 일 하나. 결제 중에는 단계가 차례로 체크되고, 끝나면 '결제 완료' 한 줄만 남는다
function paymentCard(st, total) {
  const steps = `<ol class="pay-steps" data-state="${st}">` + ["카드 확인", "카드사 승인", "영수증 발송"].map((t, i) => `<li style="--i:${i}"><span class="ps-dot">${icon("check")}</span>${t}</li>`).join("") + `</ol>`;
  return `<section class="fin-pay" data-state="${st}" aria-label="이용 요금"><div class="fin-amount"><span>${st === "paid" ? "개인 카드 4821" : "이용 요금<small>개인 카드 4821</small>"}</span><b class="number">${money(total)}<small>원</small></b></div>` +
    (st === "paid" ? "" : st === "processing" ? steps : button("결제하기", "pay-now", "primary")) + `</section>`;
}
function paymentSheet() {
  // 도착 화면은 결제 내용이 무대에 이미 있다 — render()가 그린 것으로 충분하고 대화상자를 띄우지 않는다
  if (current === "arrival" && document.querySelector(".payment-inline, .fin-pay, .fin-rc") && !document.querySelector("#modal .payment-sheet")) return;
  const opening = !document.querySelector("#modal .payment-sheet");
  if (opening) beginDialog();
  const st = paymentState;
  document.querySelector("#modal").innerHTML = `<div class="overlay">${paymentMarkup(false)}</div>`;
  syncDialogBackground();
  if (opening || st !== "processing") document.querySelector(st === "pending" ? '.payment-sheet [data-action="pay-now"]' : st === "paid" ? '.payment-sheet .pay-actions [data-action="close-modal"]' : ".payment-sheet .pay-close")?.focus();
}

/* ── 08. SETTINGS STORAGE ─────────────────────────────────────── */
function saveSettings() {
  try {
    localStorage.setItem("sero-saved-settings", JSON.stringify(savedSettings));
    return true;
  } catch {
    return false;
  }
}

/* ── 09. MUSIC ────────────────────────────────────────────────── */
function pauseMusic() {
  musicSession++;
  clearInterval(musicTimer);
  musicTimer = null;
  music = false;
}
// v372: 소리 없이 진행 막대만 움직인다. 곡이 끝나면 차트 다음 곡으로. 화면 전체를 다시 그리지 않고 진행 표시만 고친다
function playMusic() {
  pauseMusic();
  music = true;
  musicSelected = true;
  musicTimer = setInterval(() => {
    musicPos += 1;
    if (musicPos >= musicNow().sec) { stepMusic(1); render(); return; }
    paintMusicProgress();
  }, 1000);
}
function stepMusic(dir) {
  const i = musicChoices.indexOf(musicNow());
  musicTrack = musicChoices[(i + dir + musicChoices.length) % musicChoices.length].id;
  musicPos = 0;
  musicSelected = true;
}
function paintMusicProgress() {
  const t = musicNow();
  document.querySelectorAll("[data-music-progress]").forEach((el) => el.style.setProperty("--p", (musicPos / t.sec).toFixed(4)));
  document.querySelectorAll("[data-music-pos]").forEach((el) => { el.textContent = musicTime(musicPos); });
}
// v372: 곡 고르기 = Apple Music 인기곡 Top 100 목록(순위·표지·곡·가수). 지금 곡으로 스크롤해 둔다
function musicDialog() {
  beginDialog();
  const cur = musicSelected ? musicTrack : "";
  document.querySelector("#modal").innerHTML = `<div class="overlay"><section class="dialog music-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="music-dialog-head"><h2 id="dialog-title">Apple Music 인기곡 Top 100</h2><span>한국 ${MUSIC_CHART_DATE} 차트</span></div>` +
    `<ol class="music-list">${musicChoices.map((t) => `<li><button class="music-row" data-action="choose-music" data-track="${t.id}" aria-pressed="${cur === t.id}"><span class="music-rank">${t.rank}</span>${musicCover(t)}<span class="music-row-copy"><b>${escapeHTML(t.name)}</b><small>${escapeHTML(t.artist)}</small></span><span class="music-row-state">${cur === t.id ? (music ? icon("pause") : icon("play")) : ""}</span></button></li>`).join("")}</ol>` +
    `<div class="dialog-actions">${button("닫기", "close-modal", "outline")}</div></section></div>`;
  syncDialogBackground();
  const on = document.querySelector('.music-row[aria-pressed="true"]') || document.querySelector(".music-row");
  scrollWithin(on, true);
  on.focus({ preventScroll: true });
}
window.addEventListener("pagehide", pauseMusic);

/* ── 10. PRESETS ──────────────────────────────────────────────── */
function useSettings(p, kind = "builtin") {
  if (p.music) playMusic();
  else pauseMusic();
  temp = p.temp;
  seatValue = p.seat;
  lightValue = p.light;
  shade = p.shade;
  music = p.music;
  preset = p.name;
  presetKind = kind;
  render();
  scrollWithin(document.querySelector(".presets .selected"));
  // v117: 적용 알림은 SERO AI 메시지가 맡는다 (토스트와 같은 말을 두 번 하지 않게)
}
function presetNameError(message) {
  const field = document.querySelector("#preset-name"), error = document.querySelector("#preset-error");
  field.setAttribute("aria-invalid", "true");
  error.textContent = plain(message);
  error.hidden = false;
  field.focus();
}
function savePresetDialog() {
  beginDialog();
  const full = savedSettings.length >= SAVED_SETTINGS_MAX, selected = presetKind === "custom" ? preset : "";
  const field = full ? `<select id="preset-name" class="preset-name-input" aria-describedby="preset-error"><option value="">덮어쓸 설정을 선택해 주세요</option>${savedSettings.map((p) => `<option value="${escapeHTML(p.name)}" ${selected === p.name ? "selected" : ""}>${escapeHTML(p.name)}</option>`).join("")}</select>` : `<input id="preset-name" class="preset-name-input" aria-describedby="preset-error" maxlength="${SETTING_NAME_MAX}" value="${escapeHTML(selected || "내 설정 " + (savedSettings.length + 1))}" placeholder="퇴근길">`;
  document.querySelector("#modal").innerHTML = `<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">${full ? "어떤 설정에 저장할까요?" : "이 설정을 저장할까요?"}</h2><p>온도 ${temp}°${GAP}좌석 ${seatValue}°${GAP}조명 ${lightValue}%${full ? "<br>내 설정은 3개까지 저장할 수 있어요.<br>선택한 설정을 지금 설정으로 덮어써요." : ""}</p><label class="preset-name-label" for="preset-name">${full ? "덮어쓸 설정" : "설정 이름"}</label>${field}<p id="preset-error" class="preset-error" role="alert" hidden></p><div class="dialog-actions">${button("취소", "close-modal", "outline")}${button(full ? "덮어쓰기" : "저장하기", "confirm-save-preset", "primary")}</div></section></div>`;
  syncDialogBackground();
  document.querySelector("#preset-name").focus();
}

/* ── 11. UI EVENT LISTENERS ───────────────────────────────────── */
document.addEventListener("click", (e) => {
  const b = e.target.closest('button, [role="button"][data-action]');   // v372: 날씨 카드(누르면 예시 날씨가 바뀜)
  if (!b) return;
  if (b.disabled) return;
  if (document.querySelector(".dialog") && !b.closest(".dialog")) return;
  if (b.dataset.scenario) {
    selectScenario(b.dataset.scenario);
    return;
  }
  if (b.dataset.screen) {
    go(b.dataset.screen);
    return;
  }
  if (b.dataset.place) {
    selectEditPlace(b.dataset.place);
    destinationQuery = "";
    render();
    return;
  }
  if (b.dataset.destination) {
    selectEditPlace(b.dataset.destination);
    // v124: 검색어는 그대로 둔다 — 연관 장소 목록이 남아 다른 곳으로 바로 바꿔 고를 수 있게
    render();
    scrollWithin(document.querySelector("#destination-results .selected"));
    return;
  }
  if (b.dataset.savedSetting !== void 0) {
    useSettings(savedSettings[+b.dataset.savedSetting], "custom");
    return;
  }
  if (b.dataset.preset) {
    const name = b.dataset.preset;
    useSettings({ name, temp: name === "휴식" ? 23 : 22, seat: name === "휴식" ? 22 : 8, light: name === "휴식" ? 20 : name === "집중" ? 80 : 50, shade: name === "휴식", music: false });
    return;
  }
  const a = b.dataset.action;
  if (a === "payment-demo") {
    paymentSheet();
    return;
  }
  if (a === "pay-now") {
    paymentState = "processing";
    render();
    paymentSheet();
    clearTimeout(paymentTimer);
    paymentTimer = setTimeout(() => {
      paymentState = "paid";
      render();
      if (document.querySelector(".payment-sheet")) paymentSheet();
    }, PAYMENT_DEMO_MS);
    return;
  }
  if (a === "pay-replay") {
    paymentState = "pending";
    render();
    paymentSheet();
    return;
  }
  if (a === "send-receipt") {
    toast("영수증을 등록한 이메일로 보냈어요.");
    return;
  }
  if (a === "pay-change") {
    toast("데모에서는 등록한 카드 하나만 쓸 수 있어요.");
    return;
  }
  if (a === "close-modal") {
    closeDialog();
    return;
  }
  if (a === "resume-ride") {   // LAB: 긴급 정차가 풀리면 다시 출발 — 주행 장면은 옆 차로로 돌아 사고 차량을 지나간다(drive-2d resumeAt)
    setJourneyPhase("moving");
    go("driving");
    return;
  }
  if (a === "start-ride") {
    setJourneyPhase("moving");
    go("driving");
  }
  if (a === "add-place") addPlaceDialog();
  if (a === "save-place") {
    savedPlaces = [...savedPlaces, b.dataset.id];
    closeDialog();
    render();
  }
  if (a === "go-edit") go("edit");
  if (a === "apply-trip") {
    if (editMode !== "destination" || !canEditTrip() || !selectionConfirmed || selectedDestination === trip.id) return;
    trip = candidateTrip();
    changed = selectedDestination !== "coex";
    go("driving");
    toast(`${toward(trip.name)} 변경했어요.`);
  }
  if (a === "add-stop") {
    if (!canEditTrip()) return;
    if (trip.stopover) {
      dialog("경유지를 뺄까요?", `${trip.stopover}에 들르지 않고 ${toward(trip.name)} 바로 이동해요. ${trip.minutes - buildTrip(trip.id).minutes}분 빨라지고 ${money(trip.fare - buildTrip(trip.id).fare)}원 줄어요.`, "경유지 빼기", "remove-stopover");
    } else {
      destinationQueryBeforeStopover = destinationQuery;
      editMode = "stopover";
      selectedStopover = null;
      stopoverConfirmed = false;
      destinationQuery = "";
      render();
      document.querySelector("#destination-search").focus();
    }
  }
  if (a === "cancel-stopover-mode") {
    resetEditMode();
    render();
    document.querySelector('[data-action="add-stop"]')?.focus();
  }
  // v129: 목적지로 고른 장소를 경유지로 바로 넣는다 (최종 목적지는 그대로)
  if (a === "apply-as-stop") {
    if (!canEditTrip() || trip.stopover || !selectedDestination || selectedDestination === trip.id) return;
    editMode = "stopover"; selectedStopover = selectedDestination; stopoverConfirmed = true;
  }
  if (a === "apply-stopover" || a === "confirm-stopover" || a === "apply-as-stop") {
    if (editMode !== "stopover" || !canEditTrip() || trip.stopover || !stopoverConfirmed || !selectedStopover || selectedStopover === trip.id) return;
    trip = previewTrip();
    const stop = trip.stopover;
    closeDialog();
    go("driving");
    toast(`${stop}에 들른 뒤 ${toward(trip.name)} 이동해요.`);
  }
  if (a === "remove-stopover") {
    if (!canEditTrip() || !trip.stopover) return;
    trip = buildTrip(trip.id);
    closeDialog();
    render();
    toast("경유지를 뺐어요. 최종 목적지는 그대로예요.");
  }
  if (a === "temp-up" || a === "temp-down") {
    temp = Math.min(TEMP_RANGE[1], Math.max(TEMP_RANGE[0], temp + (a === "temp-up" ? 1 : -1)));
    preset = "직접 설정";
    presetKind = "manual";
    render();
  }
  // v296: 차량 환경 조절판(차량식 미니멀) — 좌석은 2°, 조명은 10%씩 위아래 화살표로
  if (["seat-up", "seat-down", "light-up", "light-down"].includes(a)) {
    const up = a.endsWith("-up");
    if (a.startsWith("seat")) seatValue = Math.min(SEAT_RANGE[1], Math.max(SEAT_RANGE[0], seatValue + (up ? 2 : -2)));
    else lightValue = Math.min(100, Math.max(0, lightValue + (up ? 10 : -10)));
    preset = "직접 설정";
    presetKind = "manual";
    render();
  }
  if (a === "shade") {
    shade = !shade;
    preset = "직접 설정";
    presetKind = "manual";
    render();
  }
  if (a === "music") {
    if (music) pauseMusic();
    else playMusic();
    render();   // v117: 음악은 프리셋(온도·조명)에 들지 않으므로 프리셋을 '직접 설정'으로 바꾸지 않는다
  }
  if (a === "weather-toggle") { weatherKind = weatherKind === "rain" ? "cloud" : "rain"; render(); }
  if (a === "music-choose") musicDialog();
  if (a === "choose-music") {
    if (b.dataset.track !== musicTrack) musicPos = 0;
    musicTrack = b.dataset.track;
    closeDialog();
    playMusic();
    render();
  }
  if (a === "music-next" || a === "music-prev") {   // v372: 이전 곡·다음 곡 — 차트 순서대로
    stepMusic(a === "music-next" ? 1 : -1);
    if (music) playMusic();
    render();
  }
  if (a === "save-preset") savePresetDialog();
  if (a === "confirm-save-preset") {
    const name = document.querySelector("#preset-name").value.trim();
    if (!name) {
      presetNameError(savedSettings.length >= SAVED_SETTINGS_MAX ? "덮어쓸 설정을 선택해 주세요." : "설정 이름을 입력해 주세요.");
      return;
    }
    const item = { name, temp, seat: seatValue, light: lightValue, shade, music };
    const i = savedSettings.findIndex((p) => p.name === name);
    if (i < 0 && savedSettings.length >= SAVED_SETTINGS_MAX) {
      presetNameError("저장한 설정을 선택해 덮어써 주세요.");
      return;
    }
    if (i < 0) savedSettings.push(item);
    else savedSettings[i] = item;
    const stored = saveSettings();
    preset = name;
    presetKind = "custom";
    closeDialog();
    render();
    toast(stored ? `“${name}” 설정을 저장했어요.` : "이 화면에서는 사용할 수 있지만, 설정을 기기에 저장하지 못했어요.");
  }
  if (a === "support") {
    if (supportRequested) dialog("연결 요청을 취소할까요?", "상담원에게 연결을 요청했어요. 연결되기 전에 취소할 수 있어요.", "요청 취소", "cancel-support");
    else dialog("상담원에게 연결할까요?", "현재 위치와 차량 상태를 함께 전달해요.", "연결하기", "connect-support");
  }
  if (a === "connect-support") {
    supportRequested = true;
    closeDialog();
    render();
    toast("상담원 연결을 요청했어요.");
  }
  if (a === "cancel-support") {
    supportRequested = false;
    closeDialog();
    render();
    toast("연결 요청을 취소했어요.");
  }
  if (a === "safe-stop") {
    if (!canRequestStop()) return;
    if (stopRequested) dialog("정차 요청을 취소할까요?", "차량은 정차할 수 있는 곳을 찾고 있어요. 취소하면 원래 목적지로 이동해요.", "요청 취소", "cancel-stop");
    else dialog("안전한 곳에 세울까요?", "주변에서 정차할 수 있는 곳을 찾아 이동해요. 바로 멈추지는 않아요.", "정차 요청", "confirm-stop");
  }
  if (a === "confirm-stop") {
    if (!canRequestStop()) return;
    stopRequested = true;
    closeDialog();
    render();
    toast("정차할 수 있는 곳을 찾고 있어요.");
  }
  if (a === "cancel-stop") {
    stopRequested = false;
    closeDialog();
    render();
    toast("정차 요청을 취소했어요.");
  }
  if (a === "trunk") {
    if (!canOpenExit()) return;
    trunk = !trunk;
    render();   // v117: 토스트 없음 — 스위치·상태 바·차량 그림이 이미 보여준다
  }
  if (a === "open-door") {
    if (!canOpenExit() || doors) return;
    // v231: 누르면 버튼이 먼저 '여는 중'으로 바뀌고(문이 실제로 열리는 시간), 잠시 뒤 문 열린 그림·상태로 넘어간다
    const btn = e.target.closest("[data-action=open-door]");
    if (btn?.classList.contains("is-busy")) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.capture === "true";
    if (btn && !reduce) {
      btn.classList.add("is-busy");
      btn.setAttribute("aria-busy", "true");
      btn.innerHTML = `<span class="door-spin" aria-hidden="true"></span>문을 열고 있어요`;
    }
    setTimeout(() => { doors = true; render(); }, reduce ? 0 : 700);   // v117: 알림 토스트 없음 — 상태 바·SERO AI·차량 그림이 이미 알려준다
  }
  if (a === "end-ride" || a === "confirm-end") {   // v305: 확인 창 없이 바로 이용 종료 화면으로
    if (!canOpenExit()) return;
    if (trunk) {
      toast("짐을 챙긴 뒤 트렁크를 닫아주세요.");
      closeDialog();
      return;
    }
    // v288: 결제하지 않고 이용을 마치면 등록 카드로 자동 결제 — 승인 전에는 '결제 완료'를 보여 주지 않는다(휴대폰도 같은 paymentState를 따른다)
    const autoPay = paymentState !== "paid";
    if (autoPay) {
      paymentState = "processing";
      clearTimeout(paymentTimer);
      paymentTimer = setTimeout(() => { paymentState = "paid"; render(); }, PAYMENT_DEMO_MS);
    }
    setJourneyPhase("ended");
    closeDialog();
    go("arrival");
    if (autoPay) toast(`등록한 카드로 ${money(trip.fare)}원을 결제하고 있어요.`);
  }
});
document.addEventListener("change", (e) => { if (e.target.dataset.range === "temp") render(); });
document.addEventListener("input", (e) => {
  if (e.target.id === "preset-name") {
    e.target.removeAttribute("aria-invalid");
    document.querySelector("#preset-error").hidden = true;
  }
  if (e.target.dataset.range === "temp") {
    temp = +e.target.value;
    preset = "직접 설정";
    presetKind = "manual";
    document.querySelector("#temp-value").innerHTML = temp + "<small>°C</small>";
    e.target.setAttribute("aria-valuetext", temp + "도");
    document.querySelector(".cabin-fx")?.style.setProperty("--cool", (1 - (temp - TEMP_RANGE[0]) / (TEMP_RANGE[1] - TEMP_RANGE[0])).toFixed(3));
    updateManualSetting();
  }
  if (e.target.dataset.range === "light") {
    lightValue = +e.target.value;
    preset = "직접 설정";
    presetKind = "manual";
    document.querySelector("#light-value").innerHTML = e.target.value + "<small>%</small>";
    updateManualSetting();
  }
  if (e.target.dataset.range === "seat") {
    seatValue = +e.target.value;
    preset = "직접 설정";
    presetKind = "manual";
    document.querySelector("#seat-value").innerHTML = seatValue + "<small>°</small>";
    const seatDiagram = document.querySelector("#seat-diagram-value"); // 스테이지 좌석 표시가 있을 때만 갱신
    if (seatDiagram) seatDiagram.textContent = seatValue + "°";
    const label = document.querySelector(".seat text:last-of-type");
    if (label) label.textContent = seatValue + "° 기울기";
    updateManualSetting();
  }
  if (e.target.id === "destination-search") {
    destinationQuery = e.target.value;
    if (editMode === "stopover") stopoverConfirmed = false;
    else selectionConfirmed = false;
    document.querySelector("#destination-results").innerHTML = destinationResults();
    requestAnimationFrame(() => document.querySelector("#destination-results")?.dispatchEvent(new Event("scroll")));   // 아래 흐림을 새 목록 길이에 맞춘다
    document.querySelector(".selection-details").hidden = true;
    document.querySelector(".edit-panel .btn.primary").disabled = true;
    if (!document.querySelector(".destination-prompt")) document.querySelector(".edit-panel").insertAdjacentHTML("afterbegin", editPrompt());
    document.querySelectorAll(".saved-places button").forEach((button2) => {
      button2.classList.remove("active");
      button2.setAttribute("aria-pressed", "false");
    });
    if (typeof renderVoiceLauncher === "function") renderVoiceLauncher();
  }
});
function updateManualSetting() {
  const appliedName = document.querySelector(".space-state b"); // 적용 중인 설정 표시가 있을 때만 갱신
  if (appliedName) appliedName.textContent = "직접 설정";
  document.querySelectorAll(".presets button").forEach((b) => {
    b.classList.remove("selected");
    b.setAttribute("aria-pressed", "false");
  });
  document.querySelectorAll(".saved-settings button").forEach((b) => {
    b.classList.remove("active");
    b.setAttribute("aria-pressed", "false");
  });
}
document.addEventListener("keydown", (e) => {
  const modal = document.querySelector(".dialog");
  if (modal) {
    if (e.key === "Enter" && e.target.matches?.("input#preset-name")) {
      e.preventDefault();
      modal.querySelector('[data-action="confirm-save-preset"]')?.click();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      closeDialog();
      return;
    }
    if (e.key === "Tab") {
      const items = [...modal.querySelectorAll("button,input,select,textarea,[tabindex]")].filter((el) => !el.disabled && el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (!modal.contains(document.activeElement)) {
        e.preventDefault();
        first?.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
    return;
  }
  if (e.target.matches?.("input,select,textarea")) return;
  if (current === "verify") {   // 숫자 키는 번호 입력
    if (/^\d$/.test(e.key)) pressPin(e.key);
    else if (e.key === "Backspace") pressPin("back");
    return;
  }
  if (e.key >= "1" && e.key <= "6") selectScenario(screens[+e.key][0]);
});
document.querySelector("#grid-toggle").onclick = () => {
  const on = document.querySelector("#grid").classList.toggle("show");
  document.querySelector("#grid-toggle").textContent = on ? "그리드 숨기기" : "그리드 보기";
};

/* ── 11b. PASSENGER CHECK ─────────────────────────────────────── */
// 번호판을 누를 때마다 다시 그리지 않고 그 자리만 바꾼다. 여섯 자리가 차면 바로 확인한다
function paintPin() {
  const box = document.querySelector("#content .pin-entry");
  if (!box) return;
  box.dataset.state = pinState;
  box.querySelectorAll(".pin-slots i").forEach((el, i) => {
    el.textContent = pinEntry[i] || "";
    el.className = pinEntry[i] ? "on" : i === pinEntry.length ? "now" : "";
  });
  box.querySelector(".pin-note").textContent = screenViews._pinNote();
}
function pressPin(k) {
  if (current !== "verify" || pinState === "ok") return;
  if (pinState === "wrong") { pinState = ""; pinEntry = ""; }
  pinEntry = k === "back" ? pinEntry.slice(0, -1) : (pinEntry + k).slice(0, 6);
  if (pinEntry.length === 6) {
    // 휴대폰 없이 차 화면만 열었을 때는 어떤 번호든 받는다(데모)
    pinState = pinEntry === pin || !window.seroLinked?.() ? "ok" : "wrong";
    if (pinState === "ok") setTimeout(() => { if (journeyPhase === "verify" && pinState === "ok") selectScenario("start"); }, 1100);
  }
  paintPin();
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-pin]"); if (b) pressPin(b.dataset.pin); });

/* ── 12. LAYOUT ───────────────────────────────────────────────── */
// 1920×1200 기기 화면을 창 크기에 맞게 축소한다 (리뷰 바 82px + 여백). ?capture는 1:1
function resize() {
  let s = Math.min((innerWidth - 32) / 1920, (innerHeight - 130) / 1200);
  // v131: ?embed = 다른 페이지(쇼잉 목업)에 1920×1200 그대로 끼워 넣는 모드. 캡처처럼 1:1·리뷰 바 없음, 모션은 그대로
  const oneToOne = ["capture", "embed"].some((k) => new URLSearchParams(location.search).has(k));
  if (oneToOne) s = 1;
  const v = document.querySelector("#viewport");
  v.style.width = 1920 * s + "px";
  v.style.height = 1200 * s + "px";
  document.querySelector("#device").style.transform = `scale(${s})`;
  document.documentElement.style.setProperty("--device-scale", s);   // LAB: 화면 픽셀로 재는 효과(liquid-gooey)를 기기 좌표로 되돌릴 때
  if (oneToOne) {
    document.querySelector(".review").style.display = "none";
    v.style.margin = "0";
  }
}
window.addEventListener("resize", resize);
window.addEventListener("hashchange", () => {
  const s = location.hash.slice(1);
  if (s !== current && screens.some((x) => x[0] === s)) go(s, { fromHash: true });
});

/* ── 13. ENTRY POINT ──────────────────────────────────────────── */
current = screens.some((x) => x[0] === location.hash.slice(1)) ? location.hash.slice(1) : "start";
setJourneyPhase({ verify: "verify", start: "boarding", situation: "waiting", arrival: "arrived" }[current] || "moving");
// v416: 휴대폰은 첫 그리기를 휴대폰 화면(mobile.js)이 한다 — 여기서 차 화면을 먼저 그리면 휴대폰에 안 쓰는 차 그림(햇빛 가리개·긴급 장면 등)을 받아 메모리만 썼다
if (window.SERO_DEVICE !== "phone") render();
resize();
