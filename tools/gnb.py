#!/usr/bin/env python3
"""메인 페이지(index.html)의 GNB와 화면 전환을 하위 쇼케이스(sero/, shiro/)에 넣는다.

- Scroll Top: 메인과 같은 오른쪽 아래 고정 버튼(흰 글자 + difference, 누르면 맨 위로). GNB 블록 안에 같이 넣는다.
- GNB: 메인 <header class="nav">와 같은 모양(왼쪽 메뉴, 가운데 로고, 오른쪽 KOR/JPN 시계와 Resume ↗).
  메뉴 항목, 로고 SVG, Resume 주소와 화살표는 메인 index.html에서 그대로 읽어 온다.
  하위 페이지 스타일과 부딪히지 않게 #pf-gnb 아래 pfg- 클래스로 넣는다. 값은 메인과 같다.
- 링크는 메인 페이지로: 로고 → ../, 메뉴 → ../#…, Resume 그대로. 하위 페이지는 작업 상세라 Works가 늘 선택 상태.
- 화면 전환(<!-- pf-transition --> 블록): 첫 화면의 001–100 카운터와 ../transition.js.
- 마무리 푸터(<!-- pf-foot --> 블록, </body> 앞): 메인 맨 아래와 같은 로고 + 저작권 줄. SERO는 원본의 크레딧과 꼬리 푸터를 뺀다.
- 표시(<!-- pf-gnb -->, <!-- pf-transition -->, <!-- pf-foot -->) 사이를 바꾸므로 몇 번 돌려도 같다.
  쇼케이스를 다시 복사(rsync)한 뒤에 한 번 돌리면 된다:  python3 tools/gnb.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["sero/index.html", "shiro/index.html", "naver/index.html", "bricolage/index.html"]
NO_FOOT = {"bricolage/index.html"}   # 임시 페이지: 시안 이미지 맨 아래에 이미 저작권 줄이 있다
START, END = "<!-- pf-gnb -->", "<!-- /pf-gnb -->"

main = (ROOT / "index.html").read_text(encoding="utf-8")
header = re.search(r'<header class="nav">.*?</header>', main, re.S).group(0)

# 메인에서 그대로 가져오는 것: 메뉴 항목(순서 포함), 로고 SVG, Resume 주소, 화살표 SVG
items = re.findall(r'<a href="#(\w+)" data-sec="\w+"[^>]*><span class="roll"><span>([^<]+)</span>', header)
logo = re.search(r'<svg class="logo".*?</svg>', header, re.S).group(0).replace('class="logo"', 'class="pfg-logo"')
resume = re.search(r'<a href="([^"]+)"[^>]*class="resume', header).group(1)
arrow = re.search(r'<svg class="arr".*?</svg>', header, re.S).group(0).replace('class="arr"', 'class="pfg-arr"')
assert items and logo and resume and arrow, "메인 GNB 구조가 바뀌었다: tools/gnb.py를 맞춰야 한다"

ON = ' class="pfg-on" aria-current="page"'
links = "\n".join(
    f'    <a href="../#{k}"{ON if k == "works" else ""}>'
    f'<span class="pfg-roll"><span>{t}</span><span aria-hidden="true">{t}</span></span></a>'
    for k, t in items
)
clock = ('<span class="pfg-roll" id="pfg-clockRoll"><span>KOR <span data-tz="Asia/Seoul">4:06 AM</span></span>'
         '<span>JPN <span data-tz="Asia/Tokyo">4:06 AM</span></span>'
         '<span aria-hidden="true">KOR <span data-tz="Asia/Seoul">4:06 AM</span></span></span>')

# 메인 스타일(.nav .home .logo .cat .side .roll .clock .resume .arr)을 #pf-gnb 아래로 옮긴 것 — 값은 메인과 같다
css = """
@font-face{font-family:PfgNohemi;font-weight:400;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@tamagui/font-nohemi@3.3.3/fonts/Nohemi-Regular.ttf) format('truetype')}
@font-face{font-family:PfgNohemi;font-weight:500;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@tamagui/font-nohemi@3.3.3/fonts/Nohemi-Medium.ttf) format('truetype')}
#pf-gnb{position:fixed;top:0;left:0;right:0;z-index:2147483000;color:#fff;mix-blend-mode:difference;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:32px;padding:24px 32px;margin:0;box-sizing:border-box;font-family:PfgNohemi,'Pretendard',system-ui,sans-serif;font-weight:400;font-style:normal;font-feature-settings:"case" 1,"lnum" 1,"pnum" 1;text-transform:none;-webkit-font-smoothing:antialiased;pointer-events:none}
#pf-gnb *{box-sizing:border-box}
#pf-gnb p{margin:0;text-box:none}
#pf-gnb a{pointer-events:auto;color:#fff;text-decoration:none;font-family:inherit;padding:0;margin:0;background:none}
#pf-gnb .pfg-home{display:block;line-height:0}
#pf-gnb .pfg-logo{display:block;width:100px;height:20px;color:#fff;background:none;overflow:visible}
#pf-gnb .pfg-cat,#pf-gnb .pfg-side{display:flex;align-items:center;gap:32px;font-size:18px;line-height:1.55;letter-spacing:-.63px;white-space:nowrap}
#pf-gnb .pfg-side{justify-content:flex-end}
#pf-gnb .pfg-cat a{font-weight:400;display:flex;justify-content:center}
#pf-gnb .pfg-roll,#pf-gnb .pfg-resume{display:block;position:relative;top:1px;height:22px;overflow:hidden;line-height:22px;font-size:inherit;letter-spacing:inherit}
#pf-gnb .pfg-roll>span{display:block;transition:transform .6s cubic-bezier(.76,0,.24,1)}
#pf-gnb .pfg-roll>span+span{font-weight:500}
#pf-gnb .pfg-cat a.pfg-on .pfg-roll>span{transform:translateY(-100%)}
#pf-gnb .pfg-clock{font-variant-numeric:tabular-nums}
#pf-gnb .pfg-clock .pfg-roll{text-align:right}
#pf-gnb .pfg-clock .pfg-roll>span{font-weight:400;transform:translateY(calc(-100% * var(--i, 0)))}
#pf-gnb .pfg-clock .pfg-roll.snap>span{transition:none}
#pf-gnb .pfg-arr{display:inline-block;width:10px;height:10px;margin-left:6px;vertical-align:1px;overflow:visible}
#pf-gnb .pfg-cat a:hover,#pf-gnb .pfg-resume:hover{opacity:.55}
@media(max-width:1000px){#pf-gnb .pfg-cat,#pf-gnb .pfg-side{gap:24px}}
@media(max-width:700px){#pf-gnb .pfg-cat,#pf-gnb .pfg-clock{display:none}#pf-gnb{grid-template-columns:auto 1fr;padding:20px 16px}#pf-gnb .pfg-side{font-size:16px}}
@media (prefers-reduced-motion:reduce){#pf-gnb .pfg-roll>span{transition:none}}
#pf-top{position:fixed;z-index:2147483000;right:32px;bottom:32px;margin:0;border:0;background:none;padding:0;cursor:pointer;color:#fff;mix-blend-mode:difference;font:400 16px/1.55 PfgNohemi,'Pretendard',system-ui,sans-serif;letter-spacing:-.24px;font-feature-settings:"case" 1,"lnum" 1,"pnum" 1;text-box:trim-both cap alphabetic;text-transform:none;-webkit-font-smoothing:antialiased}
#pf-top:hover{opacity:.55}
@media(max-width:700px){#pf-top{right:16px;bottom:20px}}
""".strip()

# 시계: 메인과 같다(서울과 도쿄 시각, 3초마다 위로만 굴러간다)
js = """
(function(){
  var clock = document.getElementById('pfg-clock'), roll = document.getElementById('pfg-clockRoll');
  var zones = [].map.call(clock.querySelectorAll('[data-tz]'), function (el) {
    return [el, new Intl.DateTimeFormat('en-US', { timeZone: el.dataset.tz, hour: 'numeric', minute: '2-digit', hour12: true })];
  });
  function tick() { var now = new Date(); zones.forEach(function (z) { z[0].textContent = z[1].format(now); }); setTimeout(tick, 60000 - Date.now() % 60000); }
  tick();
  document.getElementById('pf-top').addEventListener('click', function () { scrollTo({ top: 0 }); });
  var step = 0;
  setInterval(function () {
    roll.style.setProperty('--i', ++step);
    if (step === 2) setTimeout(function () {
      roll.classList.add('snap'); roll.style.setProperty('--i', step = 0);
      roll.offsetHeight; roll.classList.remove('snap');
    }, 700);
  }, 3000);
})();
""".strip()

block = f"""{START}
<style>
{css}
</style>
<header id="pf-gnb">
  <nav class="pfg-cat" aria-label="Portfolio">
{links}
  </nav>
  <a class="pfg-home" href="../" aria-label="BEEN.TC home">{logo}</a>
  <div class="pfg-side">
    <p class="pfg-clock" id="pfg-clock" aria-label="Local time in Seoul and Tokyo">{clock}</p>
    <a href="{resume}" target="_blank" rel="noopener" class="pfg-resume">Resume{arrow}</a>
  </div>
</header>
<button id="pf-top" type="button">Scroll Top</button>
<script>
{js}
</script>
{END}"""

# 화면 전환: 메인 진입과 같은 흰 화면 + 001–100 카운터가 첫 화면부터 떠 있다가 로딩이 끝나면 사라진다.
# 세는 일과 떠날 때의 전환은 사이트 맨 위의 transition.js가 한다(메인도 같은 파일을 쓴다).
# 스크립트를 못 받아도 12초 뒤에는 화면을 걷어 사이트를 붙잡지 않는다.
T_START, T_END = "<!-- pf-transition -->", "<!-- /pf-transition -->"
t_block = f"""{T_START}
<style>
html.pf-loading{{overflow:hidden}}
#pf-cover{{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;background:#fff}}
#pf-cover .pf-n{{display:flex;font:400 16px/1 PfgNohemi,system-ui,sans-serif;letter-spacing:-.24px;color:#151515;font-feature-settings:"case" 1,"lnum" 1,"pnum" 1}}
#pf-cover .pf-n span{{width:.64em;text-align:center}}
#pf-cover .pf-n span.z{{color:#b3b3b3}}
</style>
<div id="pf-cover" class="pf-cv" role="progressbar" aria-label="Loading" aria-valuemin="1" aria-valuemax="100" aria-valuenow="1"><div class="pf-n"><span class="z">0</span><span class="z">0</span><span>1</span></div></div>
<script>document.documentElement.classList.add('pf-loading');setTimeout(function(){{document.documentElement.classList.remove('pf-loading');var c=document.getElementById('pf-cover');if(c)c.remove()}},12000);</script>
<script src="../transition.js"></script>
{T_END}"""


# 마무리 푸터: 피그마 2026-2 #Contact(1850:7946)와 메인 맨 아래 줄과 같다. 로고 + © 2026. All rights reserved.
# 캔버스 밖에 실제 크기로 두어 휴대폰에서도 줄어들지 않는다. 메인처럼 좁은 화면에서는 좌우 16px.
flogo = re.search(r'<svg class="flogo".*?</svg>', main, re.S).group(0).replace('class="flogo"', 'class="pff-logo"')
copy = re.search(r'<p class="copy[^"]*">([^<]+)</p>', main).group(1)
F_START, F_END = "<!-- pf-foot -->", "<!-- /pf-foot -->"
f_block = f"""{F_START}
<style>
#pf-foot{{display:flex;align-items:flex-end;gap:4px;width:100%;margin:0;padding:32px;box-sizing:border-box;background:#fff}}
#pf-foot .pff-logo{{display:block;flex:none;width:60px;height:12px;color:#151515}}
#pf-foot p{{margin:0;font:400 16px/1.6 Pretendard,'Pretendard Variable',system-ui,sans-serif;letter-spacing:-.48px;color:#b3b3b3;white-space:nowrap;text-box:trim-both cap alphabetic;font-feature-settings:"case" 1,"ss05" 1,"cv01" 1,"cv05" 1,"cv12" 1,"cv10" 1,"lnum" 1,"pnum" 1}}
@media(max-width:900px){{#pf-foot{{padding:32px 16px}}}}
</style>
<footer id="pf-foot">{flogo}<p>{copy}</p></footer>
{F_END}"""


def put(s, start, end, blk):
    """두 표시 사이를 바꾸고, 없으면 <body> 바로 뒤에 넣는다."""
    if start in s:
        return re.sub(re.escape(start) + r".*?" + re.escape(end), lambda m: blk, s, flags=re.S)
    return re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + blk, s, count=1)


def put_end(s, start, end, blk):
    """두 표시 사이를 바꾸고, 없으면 </body> 바로 앞에 넣는다."""
    if start in s:
        return re.sub(re.escape(start) + r".*?" + re.escape(end), lambda m: blk, s, flags=re.S)
    return s.replace("</body>", blk + "\n</body>", 1)


def sero_tail(s):
    """SERO 원본의 크레딧(데이터 정보)과 꼬리 푸터를 빼고, 캔버스를 프로토타입 버튼 줄 300px 아래에서 끝낸다.
    원본을 다시 복사해도 이 스크립트가 같은 상태로 만든다(이미 빠져 있으면 그대로)."""
    m = re.search(r'\n<!-- 크레딧 · 꼬리 -->\n<div class="credit.*?\n<div class="foot a"[^>]*>.*?\n</div>\n', s, re.S)
    if not m:
        return s
    s = s[:m.start()] + "\n" + s[m.end():]
    head = re.search(r'class="proto-head a" style="--x:\d+;--y:(\d+);--w:\d+;--h:(\d+)"', s)
    end = int(head.group(1)) + int(head.group(2)) + 300      # 블록 사이 간격 300(SERO 원본 리듬)
    s, n = re.subn(r"height: calc\(\(\d+ \+ var\(--cdy-after\)\) \* 1px\)",
                   f"height: calc(({end} + var(--cdy-after)) * 1px)", s, count=1)
    assert n == 1, "SERO 캔버스 높이 선언이 바뀌었다: tools/gnb.py를 맞춰야 한다"
    return s


for rel in PAGES:
    p = ROOT / rel
    s = p.read_text(encoding="utf-8")
    if rel.startswith("sero/"):
        s = sero_tail(s)
    s = put(s, START, END, block)
    s = put(s, T_START, T_END, t_block)   # 나중에 넣으므로 <body> 바로 뒤, GNB보다 앞
    if rel not in NO_FOOT:
        s = put_end(s, F_START, F_END, f_block)
    p.write_text(s, encoding="utf-8")
    print("GNB, 화면 전환, 푸터 →", rel)
