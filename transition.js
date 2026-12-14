/* BEEN.TC 화면 전환: 사이트 안에서 페이지가 바뀔 때마다 메인 진입과 같은 흰 화면 + 001–100 카운터.

   떠날 때(모든 페이지): 사이트 안의 다른 페이지로 가는 링크를 누르면 카운터 화면(001)이
   메인 로더와 같은 곡선으로 0.6초 동안 나타난 뒤 이동한다.

   도착할 때(자체 로더가 없는 sero/, shiro/): tools/gnb.py가 <body> 바로 뒤에 넣은 #pf-cover가
   첫 화면부터 떠 있고, 이 스크립트가 페이지의 실제 로딩(글꼴, 바로 보이는 이미지, 창 load)을 세어
   메인과 같은 방식으로 001→100을 올린 뒤 사라진다. 메인(index.html)은 자기 로더를 그대로 쓴다.

   표기: 세 자리, 0이 아닌 첫 숫자 앞의 0은 회색(#B3B3B3). 001, 010, 025, 100. */
(() => {
  const EASE = 'cubic-bezier(.76,0,.24,1)';
  const script = document.currentScript;
  const ROOT = new URL('.', script ? script.src : location.href).href;   // 이 파일이 있는 곳 = 사이트 맨 위

  const CSS = `
.pf-cv{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;background:#fff}
.pf-cv .pf-n{display:flex;font:400 16px/1 Nohemi,PfgNohemi,system-ui,sans-serif;letter-spacing:-.24px;color:#151515;font-feature-settings:"case" 1,"lnum" 1,"pnum" 1}
.pf-cv .pf-n span{width:.64em;text-align:center}
.pf-cv .pf-n span.z{color:#b3b3b3}
.pf-cv.dk{background:#202020}
.pf-cv.dk .pf-n{color:#fff}
.pf-cv.dk .pf-n span.z{color:#767676}`;
  if (!document.getElementById('pf-cv-css')) {
    const st = document.createElement('style'); st.id = 'pf-cv-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function paint(box, n) {
    const str = String(n).padStart(3, '0'), lead = 3 - String(n).length;
    const ds = box.children;
    for (let i = 0; i < 3; i++) {
      if (ds[i].textContent !== str[i]) ds[i].textContent = str[i];
      ds[i].classList.toggle('z', i < lead);
    }
  }
  function cover() {
    const el = document.createElement('div');
    el.className = 'pf-cv'; el.setAttribute('role', 'progressbar'); el.setAttribute('aria-label', 'Loading');
    el.innerHTML = '<div class="pf-n"><span></span><span></span><span></span></div>';
    paint(el.firstChild, 1);
    return el;
  }

  /* ---- 떠날 때 ---- */
  let leaving = null;
  function internalPage(a) {
    if (!a || !a.href || a.target && a.target !== '_self' || a.hasAttribute('download')) return null;
    const u = new URL(a.href, location.href);
    if (!/^https?:|^file:/.test(u.protocol) || !u.href.startsWith(ROOT)) return null;
    if (u.pathname === location.pathname && u.search === location.search) return null;   // 같은 페이지 안의 #이동
    return u;
  }
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const u = internalPage(e.target.closest && e.target.closest('a'));
    if (!u) return;
    e.preventDefault();
    if (leaving) return;
    leaving = cover();
    if (u.pathname.startsWith(new URL('labs/', ROOT).pathname)) leaving.classList.add('dk');   // Labs는 어두운 화면으로 이어진다
    leaving.style.opacity = '0';
    leaving.style.transition = `opacity .6s ${EASE}`;
    document.body.appendChild(leaving);
    leaving.getBoundingClientRect();
    leaving.style.opacity = '1';
    const go = () => { location.href = u.href; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) go(); else setTimeout(go, 600);
  });
  // 뒤로 가기로 이 페이지가 캐시에서 되살아나면 떠나던 화면을 걷는다
  addEventListener('pageshow', e => { if (e.persisted && leaving) { leaving.remove(); leaving = null; } });

  /* ---- 도착할 때 (#pf-cover가 있는 페이지만) ---- */
  const arrive = document.getElementById('pf-cover');
  if (!arrive) return;
  const box = arrive.querySelector('.pf-n'), root = document.documentElement;
  const W = { fonts: 30, images: 50, page: 20 };
  const prog = { fonts: 0, images: 0, page: 0 };
  const part = (k, f) => { prog[k] = Math.max(prog[k], Math.min(1, f)); };
  let shown = 0, finished = false, domReady = document.readyState !== 'loading';
  document.addEventListener('DOMContentLoaded', () => { domReady = true; });
  addEventListener('load', () => { part('page', 1); part('images', 1); document.fonts.ready.then(() => part('fonts', 1)); });
  setTimeout(() => { for (const k in prog) prog[k] = 1; }, 10000);   // 아무리 늦어도 사이트를 붙잡지 않는다
  function fontFrac() {
    let loaded = 0, asked = 0;
    document.fonts.forEach(f => { if (f.status !== 'unloaded') { asked++; if (f.status === 'loaded') loaded++; } });
    return asked ? loaded / asked : 0;
  }
  function imageFrac() {   // 바로 보이는 이미지만(지연 로딩 이미지는 스크롤할 때 받으므로 세지 않는다)
    if (!domReady) return 0;
    const imgs = [...document.images].filter(i => i.loading !== 'lazy');
    return imgs.length ? imgs.filter(i => i.complete).length / imgs.length : 1;
  }
  function step() {
    part('fonts', fontFrac() * 0.95);
    part('images', imageFrac() * (domReady ? 1 : 0));
    let target = 0; for (const k in W) target += W[k] * prog[k];
    shown = Math.min(target, shown + Math.max(0.35, (target - shown) * 0.1));
    const n = Math.max(1, Math.min(100, Math.floor(shown + 1e-6)));
    paint(box, n);
    arrive.setAttribute('aria-valuenow', n);
    if (n >= 100) {
      if (!finished) {
        finished = true;
        setTimeout(() => {
          arrive.style.transition = `opacity .6s ${EASE}`;
          arrive.style.opacity = '0'; arrive.style.pointerEvents = 'none';
          root.classList.remove('pf-loading');
          setTimeout(() => arrive.remove(), 700);
        }, 260);
      }
      return;
    }
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
})();

/* 스크롤 위치: 뒤로 가기, 앞으로 가기, 새로고침으로 들어와도 맨 위에서 시작한다(브라우저가 예전 위치로 되돌리지 않게).
   주소에 #works처럼 자리가 적혀 있으면 그 자리로 간다. */
(() => {
  if (!('scrollRestoration' in history)) return;
  history.scrollRestoration = 'manual';
  const place = behavior => {
    const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) el.scrollIntoView({ behavior }); else scrollTo({ top: 0, behavior });
  };
  addEventListener('pageshow', e => { if (e.persisted) place('instant'); });   // 캐시에서 그대로 되살아난 페이지
  addEventListener('popstate', () => place('auto'));                           // 같은 페이지 안의 #이동을 뒤로 갈 때
})();

/* 방문 통계: Vercel Web Analytics. 이 파일을 모든 페이지가 불러오므로 여기서 한 번만 붙인다.
   스크립트는 Vercel 주소에만 있으므로(GitHub Pages, 로컬에서는 404) Vercel에서만 불러온다. */
(() => {
  if (!location.hostname.endsWith('vercel.app')) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  const s = document.createElement('script');
  s.defer = true;
  s.src = '/_vercel/insights/script.js';
  document.head.appendChild(s);
})();
