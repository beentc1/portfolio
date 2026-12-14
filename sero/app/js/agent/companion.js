/* ================================================================
   SERO AI 메시지 문구 — 화면·상태별 두 줄 메시지
   ----------------------------------------------------------------
   agentMessage를 감싸 상담·정차·대기·종료·여정 변경·차량 환경 상황의 문구를 정한다.
   renderVoiceLauncher를 감싸 이름 옆 상태(듣고 있어요·확인 중 등)를 표시한다.

   CODE INDEX
   01. MESSAGE RULES         (상황별 두 줄 메시지)
   02. LAUNCHER STATE        (요약 카드 상태 표시)
   03. ENTRY POINT           (다시 렌더)
   ================================================================ */
(() => {
  const oldMessage = agentMessage;
  agentMessage = function() {
    if (supportRequested) return "상담원 연결을 요청했어요.\n연결되는 동안에도 요청할 수 있어요.";
    if (stopRequested) return "안전하게 세울 곳을 찾고 있어요.\n정차하면 알려드릴게요.";
    if (voicePhase() === "waiting") return "전방 사고 차량 때문에 멈췄어요.\n안전벨트를 맨 채 기다려 주세요.";
    if (voicePhase() === "ended") return "이용을 마쳤어요.\n짐을 모두 챙겼는지 확인해 주세요.";
    if (current === "edit") {
      if (hasEditSelection()) {
        const t = previewTrip(), delta = t.minutes - trip.minutes;
        return "바뀌는 시간과 요금을 확인해 주세요.\n괜찮으면 변경을 눌러 주세요.";
      }
      return editMode === "stopover" ? "어디에 들를까요?\n고르면 바뀌는 시간과 요금을 알려드릴게요." : "말로도 바꿀 수 있어요.\n백운호수로 가자고 말해 보세요.";
    }
    if (current === "environment") {
      if (presetKind === "manual") return "원하는 환경으로 맞췄어요.\n말로도 바꿀 수 있어요.";
      if (preset !== "기본") return `${preset} 설정을 적용했어요.\n말로도 바꿀 수 있어요.`;
      return "기본 설정을 사용하고 있어요.\n조금 시원하게 해 달라고 말해 보세요.";
    }
    if (voicePhase() === "boarding") return "출발 준비가 됐어요.\n목적지를 확인하고 출발해 주세요.";
    if (voicePhase() === "arrived") return doors ? "오른쪽 문이 열렸어요.\n주변을 확인하고 내려주세요." : "오른쪽 문으로 내릴 수 있어요.\n짐을 챙기고 주변을 확인해 주세요.";
    return "편하게 쉬세요.\n도착하기 전에 알려드릴게요.";
  };
  window.updateSeroAgentMessage = function() {
    const message = document.querySelector("#agent-status .agent-message");
    if (!message) return;
    const lines = agentMessage().split("\n");
    message.replaceChildren(...lines.map((line, i) => {
      const span = document.createElement("span");
      span.className = i ? "agent-message-secondary" : "agent-message-primary";
      span.textContent = plain(line);
      return span;
    }));
  };
  const launcher = renderVoiceLauncher;
  renderVoiceLauncher = function() {
    launcher();
    const agent = document.querySelector("#agent-status");
    if (!agent) return;
    agent.dataset.state = voiceOpen ? voiceState : "resting";
    updateSeroAgentMessage();
    const name = agent.querySelector(".agent-name");
    if (name) name.innerHTML = `SERO AI <span>${voiceOpen ? { listening: "듣고 있어요", thinking: "확인 중", speaking: "답변 중", error: "다시 말하기", idle: "대화 중", done: "대화 중" }[voiceState] || "대화 중" : ""}</span>`;
  };
  render();
})();
