/* ================================================================
   SERO AI 대화 — 요약 카드, 대화 화면, 요청 해석과 실행
   ----------------------------------------------------------------
   #agent-status(우측 상단 고정 카드)를 만들고 펼침/접힘, 음성 인식, 텍스트 요청을 처리한다.
   요청은 resolveVoice()가 의도(목적지·온도·프리셋·문·트렁크·정차·상담·상태)로 해석하고,
   실행 전 확인이 필요한 경우 voiceAction에 담아 확인 버튼으로 실행한다.

   CODE INDEX
   01. STATE / HOST           (대화 상태, 대화 화면을 담는 #voice-layer)
   02. AGENT SUMMARY          (기본 메시지, 요약 카드 렌더)
   03. CONVERSATION VIEW      (화면별 안내·예시, 대화 화면 렌더)
   04. SESSION CONTROL        (열기·닫기, 음성 인식 시작·중지)
   05. REQUEST RESOLUTION     (요청 해석과 실행)
   06. ORB LINK               (리퀴드 글래스 Orb 연결)
   07. UI EVENT LISTENERS     (클릭, 제출, 키보드, 페이지 종료)
   08. ENTRY POINT            (최초 요약 카드)
   ================================================================ */
/* ── 01. STATE / HOST ─────────────────────────────────────────── */
// (마이크·셰브론·키보드 아이콘은 app.js의 정제 경로를 그대로 쓴다)
let voiceOpen = false, voiceState = "idle", voiceReply = "", voiceTranscript = "", voiceAction = null, recognition = null, voiceTimer = null, orbFrame = null, voiceSession = 0, replyAudio = false, voiceErrorTitle = "마이크를 사용할 수 없어요.";
const voiceHost = document.createElement("div");
voiceHost.id = "voice-layer";
document.querySelector("#device").appendChild(voiceHost);
const originalRender = render;
render = function() {
  originalRender();
  renderVoiceLauncher();
};

/* ── 02. AGENT SUMMARY ────────────────────────────────────────── */
function agentMessage() {
  const phase = voicePhase();
  if (supportRequested) return "상담원 연결을 요청했어요. 기다리는 동안에도 도움을 요청할 수 있어요.";
  if (stopRequested) return "안전하게 세울 곳을 찾고 있어요. 정차하면 알려드릴게요.";
  if (phase === "waiting") return "전방 사고 차량 때문에 급제동했어요. 안전벨트를 맨 채 기다려 주세요.";
  if (phase === "arrived" || phase === "ended") return doors ? "오른쪽 문이 열렸어요. 주변을 확인하고 내려주세요." : "차량이 멈췄어요. 오른쪽 문으로 내릴 수 있어요.";
  if (phase === "boarding") return "목적지와 안전벨트를 확인한 뒤 출발해 주세요.";
  return `${trip.eta} 도착 예정이에요.${trip.stopover ? " " + trip.stopover + "에 먼저 들러요." : " " + trip.route.nextDistance + "m 앞에서 " + (trip.route.nextTurn === "직진" ? "계속 직진해요." : trip.route.nextTurn + "해요.")}`;
}
function renderVoiceLauncher() {
  document.querySelector("#controls .voice-launcher")?.remove();
  let agent = document.querySelector("#agent-status");
  if (!agent) {
    agent = document.createElement("aside");
    agent.id = "agent-status";
    agent.setAttribute("aria-label", "SERO AI Agent");
    agent.innerHTML = '<button type="button" class="agent-summary voice-launcher" data-voice="toggle"></button><div class="agent-trip"></div>';
    document.querySelector("#device").appendChild(agent);
  }
  agent.dataset.expanded = String(voiceOpen);
  agent.querySelector(".agent-summary").innerHTML = `<span class="agent-orb-button"><canvas id="agent-orb" class="agent-orb-canvas" width="600" height="600" aria-hidden="true"></canvas></span><span class="agent-copy"><span class="agent-name">SERO AI <span>${voiceOpen ? "요청하고 있어요" : "눌러서 말하기"}</span></span><span class="agent-message">${escapeHTML(agentMessage())}</span></span><span class="agent-accordion" aria-hidden="true">${icon("chevron")}</span>`;
  agent.querySelector(".agent-summary").setAttribute("aria-expanded", String(voiceOpen));
  agent.querySelector(".agent-summary").setAttribute("aria-controls", "voice-layer");
  agent.querySelector(".agent-trip").hidden = true;   // v116: 도착 예정·요금은 여정 카드 한 곳에만 둔다
  agent.querySelector(".agent-trip").innerHTML = `<div><span>도착 예정</span><b>${voicePhase() === "waiting" ? '확인 중<span class="checking-dots" aria-hidden="true"><i></i><i></i><i></i></span>' : ["arrived", "ended"].includes(journeyPhase) ? arrivalTime() : trip.eta}</b></div><div><span>예상 요금</span><b>${money(trip.fare)}<small>원</small></b></div>`;
  agent.dataset.trip = String(!["start", "driving", "situation"].includes(current));
  if (voiceHost.parentElement !== agent) agent.appendChild(voiceHost);
  animateAgentOrb();
  agent.inert = Boolean(document.querySelector(".dialog"));
}

