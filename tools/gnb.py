#!/usr/bin/env python3
"""메인 페이지(index.html)의 GNB를 하위 쇼케이스(sero/, shiro/)에 그대로 넣는다.

- 메인 index.html의 <header class="nav"> … </header>와 그 스타일을 읽어,
  클래스 이름 앞에 pfg- 를 붙여(하위 페이지 스타일과 부딪히지 않게) 넣는다.
- 링크는 메인 페이지로: 로고 → ../, About·Works·Contact·Labs → ../#…, Resume 그대로.
- 하위 페이지는 작업 상세라 Works가 늘 선택 상태(굵게).
- 두 표시 <!-- pf-gnb --> … <!-- /pf-gnb --> 사이를 바꾸므로 몇 번 돌려도 같다.
  쇼케이스를 다시 복사(rsync)한 뒤에 한 번 돌리면 된다:  python3 tools/gnb.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["sero/index.html", "shiro/index.html"]
START, END = "<!-- pf-gnb -->", "<!-- /pf-gnb -->"

main = (ROOT / "index.html").read_text(encoding="utf-8")
header = re.search(r'<header class="nav">.*?</header>', main, re.S).group(0)

# 메인의 로고 SVG와 Resume 주소를 그대로 가져온다
logo = re.search(r"<svg class=\"logo\".*?</svg>", header, re.S).group(0)
resume = re.search(r'<a href="([^"]+)"[^>]*class="resume', header).group(1)
logo = logo.replace('class="logo"', 'class="pfg-logo"')

items = [("about", "About"), ("works", "Works"), ("contact", "Contact"), ("labs", "Labs")]
ON = ' class="pfg-on" aria-current="page"'
links = "\n".join(
    f'    <a href="../#{k}"{ON if k == "works" else ""}>'
    f'<span class="pfg-roll"><span>{t}</span><span aria-hidden="true">{t}</span></span></a>'
    for k, t in items
)

# 메인 스타일(.nav .logo .cat .roll .resume)을 #pf-gnb 아래로 옮긴 것 — 값은 메인과 같다
css = """
@font-face{font-family:PfgNohemi;font-weight:400;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@tamagui/font-nohemi@3.3.3/fonts/Nohemi-Regular.ttf) format('truetype')}
@font-face{font-family:PfgNohemi;font-weight:500;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@tamagui/font-nohemi@3.3.3/fonts/Nohemi-Medium.ttf) format('truetype')}
#pf-gnb{position:fixed;top:0;left:0;right:0;z-index:2147483000;color:#fff;mix-blend-mode:difference;display:flex;align-items:center;justify-content:space-between;padding:24px 32px;margin:0;box-sizing:border-box;font-family:PfgNohemi,'Pretendard',system-ui,sans-serif;font-feature-settings:"case" 1,"lnum" 1,"pnum" 1;-webkit-font-smoothing:antialiased;pointer-events:none}
#pf-gnb a{pointer-events:auto;color:#fff;text-decoration:none;font-family:inherit;padding:0;margin:0;background:none}
#pf-gnb .pfg-home{display:block;line-height:0}
#pf-gnb .pfg-logo{display:block;width:100px;height:20px;color:#fff;background:none;overflow:visible}
#pf-gnb .pfg-cat{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:64px;font-size:14px;line-height:1.55;letter-spacing:-.49px;text-align:center}
#pf-gnb .pfg-cat a{font-size:14px;font-weight:400;letter-spacing:-.49px;display:flex;justify-content:center}
#pf-gnb .pfg-roll{display:block;position:relative;top:.5px;height:17px;overflow:hidden;line-height:17px}
#pf-gnb .pfg-roll>span{display:block;transition:transform .6s cubic-bezier(.76,0,.24,1)}
#pf-gnb .pfg-roll>span+span{font-weight:500}
#pf-gnb .pfg-cat a.pfg-on .pfg-roll>span{transform:translateY(-100%)}
#pf-gnb .pfg-resume{width:155px;text-align:right;font-size:14px;line-height:1.55;letter-spacing:-.49px;text-box:trim-both cap alphabetic}
#pf-gnb .pfg-cat a:hover,#pf-gnb .pfg-resume:hover{opacity:.55}
@media(max-width:1000px){#pf-gnb .pfg-cat{gap:40px}}
@media(max-width:700px){#pf-gnb .pfg-cat{display:none}#pf-gnb{padding:20px 16px}#pf-gnb .pfg-resume{width:auto}}
@media (prefers-reduced-motion:reduce){#pf-gnb .pfg-roll>span{transition:none}}
""".strip()

block = f"""{START}
<style>
{css}
</style>
<header id="pf-gnb">
  <a class="pfg-home" href="../" aria-label="BEEN.TC home">{logo}</a>
  <nav class="pfg-cat" aria-label="Portfolio">
{links}
  </nav>
  <a href="{resume}" target="_blank" rel="noopener" class="pfg-resume">Resume ↗</a>
</header>
{END}"""

for rel in PAGES:
    p = ROOT / rel
    s = p.read_text(encoding="utf-8")
    if START in s:
        s = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda m: block, s, flags=re.S)
    else:
        s = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + block, s, count=1)
    p.write_text(s, encoding="utf-8")
    print("GNB →", rel)
