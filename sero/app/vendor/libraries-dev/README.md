# libraries.dev in SERO

`sero-fx.js` is a single browser bundle (React 19 + two libraries.dev effects) built for this
plain-JS prototype. `../../js/effects/sero-fx-host.js` decides where the effects go; `../../css/effects.css` styles their hosts.
(The SERO AI orb is not a libraries.dev component — it is the WebGL neural-core particle orb in `../../js/agent/particle-orb.js`.)

| Effect | Library | Where in SERO |
|---|---|---|
| Border Beam | `border-beam` 1.4.1 | Primary CTA (`md`), Agent card edge and search box (`line`), selected preset / search result / bottom tab (`sm`), payment in progress (`md`) — all `sero` palette; the emergency card uses `alert` `pulse-inner`. The bridge gained `SeroFX.unwrap(el)` so a beam can follow a selection that changes without a re-render. |
| Voice Glow | `voice-glow` 0.3.0 | Conversation input; rises while SERO AI is listening/speaking (synthetic level, no mic prompt) |

Source: https://github.com/Jakubantalik/Libraries.dev @ bfcb863 (MIT, © Jakub Antalik — see LICENSE.txt).

## SERO adjustments (`src/sero.patch`)
- `border-beam`: two brand palettes snapped to the SERO token set — `sero` (ocean → nearest SERO Signature blue) and `alert` (sunset → SERO Alert #FF085E). Neutral white cores are kept.
- Voice Glow colours are passed as SERO Signature tokens from `sero-fx-host.js`.

## Rebuild
```bash
git clone https://github.com/Jakubantalik/Libraries.dev && cd Libraries.dev/packages
patch -p2 < /path/to/sero/vendor/libraries-dev/src/sero.patch
mkdir build && for p in border-beam voice-glow; do cp -r $p/src build/$p; done
cd build && cp /path/to/sero/vendor/libraries-dev/src/entry.tsx . && npm i react@19 react-dom@19 esbuild
npx esbuild entry.tsx --bundle --minify --format=iife --jsx=automatic \
  --define:__VOICE_SURFACE__=false --define:process.env.NODE_ENV='"production"' --outfile=sero-fx.js
```