/* ── 03. CONVERSATION VIEW ────────────────────────────────────── */
function voiceJourneyPreview(t) {
  // v118: 바뀐 뒤 값과 증감만 — 상자 없이 수치 두 개 (지금 값은 목적지 변경 화면에서 본다)
  const delta = t.minutes - trip.minutes, fare = t.fare - trip.fare;
  return `<div class="voice-journey-preview" aria-label="목적지 변경 미리보기"><dl class="voice-figures">` +
    `<div><dt>도착 예정</dt><dd>${t.eta}</dd><em>${delta === 0 ? "같음" : (delta > 0 ? "+" : "") + delta + "분"}</em></div>` +
    `<div><dt>예상 요금</dt><dd>${money(t.fare)}<small>원</small></dd><em>${fare === 0 ? "같음" : signedMoney(fare) + "원"}</em></div></dl>` +
    `<button type="button" class="voice-review" data-voice="review">변경 내용 자세히 보기 ${icon("arrow")}</button></div>`;
}
function voiceContext() {
  const phase = voicePhase();
  if (phase === "ended") return { title: "다음 이동에서 만나요.", hint: "도움이 필요하면 상담원에게 요청해 주세요." };
  if (phase === "waiting") return { title: "괜찮으세요?", hint: "안전벨트를 맨 채 기다려 주세요. 현재 상황을 알려드리거나 상담원에게 연결할 수 있어요." };
  if (current === "edit") {
    if (hasEditSelection()) {
      const t = previewTrip();
      return { title: editMode === "stopover" ? "이곳에 들러볼까요?" : toward(t.name.replace(/^계원예술대학교\s*/, "") || t.name) + " 바꿔볼까요?", hint: "", preview: voiceJourneyPreview(t) };
    }
    return { title: "어디로 갈까요?", hint: "목적지를 말씀하면 시간과 요금을 먼저 알려드릴게요." };
  }
  if (current === "environment") return { title: "나에게 맞춰볼까요?", hint: "온도를 낮추거나 휴식 설정으로 바꿔달라고 말씀해 주세요." };
  if (phase === "boarding") return { title: "출발할 준비가 됐어요.", hint: "목적지를 확인해 주세요. 탑승 상태와 실내 온도를 물어봐도 돼요." };
  if (phase === "arrived") return { title: doors ? "주변을 확인하고 내려주세요." : "이제 내릴 수 있어요.", hint: doors ? "트렁크에 짐이 있으면 말씀해 주세요." : "오른쪽 문이나 트렁크를 열어달라고 말씀해 주세요." };
  return { title: "무엇을 도와드릴까요?", hint: "목적지 변경부터 실내 조절까지, 편하게 말씀해 주세요." };
}
function voiceExamples() {
  const phase = voicePhase();
  if (phase === "ended") return ["차량 상태 알려 줘", "상담원 연결해 줘"];
  if (phase === "waiting") return ["왜 멈췄어?", "상담원 연결해 줘"];
  if (current === "environment") return ["조금 시원하게", "휴식 모드로 바꿔 줘"];
  if (current === "edit") return ["백운호수로 가 줘", "계원예술대학교로 가 줘"];
  if (phase === "arrived") return doors ? ["트렁크 열어 줘", "이용 끝내 줘"] : ["오른쪽 문 열어 줘", "트렁크 열어 줘"];
  if (phase === "boarding") return ["차량 상태 알려 줘", "온도 21도로 해 줘"];
  return ["백운호수로 가 줘", "조금 시원하게"];
}
function voicePanel() {
  const context = voiceContext(), labels = { idle: context.title, listening: "듣고 있어요.", thinking: "확인하고 있어요.", speaking: "요청을 확인했어요.", done: "다른 것도 도와드릴까요?", error: voiceErrorTitle };
  return `<section class="voice-dialog" role="region" aria-labelledby="voice-title" data-state="${voiceState}" data-confirm="${Boolean(voiceAction)}" data-preview="${Boolean(voiceState === "idle" && context.preview)}"><div class="voice-intro"><button class="voice-orb-stage" data-voice="open" aria-label="음성으로 요청하기"><span class="orb-aura"></span><canvas id="voice-orb" width="600" height="600" aria-hidden="true"></canvas></button><h2 id="voice-title">${plain(voiceAction ? "요청 내용을 확인해 주세요." : labels[voiceState])}</h2>${voiceState === "idle" && context.preview ? context.preview : ""}<div class="voice-conversation" aria-live="polite">${voiceTranscript ? `<p class="voice-user">${escapeHTML(plain(voiceTranscript))}</p>` : ""}${voiceReply ? `<p class="voice-answer">${escapeHTML(plain(voiceReply))}</p>` : ""}${voiceState === "idle" && context.hint ? '<p class="voice-hint">' + escapeHTML(plain(context.hint)) + "</p>" : ""}</div></div><div class="voice-confirm-slot">${voiceAction ? `<button class="btn voice-confirm" data-voice="confirm">${voiceAction.label}</button>` : ""}</div><div class="voice-bottom"><div class="voice-examples">${voiceExamples().slice(0, 2).map((t) => `<button data-voice-example="${t}">${t}</button>`).join("")}</div><form class="voice-input"><label class="sr-only" for="voice-text">요청 입력</label><input id="voice-text" placeholder="요청을 입력해도 돼요" autocomplete="off" maxlength="160"><button type="submit" aria-label="요청 보내기">${icon("arrow")}</button></form></div></section>`;
}
function voicePhase() {
  return typeof journeyPhase !== "undefined" ? journeyPhase : current === "arrival" ? "arrived" : current === "situation" ? "waiting" : current === "start" ? "boarding" : "moving";
}
function voiceCanExit() {
  return typeof canOpenExit === "function" ? canOpenExit() : voicePhase() === "arrived";
}
function drawVoice() {
  const active = document.activeElement, inside = voiceHost.contains(active), key = inside ? active.id ? "#" + active.id : active.dataset.voice ? 'button[data-voice="' + active.dataset.voice + '"]' : active.tagName === "SUMMARY" ? ".voice-privacy summary" : null : null;
  const field = voiceHost.querySelector("#voice-text"), draft = field?.value || "", selection = active === field ? [field.selectionStart, field.selectionEnd] : null, privacy = false;
  cancelAnimationFrame(orbFrame);
  if (!voiceOpen) {
    voiceHost.inert = true;
    voiceHost.setAttribute("aria-hidden", "true");
    if (typeof syncDialogBackground === "function") syncDialogBackground();
    return;
  }
  voiceHost.inert = false;
  voiceHost.removeAttribute("aria-hidden");
  voiceHost.innerHTML = voicePanel();
  const next = voiceHost.querySelector("#voice-text");
  next.value = draft;
  renderVoiceLauncher();
  if (typeof syncDialogBackground === "function") syncDialogBackground();
  animateOrb();
  if (inside) {
    const target = key && voiceHost.querySelector(key) || voiceHost.querySelector("#voice-text");
    target?.focus({ preventScroll: true });
    if (selection && target === next) next.setSelectionRange(...selection);
  }
}

