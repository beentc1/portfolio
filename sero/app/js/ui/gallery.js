/* ================================================================
   6화면 개요 (?gallery)
   ----------------------------------------------------------------
   각 화면을 캡처 모드 iframe으로 쌓아 한 페이지에서 비교한다.

   CODE INDEX
   01. MARKUP                (내비게이션과 화면 목록)
   02. LAYOUT                (iframe 축소 맞춤)
   ================================================================ */
const reviewScreens = [["start", "탑승 확인"], ["driving", "이동 정보"], ["edit", "목적지 변경"], ["environment", "차량 환경"], ["situation", "긴급 상황"], ["arrival", "도착 · 하차"], ["voice", "음성 모드"]];
document.body.className = "gallery-mode";
document.body.innerHTML = `<nav class="gallery-nav" aria-label="화면 바로가기"><a class="gallery-logo" href="#start">SERO</a><div>${reviewScreens.map(([id, name], i) => `<a href="#${id}">0${i + 1} ${name}</a>`).join("")}</div><a class="single-link" href="?single=1&v=73#start">개별 화면 보기</a></nav><main class="screen-stack">${reviewScreens.map(([id, name], i) => `<section class="gallery-section" id="${id}" aria-labelledby="title-${id}"><h2 id="title-${id}"><span>0${i + 1}</span>${name}</h2><div class="gallery-frame"><iframe title="${name}" src="?v=73&capture&embedded${id === "voice" ? "&voice" : ""}#${id === "voice" ? "driving" : id}" width="1920" height="1200" scrolling="no" tabindex="-1" loading="eager"></iframe></div></section>`).join("")}</main>`;
function fitGallery() {
  const width = document.querySelector(".screen-stack").clientWidth;
  const scale = width / 1920;
  document.querySelectorAll(".gallery-frame").forEach((frame) => {
    frame.style.height = 1200 * scale + "px";
    frame.querySelector("iframe").style.transform = `scale(${scale})`;
  });
}
window.addEventListener("resize", fitGallery);
fitGallery();
if (location.hash) {
  requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
}