/* ── 04. SESSION CONTROL ──────────────────────────────────────── */
function openVoice() {
  if (voiceOpen) return;
  voiceOpen = true;
  voiceState = "idle";
  voiceReply = "";
  voiceTranscript = "";
  voiceAction = null;
  drawVoice();
}
function stopRecognition() {
  if (recognition) {
    const old = recognition;
    recognition = null;
    old.onstart = null;
    old.onend = null;
    old.onerror = null;
    old.onresult = null;
    try {
      old.abort();
    } catch {
    }
  }
}
function closeVoice() {
  voiceSession++;
  clearTimeout(voiceTimer);
  stopRecognition();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  voiceOpen = false;
  drawVoice();
  renderVoiceLauncher();
  document.querySelector(".agent-summary")?.focus({ preventScroll: true });
}
function startVoiceListening() {
  if (voiceState === "listening") {
    stopRecognition();
    voiceState = "idle";
    drawVoice();
    return;
  }
  voiceSession++;
  voiceAction = null;
  clearTimeout(voiceTimer);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  voiceTranscript = "";
  voiceReply = "";
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    voiceErrorTitle = "이 브라우저에서는 마이크를 사용할 수 없어요.";
    voiceState = "error";
    voiceReply = "아래에 요청을 입력해 주세요.";
    drawVoice();
    return;
  }
  stopRecognition();
  recognition = new Speech();
  recognition.lang = "ko-KR";
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;
  recognition.onstart = () => {
    if (!voiceOpen) return;
    voiceState = "listening";
    voiceTranscript = "";
    voiceReply = "";
    voiceAction = null;
    drawVoice();
  };
  recognition.onresult = (e) => {
    let text = "";
    for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
    voiceTranscript = text;
    if (e.results[e.results.length - 1].isFinal) {
      stopRecognition();
      handleVoice(text);
    } else {
      const el = voiceHost.querySelector(".voice-conversation");
      if (el) el.innerHTML = `<p class="voice-user">${escapeHTML(plain(text))}</p>`;
    }
  };
  recognition.onerror = (e) => {
    if (!voiceOpen) return;
    stopRecognition();
    voiceState = "error";
    const messages = { "not-allowed": ["마이크 권한을 확인해 주세요.", "마이크 권한을 허용하거나, 아래에 요청을 입력해 주세요."], "service-not-allowed": ["음성 인식을 사용할 수 없어요.", "브라우저 설정을 확인하거나, 아래에 요청을 입력해 주세요."], "audio-capture": ["마이크를 찾지 못했어요.", "마이크 연결을 확인하거나, 아래에 요청을 입력해 주세요."], "no-speech": ["잘 듣지 못했어요.", "Orb를 눌러 다시 말씀하거나, 아래에 요청을 입력해 주세요."], network: ["음성 연결이 끊겼어요.", "Orb를 눌러 다시 요청하거나, 아래에 입력해 주세요."] };
    [voiceErrorTitle, voiceReply] = messages[e.error] || ["음성을 인식하지 못했어요.", "Orb를 눌러 다시 요청하거나, 아래에 입력해 주세요."];
    drawVoice();
  };
  recognition.onend = () => {
    recognition = null;
    if (voiceOpen && voiceState === "listening") {
      voiceState = "idle";
      drawVoice();
    }
  };
  try {
    recognition.start();
  } catch {
    stopRecognition();
    voiceErrorTitle = "음성 인식을 시작하지 못했어요.";
    voiceReply = "Orb를 눌러 다시 요청하거나, 아래에 입력해 주세요.";
    voiceState = "error";
    drawVoice();
  }
}

/* ── 05. REQUEST RESOLUTION ───────────────────────────────────── */
function voiceNumber(q) {
  const words = { "스물여덟": 28, "스물일곱": 27, "스물여섯": 26, "스물다섯": 25, "스물넷": 24, "스물네": 24, "스물셋": 23, "스물세": 23, "스물둘": 22, "스물두": 22, "스물하나": 21, "스물한": 21, "스무": 20, "열아홉": 19, "열여덟": 18, "이십팔": 28, "이십칠": 27, "이십육": 26, "이십오": 25, "이십사": 24, "이십삼": 23, "이십이": 22, "이십일": 21, "이십": 20, "십구": 19, "십팔": 18, "다섯": 5, "넷": 4, "네": 4, "셋": 3, "세": 3, "둘": 2, "두": 2, "하나": 1, "한": 1 };
  const digits = q.match(/(\d+(?:\.\d+)?)\s*(?:도|°)/) || q.match(/(?:온도|에어컨)(\d+(?:\.\d+)?)/);
  if (digits) return Number(digits[1]);
  for (const [word, n] of Object.entries(words)) if (q.includes(word + "도")) return n;
  return null;
}
function voiceSupportResponse() {
  if (supportRequested) return "상담원 연결을 요청한 상태예요. 취소하려면 “연결 요청 취소”라고 말씀해 주세요.";
  voiceAction = { label: "상담원 연결하기", run: () => {
    closeVoice();
    dialog("상담원에게 연결할까요?", "현재 위치와 차량 상태를 함께 전달해요.", "연결하기", "connect-support");
  } };
  return "상담원에게 현재 위치와 차량 상태를 함께 전달할 수 있어요.";
}
function resolveVoice(text) {
  const q = text.replace(/\s+/g, "");
  voiceAction = null;
  const phase = voicePhase();
  if (/온도|에어컨/.test(q) && /문|트렁크|목적지|집으로|회사로|집중모드|휴식모드/.test(q) || /문/.test(q) && /트렁크/.test(q)) return "한 번에 한 가지씩 요청해 주세요. 아직 변경하지 않았어요.";
  if (/지마|지말|마세요|말아|말고|않|안(?:열|닫|바꿔|세워|멈춰|올려|내려|낮춰|높여|해줘|가줘)/.test(q)) return "새 요청을 실행하지 않았어요. 이미 요청한 정차나 상담원 연결은 그대로 유지돼요.";
  if (/취소/.test(q) && /정차|상담|지원|연결/.test(q)) {
    const stopping = /정차/.test(q), pending = stopping ? stopRequested : supportRequested;
    if (!pending) return stopping ? "취소할 정차 요청이 없어요." : "취소할 연결 요청이 없어요.";
    voiceAction = { label: stopping ? "정차 요청 취소하기" : "연결 요청 취소하기", run: () => {
      closeVoice();
      dialog(stopping ? "정차 요청을 취소할까요?" : "연결 요청을 취소할까요?", stopping ? "취소하면 원래 목적지로 이동해요." : "상담원 연결 요청을 취소해요.", "요청 취소", stopping ? "cancel-stop" : "cancel-support");
    } };
    return stopping ? "정차 요청을 취소할 수 있어요. 아래 버튼에서 확인해 주세요." : "상담원 연결 요청을 취소할 수 있어요. 아래 버튼에서 확인해 주세요.";
  }
  if (/지마|지말|마세요|말아|취소/.test(q)) return "새 요청을 실행하지 않았어요. 이미 요청한 정차나 상담원 연결은 그대로 유지돼요.";
  if (phase === "ended" && /차량상태|주행상태/.test(q) && !/내설정|저장한설정|적용|바꿔|변경/.test(q)) return "이용을 마쳤고 차량은 정차 중이에요. 오른쪽 문으로 내릴 수 있어요.";
  if (phase === "ended" && !(/문|트렁크/.test(q) && !/내설정|저장한설정|온도|에어컨|목적지|설정|모드|적용|바꿔|변경/.test(q))) {
    if (/상담|지원/.test(q) && !/내설정|저장한설정|온도|에어컨|문|트렁크|적용|바꿔|변경/.test(q)) return voiceSupportResponse();
    return "이용이 종료됐어요. 도움이 필요하면 상담원에게 요청해 주세요.";
  }
  if (/내설정|저장한설정/.test(q) && /적용|설정|바꿔|해줘/.test(q)) {
    const custom = savedSettings.find((p) => q.includes(p.name.replace(/\s/g, "")));
    if (!custom) return "그 이름의 내 설정을 찾지 못했어요. 차량 환경에서 저장한 이름을 확인해 주세요.";
    useSettings(custom, "custom");
    return `“${custom.name}” 설정을 적용했어요.`;
  }
  if (/온도|에어컨|더워|추워|시원하게|따뜻하게/.test(q)) {
    if ((q.match(/(?:\d+(?:\.\d+)?|스물여덟|스물일곱|스물여섯|스물다섯|스물넷|스물네|스물셋|스물세|스물둘|스물두|스물하나|스물한|스무|열아홉|열여덟|이십팔|이십칠|이십육|이십오|이십사|이십삼|이십이|이십일|이십|십구|십팔|다섯|넷|네|셋|세|둘|두|하나|한)(?:도|°)/g) || []).length > 1) return "설정할 온도를 하나만 말씀해 주세요. 아직 바꾸지 않았어요.";
    if (/몇도|현재온도|지금온도|온도알려|온도확인/.test(q)) return `현재 설정 온도는 ${temp}도예요.`;
    const n = voiceNumber(q), down = /낮춰|낮추|내려|내리|더워|시원하게/.test(q), up = /올려|올리|높여|높이|추워|따뜻하게/.test(q);
    if (down && up) return "온도를 올릴지 낮출지 다시 말씀해 주세요.";
    let target;
    if (up || down) {
      if (n !== null && (n < 1 || n > 10 || !Number.isInteger(n))) return "온도를 몇 도 올리거나 낮출지 다시 말씀해 주세요.";
      target = temp + (down ? -1 : 1) * (n ?? 1);
    } else if (n !== null && /맞춰|맞추|해줘|해주|설정|바꿔|으로|로/.test(q)) target = n;
    else return `현재 ${temp}도예요. “온도 21도로 해 줘” 또는 “온도 1도 낮춰 줘”라고 말씀해 주세요.`;
    if (!Number.isInteger(target) || target < 18 || target > 28) return `온도는 18도부터 28도까지 설정할 수 있어요. 현재 ${temp}도를 유지할게요.`;
    temp = target;
    preset = "직접 설정";
    presetKind = "manual";
    render();
    return `온도를 ${temp}도로 맞췄어요.`;
  }
  if (/문|트렁크/.test(q)) {
    const isTrunk = /트렁크/.test(q), open = /열어|열기|열어줘|열어주|열어줄/.test(q), close = /닫아|닫기|닫아줘|닫아주|닫아줄/.test(q);
    if (!open && !close) return isTrunk ? `트렁크는 ${trunk ? "열려" : "닫혀"} 있어요.` : `오른쪽 문은 ${doors ? "열려" : "닫혀"} 있어요.`;
    if (open && close) return "열지 닫을지 다시 말씀해 주세요.";
    if (!voiceCanExit()) return phase === "ended" ? "이용이 종료됐어요. 도움이 필요하면 상담원에게 요청해 주세요." : "도착 후 차량이 멈췄을 때 문과 트렁크를 조작할 수 있어요.";
    if (!isTrunk && /왼쪽|앞문|운전석|모든문/.test(q)) return "이 화면에서는 오른쪽 뒷문만 조작할 수 있어요.";
    const target = isTrunk ? "트렁크" : "오른쪽 문", value = open;
    voiceAction = { label: `${target} ${value ? "열기" : "닫기"}`, run: () => {
      if (!voiceCanExit()) {
        voiceAction = null;
        voiceReply = "차량 상태가 바뀌어 요청을 실행하지 않았어요.";
        voiceState = "done";
        drawVoice();
        return;
      }
      if (isTrunk) trunk = value;
      else doors = value;
      render();
      voiceAction = null;
      voiceReply = `${target}${isTrunk ? "가" : "이"} ${value ? "열렸" : "닫혔"}어요.${!isTrunk && value ? " 주변을 확인하고 내려주세요." : ""}`;
      voiceState = "done";
      drawVoice();
    } };
    return `${target}${isTrunk ? "를" : "을"} ${value ? "열" : "닫"}까요?`;
  }
  if (/집(?:으로|에)|백운호수|본관|계원예술대학교|계원예대|계원대|캠퍼스/.test(q) && /가줘|가주|가자|변경|바꿔|목적지/.test(q)) {
    if ([/집(?:으로|에)/, /백운호수/, /본관/].filter((x) => x.test(q)).length > 1) return "바꿀 목적지를 한 곳만 말씀해 주세요. 아직 변경하지 않았어요.";
    if (typeof canEditTrip === "function" ? !canEditTrip() : ["arrived", "ended"].includes(phase)) return "이번 이동의 목적지는 더 바꿀 수 없어요. 새 이동을 예약해 주세요.";
    if (typeof resetEditMode === "function") resetEditMode();
    selectedDestination = /집(?:으로|에)/.test(q) ? "home" : /백운호수/.test(q) ? "office" : "coex";
    destinationQuery = "";
    selectionConfirmed = true;
    const d = typeof candidateTrip === "function" ? candidateTrip() : destinations[selectedDestination];
    if (d.id === trip.id) return `이미 ${toward(trip.name)} 설정되어 있어요. 변경하지 않아도 돼요.`;
    voiceAction = { label: "변경 내용 보기", run: () => {
      closeVoice();
      go("edit");
    } };
    return `${toward(d.name)} 바꾸면 ${d.eta} 도착 예정이고, 예상 요금은 ${money(d.fare)}원이에요. 변경 내용을 확인해 주세요.`;
  }
  if (["집중", "휴식", "기본"].filter((x) => q.includes(x)).length > 1) return "적용할 설정을 한 가지씩 말씀해 주세요.";
  if (/집중|휴식|기본/.test(q) && /해줘|해주|바꿔|적용|설정|모드로/.test(q)) {
    const name = /집중/.test(q) ? "집중" : /휴식/.test(q) ? "휴식" : "기본";
    useSettings({ name, temp: name === "휴식" ? 23 : 22, seat: name === "휴식" ? 22 : 8, light: name === "휴식" ? 20 : name === "집중" ? 80 : 50, shade: name === "휴식", music: false });
    return `${name} 설정으로 바꿨어요.`;
  }
  const saved = savedSettings.find((p) => q.includes(p.name.replace(/\s/g, "")));
  if (saved && /적용|설정|바꿔|해줘/.test(q)) {
    useSettings(saved, "custom");
    return `“${saved.name}” 설정을 적용했어요.`;
  }
  // v288: "차량 상태"는 지금 차의 실제 상태(문·벨트·트렁크·실내 온도)로 답한다 — 주행 상황 설명과 따로
  if (/차량상태|차상태|문상태|벨트/.test(q) && !/왜/.test(q)) {
    const door = phase === "arrived" || phase === "ended" ? (doors ? "오른쪽 뒷문이 열려 있어요" : "문 잠금이 풀렸고 문은 닫혀 있어요") : phase === "boarding" ? "모든 문이 닫혀 있어요" : "모든 문이 잠겨 있어요";
    const live = phase === "moving" && typeof liveRoute === "function" ? ` ${liveRoute().dist}m 앞에서 ${routeDetails().nextTurn}해요.` : "";
    return `${door}. 안전벨트를 매셨고, 트렁크는 ${trunk ? "열려" : "닫혀"} 있어요. 실내 온도는 ${temp}°예요.${live}`;
  }
  if (/왜.*멈|왜.*정차|급제동|급정차|급정지|갑자기.*멈|무슨상황|주행상태|정차이유/.test(q)) return phase === "waiting" ? "전방의 사고 차량을 발견해 급제동한 뒤 정차했어요. 다시 움직여도 안전한지 확인 중이에요. 안전벨트를 맨 채 기다려 주세요. 도움이 필요하면 상담원에게 연결할 수 있어요." : phase === "arrived" ? "목적지에 도착해서 멈췄어요. 오른쪽 문으로 내릴 수 있어요." : phase === "boarding" ? "아직 출발하지 않았어요. 목적지와 탑승 상태를 확인한 뒤 출발할 수 있어요." : phase === "ended" ? "이용이 종료됐어요." : typeof routeDetails === "function" ? `앞차와 거리를 유지하며 이동하고 있어요. ${routeDetails().nextDistance}m 앞에서 ${routeDetails().nextTurn}해요.` : "앞차와 거리를 유지하며 이동하고 있어요.";
  if (/상담|지원/.test(q)) return voiceSupportResponse();
  if (/정차|세워|멈춰/.test(q)) {
    if (stopRequested) return "정차할 수 있는 곳을 찾고 있어요. 취소하려면 “정차 요청 취소”라고 말씀해 주세요.";
    if (typeof canRequestStop === "function" ? !canRequestStop() : !["moving", "waiting"].includes(phase)) return phase === "boarding" ? "아직 출발하지 않았어요." : "차량이 이미 멈춰 있어요.";
    voiceAction = { label: "정차 요청하기", run: () => {
      closeVoice();
      dialog("안전한 곳에 세울까요?", "주변에서 정차할 수 있는 곳을 찾아 이동해요. 바로 멈추지는 않아요.", "정차 요청", "confirm-stop");
    } };
    return "안전하게 세울 수 있는 곳을 찾아 이동하도록 요청할 수 있어요. 정차 요청을 확인해 주세요.";
  }
  if (/이용.*끝|이용.*종료/.test(q)) {
    if (phase !== "arrived") return phase === "ended" ? "이미 이용을 마쳤어요." : "도착 후 이용을 마칠 수 있어요.";
    voiceAction = { label: "이용 종료하기", run: () => {
      closeVoice();
      dialog("이용을 마칠까요?", "좌석과 트렁크에 두고 가는 물건이 없는지 확인해 주세요.", "이용 종료", "confirm-end");
    } };
    return "짐을 챙겼다면 이용을 마칠 수 있어요.";
  }
  return "온도 조절, 목적지 변경, 차량 상태 안내를 도와드릴 수 있어요. 원하는 내용을 다시 말해 주세요.";
}
function handleVoice(text) {
  text = text.trim().slice(0, 160);
  if (!text) return;
  stopRecognition();
  clearTimeout(voiceTimer);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  voiceSession++;
  const session = voiceSession;
  voiceTranscript = text;
  voiceState = "thinking";
  voiceReply = "";
  voiceAction = null;
  drawVoice();
  voiceTimer = setTimeout(() => {
    if (!voiceOpen || session !== voiceSession) return;
    voiceReply = resolveVoice(text);
    voiceState = "speaking";
    drawVoice();
    if (replyAudio && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(voiceReply);
      u.lang = "ko-KR";
      u.rate = 1.04;
      u.onend = () => {
        if (voiceOpen && session === voiceSession) {
          voiceState = "done";
          drawVoice();
        }
      };
      u.onerror = u.onend;
      window.speechSynthesis.speak(u);
    } else voiceTimer = setTimeout(() => {
      if (voiceOpen && session === voiceSession) {
        voiceState = "done";
        drawVoice();
      }
    }, 1800);
  }, 650);
}
/* ── 06. ORB LINK ─────────────────────────────────────────────── */
/* ── Orb 연결 ───────────────────────────────────────────────────
   Orb 그리기는 js/agent/particle-orb.js(뉴럴 코어 파티클 WebGL)가 맡는다.
   여기서는 기존 호출부(animateAgentOrb/animateOrb/refreshOrbMotion)를 유지하고 캔버스만 넘긴다. */
const orbMotionPreference = matchMedia("(prefers-reduced-motion: reduce)");
let orbRenderFrame = null, agentOrbFrame = null;
function refreshOrbMotion() {
  animateAgentOrb();
  if (voiceOpen) animateOrb();
}
orbMotionPreference.addEventListener("change", refreshOrbMotion);
document.addEventListener("visibilitychange", refreshOrbMotion);
function animateAgentOrb() {
  window.SeroOrb?.mount(document.querySelector("#agent-orb"), "agent");
}
function animateOrb(compact = false) {
  if (compact) return animateAgentOrb();
  window.SeroOrb?.mount(document.querySelector("#voice-orb"), "voice");
}

/* ── 07. UI EVENT LISTENERS ───────────────────────────────────── */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-voice],[data-voice-example]");
  if (!b) return;
  if (b.dataset.voiceExample) {
    handleVoice(b.dataset.voiceExample);
    return;
  }
  switch (b.dataset.voice) {
    case "open":
      if (!voiceOpen) openVoice();
      if (voiceState !== "listening") startVoiceListening();
      break;
    case "review":
      closeVoice();
      go("edit");
      break;
    case "toggle":
      if (voiceOpen) closeVoice();
      else openVoice();
      break;
    case "close":
      closeVoice();
      break;
    case "mic":
      startVoiceListening();
      break;
    case "confirm":
      voiceAction?.run();
      break;
    case "audio":
      replyAudio = !replyAudio;
      if (!replyAudio && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        if (voiceState === "speaking") voiceState = "done";
      }
      drawVoice();
      break;
  }
});
voiceHost.addEventListener("submit", (e) => {
  e.preventDefault();
  const field = voiceHost.querySelector("#voice-text"), request = field.value;
  if (!request.trim()) return;
  field.value = "";
  handleVoice(request);
});
document.addEventListener("keydown", (e) => {
  if (!voiceOpen) return;
  if (/^[1-6]$/.test(e.key) && !e.target.matches?.("input,textarea")) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeVoice();
  }
}, true);
window.addEventListener("pagehide", () => {
  stopRecognition();
  cancelAnimationFrame(orbFrame);
  cancelAnimationFrame(agentOrbFrame);
  clearTimeout(voiceTimer);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
});

/* ── 08. ENTRY POINT ──────────────────────────────────────────── */
renderVoiceLauncher();
if (new URLSearchParams(location.search).has("voice")) openVoice();
