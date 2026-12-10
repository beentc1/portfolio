/* ================================================================
   SERO 지도 — MapLibre + 내장 지도 파일(OpenStreetMap)
   ----------------------------------------------------------------
   seroCityMap()이 지도 자리 마크업을 만들고, mountSeroMaps()가 렌더 뒤 실제 지도를 붙인다.
   경로는 assets/data/indeogwon-routes.json(v285: 인덕원역 출발, 옛 계원대사거리 출발은 campus-routes.json)의 실제 도로 좌표만 쓰며, 가짜 경로나 그림 지도는 만들지 않는다.
   바탕 지도는 assets/map/sero-basemap.bin(내장 타일)을 먼저 쓰고, 없으면 OpenFreeMap 온라인 타일을 쓴다.
   둘 다 불러올 수 없으면 빈 바탕에 실제 경로와 마커만 그리고 html[data-map-offline]을 단다.

   CODE INDEX
   01. CONFIG / STATE         (캠퍼스 좌표, 타일 스타일, 지도 기록·카메라)
   02. STYLE / LOADERS        (SERO용 스타일 정리, 라이브러리·내장 지도·스타일·경로 불러오기)
   03. MARKUP                 (seroCityMap — 지도 자리 HTML)
   04. MAP RECORD LIFECYCLE   (카메라 저장, 정리, 안내 문구, 2D/3D 컨트롤)
   05. ROUTES / MARKERS       (건물 돌출, 경로 선, 출발·목적지 마커, 경로 맞춤)
   06. PUBLIC HOOKS           (장소 갱신, 지도 마운트)
   07. UI EVENT LISTENERS     (2D/3D·현재 위치·다시 시도 버튼, 정리 감시)
   ================================================================ */
(() => {
  /* ── 01. CONFIG / STATE ───────────────────────────────────────── */
  const CAMPUS = [126.97948707032458, 37.3787145906634];
  const STYLE = "https://tiles.openfreemap.org/styles/bright";
  // [조절값] 내장 지도 파일: 계원예대~백운호수 영역의 벡터 타일(z8~14)과 영문 글리프, 원본 스타일을 한 파일에 묶었다.
  //         있으면 인터넷 없이 이것을 쓰고, 없을 때만 온라인 타일(STYLE)로, 그것도 안 되면 경로만 그린다.
  //         아티팩트 호스팅은 .bin을 올릴 수 없어 같은 내용을 base64 텍스트(.b64.txt)로도 읽을 수 있게 한다.
  const LOCAL_BASEMAP = ["./assets/map/sero-basemap.bin", "./assets/map/sero-basemap.b64.txt"];
  const LOCAL_ATTRIBUTION = "© OpenMapTiles © OpenStreetMap contributors";
  const BEARING = 90;   // [조절값] v305: 지도를 90° 돌려 동쪽을 위로 — 인덕원역(북) → 계원예대(남) 경로가 왼쪽에서 오른쪽으로 눕는다
  const boarding = () => typeof journeyPhase !== "undefined" && journeyPhase === "boarding";
  const records = /* @__PURE__ */ new Set(), cameras = { full: null, compact: null };
  let modulePromise = null, stylePromise = null, routePromise = null, cachedRoutes = {};
  // v117: 큰 지도도 평면 (3D 건물 끔)
  const mapModes = { compact: "2d", full: "2d" }, modeFor = (compact) => mapModes[compact ? "compact" : "full"];
  const reduced = () => new URLSearchParams(location.search).has("capture") || matchMedia("(prefers-reduced-motion:reduce)").matches;
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const lngLat = (value) => Array.isArray(value) && value.length >= 2 && value.slice(0, 2).every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90 ? value.slice(0, 2) : null;
  const padding = (record) => {
    const canvas = record.map?.getCanvas(), rect = (canvas || record.root).getBoundingClientRect(), width = Math.min(canvas?.clientWidth || record.root.clientWidth || 1, rect.width || Infinity), height = Math.min(canvas?.clientHeight || record.root.clientHeight || 1, rect.height || Infinity);
    const sx = width / (record.compact ? 548 : 1792), sy = height / (record.compact ? 180 : 964);
    return record.compact ? { left: 44 * sx, right: 44 * sx, top: 16 * sy, bottom: 20 * sy } : { left: 590 * sx, right: 610 * sx, top: 130 * sy, bottom: 140 * sy };
  };

  /* ── 02. STYLE / LOADERS ─────────────────────────────────────── */
  // v117: 지도는 길만 남긴다 — 회색 바탕 + 흰 도로 + 옅은 도로 이름. 건물·녹지·경계·철도·도로 테두리는 그리지 않는다.
  //       (색은 SERO Grayscale: 바탕 W200, 도로 White, 이름 G400 / 물만 Blue 100으로 아주 옅게)
  function seroMapStyle(raw) {
    const style = JSON.parse(JSON.stringify(raw));
    const hide = (layer) => { layer.layout = layer.layout || {}; layer.layout.visibility = "none"; };
    for (const layer of style.layers) {
      const sourceLayer = layer["source-layer"];
      layer.paint = layer.paint || {};
      if (layer.type === "background") {
        layer.paint["background-color"] = "#EEEFF0";
        layer.paint["background-opacity"] = 1;
        continue;
      }
      if (layer.type === "symbol") {
        layer.layout = layer.layout || {};
        hide(layer); continue;   // v117: 도로 이름도 그리지 않는다 (글자 없는 지도)
        layer.layout["text-field"] = ["coalesce", ["get", "name:ko"], ["get", "name:nonlatin"], ["get", "name"], ""];
        layer.layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 13, 12, 16, 14, 19, 16];
        layer.layout["symbol-spacing"] = 360;
        delete layer.layout["icon-image"];
        layer.paint["text-color"] = "#909397";
        layer.paint["text-halo-color"] = "#EEEFF0";
        layer.paint["text-halo-width"] = 1.5;
        layer.paint["text-halo-blur"] = 0;
        continue;
      }
      if (layer.type === "fill-extrusion") { hide(layer); continue; }
      if (layer.type === "fill") {
        if (sourceLayer === "water") {
          layer.paint["fill-color"] = "#DCEEFF";
          layer.paint["fill-opacity"] = 0.7;
          delete layer.paint["fill-outline-color"];
        } else if (sourceLayer === "transportation") {
          layer.paint["fill-color"] = "#FFFFFF";
          delete layer.paint["fill-outline-color"];
        } else hide(layer);   // 건물·녹지·토지 이용·공항
        if (layer.paint["fill-pattern"]) delete layer.paint["fill-pattern"];
        continue;
      }
      if (layer.type === "line") {
        const skip = sourceLayer !== "transportation" || /casing|railway|rail|cablecar|ferry|path|pedestrian|track|aerialway/.test(layer.id);
        if (skip) { hide(layer); continue; }
        layer.paint["line-color"] = "#FFFFFF";
        layer.paint["line-opacity"] = 1;
        delete layer.paint["line-dasharray"];
        continue;
      }
      if (layer.type === "circle" || layer.type === "heatmap" || layer.type === "hillshade") hide(layer);
    }
    return style;
  }
  function mapLibrary() {
    if (!modulePromise) modulePromise = import(new URL("./vendor/maplibre/maplibre-gl.mjs", document.baseURI).href).then((module) => {
      const lib = module.Map ? module : module.default;
      if (!lib?.Map) throw Error("MapLibre is unavailable");
      lib.setWorkerUrl?.(new URL("./vendor/maplibre/maplibre-gl-worker.mjs", document.baseURI).href);
      return lib;
    }).catch((error) => {
      modulePromise = null;
      throw error;
    });
    return modulePromise;
  }
  // 내장 지도 파일 형식: [4바이트 머리말 길이][머리말 JSON: index, style, bounds, maxzoom][타일·글리프 바이트]
  // sero:// 주소를 MapLibre 프로토콜로 등록해, 지도 라이브러리가 파일 안의 타일을 바로 읽게 한다.
  async function localBasemap() {
    let buffer = null;
    for (const path of LOCAL_BASEMAP) {
      const response = await fetch(new URL(path, document.baseURI)).catch(() => null);
      if (!response?.ok) continue;
      if (!path.endsWith(".txt")) { buffer = await response.arrayBuffer(); break; }
      const text = atob((await response.text()).trim()), bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
      buffer = bytes.buffer;
      break;
    }
    if (!buffer) throw Error("Local basemap unavailable");
    const size = new DataView(buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
    if (head.format !== "sero-basemap/1") throw Error("Unknown basemap format");
    const start = 4 + size, files = new Map(head.index.map(([key, offset, length]) => [key, [start + offset, length]]));
    const lib = await mapLibrary();
    lib.removeProtocol?.("sero");
    lib.addProtocol("sero", async (params) => {
      const hit = files.get(decodeURIComponent(params.url.slice("sero://".length)));
      return { data: hit ? buffer.slice(hit[0], hit[0] + hit[1]) : new ArrayBuffer(0) };   // 영역 밖 타일·한글 글리프는 빈 값 (한글은 기기 글꼴로 그린다)
    });
    const style = head.style;
    delete style.sprite;
    style.glyphs = "sero://glyphs/{fontstack}/{range}";
    style.sources = { openmaptiles: { type: "vector", tiles: ["sero://{z}/{x}/{y}"], minzoom: 0, maxzoom: head.maxzoom, bounds: head.bounds, attribution: LOCAL_ATTRIBUTION } };
    style.layers = style.layers.filter((layer) => !layer.source || layer.source === "openmaptiles");
    return style;
  }
  function mapStyle() {
    if (!stylePromise) stylePromise = localBasemap().catch(() => (async () => {
      const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12e3);
      try {
        const response = await fetch(STYLE, { signal: controller.signal });
        if (!response.ok) throw Error("Map style HTTP " + response.status);
        const style = await response.json();
        if (style.version !== 8 || !style.sources || !style.layers) throw Error("Invalid map style");
        return style;
      } finally {
        clearTimeout(timeout);
      }
    })()).then((style) => {
      delete document.documentElement.dataset.mapOffline;
      return style;
    }, () => {
      stylePromise = null;
      document.documentElement.dataset.mapOffline = "true";
      return { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#F9F9FA" } }] };
    });
    return stylePromise;
  }
  function routeCache() {
    if (!routePromise) routePromise = fetch(new URL("./assets/data/indeogwon-routes.json", document.baseURI), { cache: "no-cache" }).then((response) => {
      if (!response.ok) throw Error("Route cache unavailable");
      return response.json();
    }).then((data) => {
      cachedRoutes = data.routes || {};
      // v320: 집·직장(승객 프로필) 경로는 따로 둔다 — 원본 경로 파일은 읽기 전용
      return fetch(new URL("./assets/data/place-routes.json", document.baseURI), { cache: "no-cache" }).then((r) => r.ok ? r.json() : {}).catch(() => ({})).then((more) => Object.assign(cachedRoutes, more.routes));
    }).catch(() => {
      routePromise = null;
      return {};
    });
    return routePromise;
  }
  function routeKey(t) {
    if (!t?.id) return "";
    // v124: 백운호수 주변 연관 장소는 백운호수 경로를 함께 쓴다(도로 끝 → 장소는 점선)
    const as = (id) => (typeof destinations !== "undefined" && destinations[id]?.routeAs) || id;
    // v418: 경유지와 목적지가 같은 경로를 쓰면(백운호수 주변끼리) 경로 하나 — 전엔 "office>office"처럼 없는 경로가 돼 지도가 비었다(QA)
    return t.stopoverId && t.stopoverId !== t.id && as(t.stopoverId) !== as(t.id) ? as(t.stopoverId) + ">" + as(t.id) : as(t.id);
  }
  // v418: 준비된 경로가 없는 경유지 조합(예: 집 경유 직장)은 목적지 경로로 대신 그린다 — 빈 지도보다 낫다
  const routeData = (key) => key ? cachedRoutes[key] || (key.includes(">") ? cachedRoutes[key.split(">").pop()] : null) || null : null;
  function placeSnapshot(preview) {
    const actual = typeof trip !== "undefined" ? trip : { id: "coex", name: "계원예술대학교" };
    const selected = Boolean(preview && typeof hasEditSelection === "function" && hasEditSelection());
    const proposed = selected && typeof previewTrip === "function" ? previewTrip() : actual;
    let place = proposed;
    if (selected && typeof editMode !== "undefined" && editMode === "stopover") {
      const id2 = place.stopoverId;
      place = typeof destinations !== "undefined" && destinations[id2] ? destinations[id2] : place;
    }
    const id = place.id || actual.id;
    const known = typeof destinations !== "undefined" ? destinations[id] : null;
    return { id, name: place.name || known?.name || "계원예술대학교", coordinates: lngLat(place.lngLat) || lngLat(known?.lngLat) || (id === "coex" ? CAMPUS : null), selected, currentId: actual.id, currentName: actual.name || "", currentCoordinates: lngLat(actual.lngLat) || lngLat(typeof destinations !== "undefined" ? destinations[actual.id]?.lngLat : null), originCoordinates: lngLat(typeof tripOrigin !== "undefined" ? tripOrigin.lngLat : null), originName: typeof tripOrigin !== "undefined" ? tripOrigin.name : "현재 위치", currentRouteKey: routeKey(actual), proposedRouteKey: selected ? routeKey(proposed) : "" };
  }

  /* ── 03. MARKUP ─────────────────────────────────────────────── */
  window.seroCityMap = function({ preview = false, compact = false } = {}) {
    const place = placeSnapshot(preview);
    return `<div class="live-map-root ${compact ? "live-map-compact" : "live-map-full city-map"}" data-map-preview="${preview}" data-map-compact="${compact}" data-map-place="${escape(JSON.stringify(place))}" style="position:relative;width:100%;height:100%;min-height:160px;overflow:hidden"><div class="live-map-canvas" style="position:absolute;inset:0"></div><div class="live-map-message" role="status" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;color:#15181B;background:#FFFFFF;padding:16px 20px;border-radius:8px">지도를 불러오고 있어요.</div><div class="live-map-controls" aria-label="지도 보기" style="position:absolute;${compact ? "top:12px;right:12px" : "left:800px;bottom:64px"};display:flex;gap:8px;z-index:3"><button type="button" data-map-mode="2d" aria-label="2D 지도" aria-pressed="${modeFor(compact) === "2d"}">2D</button><button type="button" data-map-mode="3d" aria-label="3D 건물 지도" aria-pressed="${modeFor(compact) === "3d"}">3D</button><button type="button" data-map-recenter aria-label="현재 위치 확대">${typeof icon === "function" ? icon("recenter") : ""}</button></div></div>`;
  };

  /* ── 04. MAP RECORD LIFECYCLE ───────────────────────────────── */
  function storeCamera(record) {
    if (!record.map) return;
    try {
      const center = record.map.getCenter();
      cameras[record.compact ? "compact" : "full"] = { center: [center.lng, center.lat], zoom: record.map.getZoom(), bearing: record.map.getBearing(), pitch: record.map.getPitch(), placeKey: record.place.selected ? record.place.id : "", routeKey: record.routeSignature };
      record.root.dataset.mapCamera = JSON.stringify(cameras[record.compact ? "compact" : "full"]);
    } catch {
    }
  }
  function removeRecord(record) {
    clearTimeout(record.timeout);
    record.resize?.disconnect();
    storeCamera(record);
    clearMarkers(record);
    record.map?.remove();
    records.delete(record);
  }
  // v206: 화면이 바뀌어도 지도는 하나를 계속 쓴다. 지도 없는 화면으로 가면 떼어 둔 지도 하나를 남겨 두었다가 다음 지도 자리에 다시 꽂는다
  function cleanup() {
    const parked = [...records].filter((record) => !record.root.isConnected);
    const keep = parked.filter((record) => record.ready).at(-1);
    for (const record of parked) if (record !== keep) removeRecord(record);
  }
  // v221: 여정이 앞으로 나아간 채로 지도가 옮겨 오면(탑승 → 출발), 내 위치가 경로를 따라 지금 자리까지 달려가고
  //       지난 구간(옅은 파랑)과 남은 구간이 그 뒤를 따라 나뉜다 — 경로 중간으로 한 번에 건너뛰지 않게
  function travel(record, from, to, duration) {
    const route = routeNow(record.place).coords;
    const done = record.map.getSource("sero-route-done"), rest = record.map.getSource("sero-route-current");
    const marker = (record.markers || []).find((m) => m.getElement().dataset.mapPoint === "origin");
    if (!route || route.length < 2 || !done || !rest || !marker || reduced()) return;
    const line = (coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } });
    const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, start = performance.now() + 120;
    const frame = (now) => {
      if (!record.root.isConnected || !record.map) return;
      const k = Math.min(1, Math.max(0, (now - start) / duration)), p = Math.max(1e-4, from + (to - from) * ease(k)), cut = splitAt(route, p);
      done.setData(line(cut.done.length > 1 ? cut.done : [cut.point, cut.point]));
      rest.setData(line(cut.rest));
      marker.setLngLat(cut.point);
      if (following(record)) record.map.jumpTo({ center: cut.point, zoom: FOLLOW_ZOOM, offset: [0, ((96 + record.map.getCanvas().clientHeight - 28) / 2) - record.map.getCanvas().clientHeight / 2] });
      record.travelAt = p;
      orientOrigin(record, p);
      if (k < 1) requestAnimationFrame(frame); else delete record.travelAt;
    };
    frame(performance.now());
    requestAnimationFrame(frame);
  }
  // v224: 목적지 변경에서 보던 바뀔 경로는 지도가 접히는 동안 서서히 빠진다 (한 번에 사라지지 않게)
  function fadeRoute(record, data) {
    const map = record.map, id = "sero-route-leaving";
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
    map.addSource(id, { type: "geojson", data });
    map.addLayer({ id, type: "line", source: id, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#087CFF", "line-width": record.compact ? 6 : 8, "line-opacity": 1, "line-opacity-transition": { duration: 700, delay: 0 } } });
    requestAnimationFrame(() => map.getLayer(id) && map.setPaintProperty(id, "line-opacity", 0));
    setTimeout(() => { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); }, 900);
  }
  // 새 화면의 지도 자리(slot)에 살아 있는 지도를 옮겨 꽂고, 그 자리에 맞게 다시 맞춘다.
  // 카메라는 옮기기 전과 같은 중심·확대에서 출발해 새 자리의 경로 맞춤으로 흘러간다 — 작은 카드 지도가 전체 지도로 그대로 펼쳐지고 접힌다
  function adopt(record, slot) {
    const map = record.map, c = map.getCenter(), from = { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    const root = record.root, wasFull = !record.compact, big = { w: parseFloat(map.getCanvas().style.width) || 0, h: parseFloat(map.getCanvas().style.height) || 0 };
    slot.replaceWith(root);
    for (const name of ["class", "style", "data-map-preview", "data-map-compact", "data-map-place"]) root.setAttribute(name, slot.getAttribute(name) || "");
    // v377: 승객 확인의 탑승 지점 확대(data-map-focus="pickup")가 옮겨 간 지도에 남아, 휴대폰 탑승 확인·주행 지도가 탑승 지점에 고정돼 있었다 — 새 자리 값으로 맞춘다
    if (slot.dataset.mapFocus) root.dataset.mapFocus = slot.dataset.mapFocus; else delete root.dataset.mapFocus;
    root.querySelector(".live-map-controls")?.replaceWith(slot.querySelector(".live-map-controls"));
    record.compact = root.dataset.mapCompact === "true";
    record.place = JSON.parse(root.dataset.mapPlace || "{}");
    const html = document.documentElement, holder = root.parentElement;
    // 전체 지도 → 카드로 접힐 때: 전환 동안에는 지도를 큰 크기 그대로 카드 자리 가운데에 두고(창만 줄어든다),
    // 카메라는 그 가운데 카드 크기 영역에 카드 구도가 오도록 함께 흐른다. 전환이 끝나면 카드 크기로 되돌린다 — 중심이 같아 그림이 그대로다
    const carry = record.compact && wasFull && html.dataset.journeyTransition && holder && big.w > holder.clientWidth;
    const box = carry ? { w: holder.clientWidth, h: holder.clientHeight } : null;
    if (carry) {
      holder.classList.add("map-carrying");
      Object.assign(root.style, { position: "absolute", width: big.w + "px", height: big.h + "px", left: (box.w - big.w) / 2 + "px", top: (box.h - big.h) / 2 + "px" });
      const style = slot.getAttribute("style") || "";
      const watch = new MutationObserver(() => { if (!html.dataset.journeyTransition) release(); });
      const timer = setTimeout(() => release(), 1500);
      const release = () => { watch.disconnect(); clearTimeout(timer); holder.classList.remove("map-carrying"); root.setAttribute("style", style); map.resize(); };
      watch.observe(html, { attributes: true, attributeFilter: ["data-journey-transition"] });
    }
    map.resize();
    if (record.compact) compactLabels(record);
    const toP = routeNow(record.place).t, fromP = record.shownProgress ?? toP;
    const leaving = map.getSource("sero-route-proposed")?.serialize?.().data;
    updateRoutes(record);
    if (leaving && !map.getLayer("sero-route-proposed")) fadeRoute(record, leaving);
    selectedMarker(record, record.lib);
    map.jumpTo(from);
    frameRoute(record, { animate: true, duration: 900, bearing: BEARING, pitch: 0, box });   // v221: 방향은 늘 같게 — 화면을 옮겨도 돌지 않는다
    if (toP > fromP + 0.01) travel(record, fromP, toP, 1400);
  }
  function message(record, text, error = false) {
    const box = record.root.querySelector(".live-map-message");
    if (!box) return;
    box.hidden = false;
    box.setAttribute("role", error ? "alert" : "status");
    box.textContent = plain(text);
    if (error) {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.dataset.mapRetry = "";
      retry.textContent = "다시 시도";
      retry.style.marginLeft = "16px";
      box.appendChild(retry);
    }
  }
  function syncControls() {
    for (const root of document.querySelectorAll(".live-map-root")) {
      const mode = modeFor(root.dataset.mapCompact === "true");
      root.dataset.mapMode = mode;
      root.querySelectorAll("[data-map-mode]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.mapMode === mode)));
    }
  }

  // 작은 지도(탑승·주행 카드): 큰 도로 이름만 작게 남기고, 세로로 눕는 라벨이 경로를 가리지 않게 한다.
  function compactLabels(record) {
    for (const id of ["highway-name-path", "highway-name-minor"]) if (record.map.getLayer(id)) record.map.setLayoutProperty(id, "visibility", "none");
    if (record.map.getLayer("highway-name-major")) {
      record.map.setLayoutProperty("highway-name-major", "text-size", 13);
      record.map.setLayoutProperty("highway-name-major", "symbol-spacing", 420);
      record.map.setPaintProperty("highway-name-major", "text-color", "#909397");
    }
  }

  /* ── 05. ROUTES / MARKERS ───────────────────────────────────── */
  function buildings(record, style) {
    return;   // v117: 건물을 그리지 않는다 (길만 남긴 지도)
    const existing = style.layers.find((layer) => layer["source-layer"] === "building" && style.sources[layer.source]?.type === "vector");
    const source = existing?.source || Object.keys(style.sources).find((key) => style.sources[key].type === "vector");
    if (!source) return;
    const before = style.layers.find((layer) => layer.type === "symbol")?.id;
    record.map.addLayer({ id: "sero-campus-buildings", type: "fill-extrusion", source, "source-layer": "building", minzoom: 13, paint: { "fill-extrusion-color": "#DCEEFF", "fill-extrusion-height": ["case", [">", ["to-number", ["get", "render_height"], 0], 0], ["to-number", ["get", "render_height"], 8], 8], "fill-extrusion-base": ["max", 0, ["to-number", ["get", "render_min_height"], 0]], "fill-extrusion-opacity": modeFor(record.compact) === "3d" ? record.compact ? 0.6 : 0.32 : 0, "fill-extrusion-opacity-transition": { duration: reduced() ? 0 : 350 }, "fill-extrusion-vertical-gradient": true } }, before);
    record.map.setLight?.({ anchor: "viewport", color: "#F0F7FF", intensity: 0.28, position: [1.5, 210, 55] });
  }
  // 여정 진행: app.js가 정한 진행률(0~1)만큼 지난 구간과 남은 구간으로 나눈다. 지도 미리보기(여정 변경)도 같은 차 위치를 쓴다
  const progressNow = () => Math.min(1, Math.max(0, Number(window.seroJourneyProgress?.()) || 0));
  const segLen = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]);
  function splitAt(coords, t) {
    const total = coords.slice(1).reduce((sum, p, i) => sum + segLen(coords[i], p), 0);
    let left = total * t;
    for (let i = 1; i < coords.length; i++) {
      const d = segLen(coords[i - 1], coords[i]);
      if (left <= d || i === coords.length - 1) {
        const k = d ? Math.min(1, left / d) : 0, a = coords[i - 1], b = coords[i];
        const point = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        return { point, ahead: b, done: [...coords.slice(0, i), point], rest: [point, ...coords.slice(i)] };
      }
      left -= d;
    }
    return { point: coords[0], ahead: coords[1], done: [coords[0]], rest: coords };
  }
  // v418: 주행 중 목적지·경유지가 바뀌면(QA에서 찾은 버그 — 바꾼 뒤 지도의 차가 출발지로 돌아가고 경로가 끊겨 보였다)
  //   지나온 길 + 바뀐 순간 차 자리부터의 새 경로를 한 경로로 잇고, 차 점은 그 자리에서 이어 나아간다. 두 기기가 각자 같은 값으로 계산한다
  let lastDrawn = null, journeyChange = null;
  const routeLength = (c) => c.slice(1).reduce((sum, p, i) => sum + segLen(c[i], p), 0);
  function routeNow(place = {}) {
    const key = place.currentRouteKey, base = geoJSON(window.seroMapRoutes?.current)?.geometry.coordinates || routeData(key)?.geometry?.coordinates || [], p = progressNow();
    const phase = typeof journeyPhase !== "undefined" ? journeyPhase : "";
    if (phase === "verify" || phase === "boarding") journeyChange = null;
    else if (lastDrawn && key && lastDrawn.key !== key && base.length > 1 && lastDrawn.coords.length > 1 && lastDrawn.t > 0) {
      const cut = splitAt(lastDrawn.coords, Math.min(lastDrawn.t, 0.999)), coords = [...cut.done, ...trimFrom(base, cut.point).slice(1)];
      journeyChange = { key, coords, f0: routeLength(cut.done) / Math.max(1e-9, routeLength(coords)), pAt: p };
    }
    let coords = base, t = p;
    if (journeyChange && journeyChange.key === key) { coords = journeyChange.coords; t = journeyChange.f0 + Math.max(0, p - journeyChange.pAt) * (1 - journeyChange.f0) / Math.max(0.02, 1 - journeyChange.pAt); }
    t = Math.min(1, Math.max(0, t));
    if (base.length > 1 && key) lastDrawn = { key, coords, t };
    return { coords, t };
  }
  // 바뀔 경로는 차 위치에서 가장 가까운 점부터 그린다 (출발점부터 겹쳐 그리지 않게)
  function trimFrom(coords, point) {
    let best = 0, bestD = Infinity;
    coords.forEach((p, i) => { const d = segLen(p, point); if (d < bestD) { bestD = d; best = i; } });
    return [point, ...coords.slice(best + 1)];
  }
  function geoJSON(value) {
    const geometry = value?.type === "Feature" ? value.geometry : value;
    if (geometry?.type !== "LineString" || !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2 || !geometry.coordinates.every(lngLat)) return null;
    return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: geometry.coordinates.map(lngLat) } };
  }
  function updateRoutes(record) {
    if (!record.ready) return;
    const different = record.place.proposedRouteKey !== record.place.currentRouteKey;
    const routes = window.seroMapRoutes || { current: routeData(record.place.currentRouteKey), proposed: different ? routeData(record.place.proposedRouteKey) : null };
    record.routeSignature = record.place.currentRouteKey + "|" + (different ? record.place.proposedRouteKey : "");
    record.root.dataset.currentRoute = record.place.currentRouteKey || "unavailable";
    record.root.dataset.proposedRoute = different && record.place.selected ? record.place.proposedRouteKey || "unavailable" : "";
    record.routeCoordinates = [];
    const now = routeNow(record.place), t = now.t, currentData = now.coords.length > 1 ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: now.coords } } : geoJSON(routes.current), cut = currentData && t > 0 ? splitAt(currentData.geometry.coordinates, t) : null;
    record.shownProgress = t;
    for (const kind of ["done", "current", "proposed"]) {
      const id = "sero-route-" + kind;
      let data = kind === "proposed" && (!record.place.selected || record.root.dataset.mapPreview !== "true") ? null : geoJSON(routes[kind === "done" ? "current" : kind]);
      if (record.map.getLayer(id)) record.map.removeLayer(id);
      if (record.map.getLayer(id + "-casing")) record.map.removeLayer(id + "-casing");
      if (record.map.getLayer(id + "-walk")) record.map.removeLayer(id + "-walk");
      if (record.map.getSource(id + "-walk")) record.map.removeSource(id + "-walk");
      if (record.map.getSource(id)) record.map.removeSource(id);
      if (kind === "done") data = cut ? { ...data, geometry: { type: "LineString", coordinates: cut.done } } : null;
      else if (cut && data && kind === "current") data = t >= 1 ? null : { ...data, geometry: { type: "LineString", coordinates: cut.rest } };
      else if (cut && data && kind === "proposed") data = { ...data, geometry: { type: "LineString", coordinates: trimFrom(data.geometry.coordinates, cut.point) } };
      if (kind === "done" && data) {
        // 지난 구간: 옅은 파랑 (지나온 길)
        record.routeCoordinates.push(...data.geometry.coordinates);
        record.map.addSource(id, { type: "geojson", data });
        record.map.addLayer({ id, type: "line", source: id, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#B8DCFF", "line-width": record.compact ? 6 : 8 } });
        continue;
      }
      if (!data) continue;
      record.routeCoordinates.push(...data.geometry.coordinates);
      record.map.addSource(id, { type: "geojson", data });
      // 바뀌기 전 경로(여정 변경 미리보기)는 회색 가는 선, 갈 길은 은은하게 빛나는 굵은 파랑
      const old = kind === "current" && record.place.selected && different && record.root.dataset.mapPreview === "true", w = record.compact ? 6 : 8;
      if (!old) record.map.addLayer({ id: id + "-casing", type: "line", source: id, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#087CFF", "line-width": w * 3, "line-blur": w * 1.6, "line-opacity": 0.22 } });
      record.map.addLayer({ id, type: "line", source: id, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": old ? "#AFB2B5" : (typeof journeyPhase !== "undefined" && journeyPhase === "boarding" ? "#4DA2FF" : "#087CFF"), "line-width": old ? w * 0.6 : w, "line-offset": old ? -8 : 0 } });
      // v117: 도로가 끝나는 곳에서 목적지 점까지 걸어가는 몇 걸음은 점선으로 잇는다 (경로 끝과 목적지가 떨어져 보이지 않게)
      const dest = kind === "proposed" ? record.place.coordinates : record.place.currentCoordinates, last = data.geometry.coordinates.at(-1);
      if (!old && dest && last && segLen(last, dest) > 2e-5) {
        record.map.addSource(id + "-walk", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [last, dest] } } });
        record.map.addLayer({ id: id + "-walk", type: "line", source: id + "-walk", layout: { "line-cap": "round" }, paint: { "line-color": "#087CFF", "line-width": record.compact ? 2.5 : 3, "line-dasharray": [0.1, 2.2], "line-opacity": 0.9 } });
      }
    }
  }
  window.setSeroMapRoutes = function(routes) {
    window.seroMapRoutes = routes || {};
    for (const record of records) {
      updateRoutes(record);
      if (record.ready) selectedMarker(record, record.lib);
    }
  };
  function orientOrigin(record, t = routeNow(record.place).t) {
    const element = record.root.querySelector('[data-map-point="origin"]'), arrow = element?.querySelector(".origin-pointer");
    if (!arrow || !record.map) return;
    const route = routeNow(record.place).coords;
    const cut = route.length > 1 && t > 0 ? splitAt(route, t) : null;
    const first = cut ? cut.point : route[0], next = cut ? cut.rest.find((p) => Math.hypot(p[0] - first[0], p[1] - first[1]) > 3e-5) || cut.ahead : route.find((p) => first && Math.hypot(p[0] - first[0], p[1] - first[1]) > 3e-5);
    if (!first || !next) return;
    const a = record.map.project(first), b = record.map.project(next), angle = Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI;
    arrow.setAttribute("transform", `rotate(${angle} 24 24)`);
    element.dataset.projectedHeading = angle.toFixed(2);
  }
  function clearMarkers(record) {
    for (const marker of record.markers || []) marker.remove();
    record.markers = [];
    record.marker = null;
    record.popup?.remove();
    record.popup = null;
  }
  function selectedMarker(record, lib) {
    clearMarkers(record);
    const place = record.place;
    const externalOrigin = geoJSON(window.seroMapRoutes?.current)?.geometry.coordinates[0];
    const origin = lngLat(externalOrigin) || lngLat(routeData(place.currentRouteKey)?.geometry?.coordinates?.[0]) || lngLat(place.originCoordinates);
    const current = lngLat(place.currentCoordinates);
    const selected = place.selected && place.id !== place.currentId && lngLat(place.coordinates);
    const now = routeNow(place), route = now.coords;
    const t = now.t, cut = route.length > 1 && t > 0 ? splitAt(route, t) : null;
    record.shownT = t;   // v385: 지금 그린 진행 위치(아래 따라가기가 이어서 움직인다)
    const start = cut ? route[0] : null;
    const first = cut ? cut.point : route[0], next = cut ? cut.rest.find((p) => Math.hypot(p[0] - first[0], p[1] - first[1]) > 3e-5) || cut.ahead : route.find((p) => first && Math.hypot(p[0] - first[0], p[1] - first[1]) > 3e-5);
    const heading = first && next ? (Math.atan2(Math.sin((next[0] - first[0]) * Math.PI / 180) * Math.cos(next[1] * Math.PI / 180), Math.cos(first[1] * Math.PI / 180) * Math.sin(next[1] * Math.PI / 180) - Math.sin(first[1] * Math.PI / 180) * Math.cos(next[1] * Math.PI / 180) * Math.cos((next[0] - first[0]) * Math.PI / 180)) * 180 / Math.PI + 360) % 360 : 0;
    const pickup = record.root.dataset.mapFocus === "pickup";   // v358: 휴대폰 승객 확인 — 승객과 차가 같은 자리에 겹친 확대 지도
    const point = (kind, coordinates, name, svg, labelText = "") => {
      const element = document.createElement("div"), size = kind === "origin" ? 60 : 28;   // v405: 지도 점 바깥 지름 통일. v410: 큰 지도(목적지 변경)도 한 단계 줄여 모든 지도 20.5px(사용자)
      element.className = "live-map-" + kind + "-marker";
      element.dataset.mapPoint = kind;
      if (kind === "origin") element.dataset.heading = heading.toFixed(2);
      element.dataset.lng = coordinates[0];
      element.dataset.lat = coordinates[1];
      element.setAttribute("role", "img");
      element.setAttribute("aria-label", (kind === "origin" ? "현재 위치 · " : kind === "start" ? "출발 · " : kind === "current" ? "현재 목적지 · " : kind === "stop" ? "경유지 · " : "선택한 장소 · ") + name);
      element.style.cssText = `position:absolute;width:${size}px;height:${size}px;`;
      element.innerHTML = svg;
      element.querySelector("svg")?.setAttribute("width", size);
      element.querySelector("svg")?.setAttribute("height", size);
      if (labelText && (!record.compact || kind === "origin" && (boarding() || pickup) || kind === "current" && boarding() && !pickup)) {   // v385: 출발 전 작은 지도의 도착지에도 "목적지" 이름표   // v305: 출발 전 작은 지도에도 지금 있는 곳을 적는다 (v358: 탑승 지점 확대에도)
        const text = document.createElement("span");
        text.className = kind === "origin" ? "map-origin-label" : "map-destination-label";
        if (Array.isArray(labelText)) text.append(...labelText.map((part) => Object.assign(document.createElement("span"), { textContent: part })));   // 나눠 적은 이름표는 CSS gap으로 띄운다
        else text.textContent = labelText;
        text.setAttribute("aria-hidden", "true");
        element.appendChild(text);
      }
      const marker = new lib.Marker({ element, anchor: "center", rotation: 0, rotationAlignment: "viewport", pitchAlignment: "viewport" }).setLngLat(coordinates).addTo(record.map);
      record.markers.push(marker);
      return marker;
    };
    // 출발점: 지난 구간의 시작을 작은 회색 점으로
    if (start) point("start", start, place.originName || "출발", '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><circle cx="14" cy="14" r="8.5" fill="#FFFFFF" stroke="#AFB2B5" stroke-width="3.5"/></svg>');
    if (origin && t < 1) point("origin", cut ? cut.point : origin, t > 0 ? "현재 위치" : place.originName || "현재 위치", '<svg viewBox="-14 -14 76 76" fill="none" aria-hidden="true" class="origin-puck"><defs><radialGradient id="origin-beam" cx="24" cy="24" r="36" gradientUnits="userSpaceOnUse"><stop offset=".2" stop-color="#087CFF" stop-opacity=".6"/><stop offset="1" stop-color="#087CFF" stop-opacity="0"/></radialGradient></defs><g class="origin-pointer"><path d="M24 24 7.1 -7.8A36 36 0 0 1 40.9 -7.8Z" fill="url(#origin-beam)"/></g><circle class="origin-halo" cx="24" cy="24" r="17" fill="currentColor" fill-opacity=".14"/><circle cx="24" cy="24" r="13" fill="#FFFFFF"/><circle class="origin-dot" cx="24" cy="24" r="9.5" fill="currentColor"/></svg>', boarding() || pickup ? ["현재", "인덕원역7번출구"] : "현재 위치");
    orientOrigin(record);
    if (pickup && origin) {
      // 차는 경로가 시작하는 방향(도로 위)으로 승객 점에서 14m 앞 — 위에서 본 차가 승객 점과 반쯤 겹친다. 지도와 함께 돈다
      const h = Number.isFinite(heading) ? heading : 0, r = h * Math.PI / 180, at = cut ? cut.point : origin;
      const spot = [at[0] + 14 * Math.sin(r) / (111320 * Math.cos(at[1] * Math.PI / 180)), at[1] + 14 * Math.cos(r) / 111320];
      const el = document.createElement("div");
      el.className = "live-map-car-marker"; el.dataset.mapPoint = "car"; el.setAttribute("role", "img"); el.setAttribute("aria-label", "예약한 SERO 차량 · 지금 함께 있는 곳");
      el.innerHTML = '<svg viewBox="0 0 30 52" width="34" height="59" fill="none" aria-hidden="true"><rect x="2" y="1.5" width="26" height="49" rx="10" fill="#FFFFFF" stroke="#15181B" stroke-width="1.6"/><path d="M6.5 15.5Q15 11 23.5 15.5L22 22Q15 19.6 8 22Z" fill="#2E3236"/><rect x="8" y="23.5" width="14" height="13" rx="3" fill="#E9ECEF"/><path d="M8 39Q15 37.4 22 39L23 44.5Q15 47 7 44.5Z" fill="#2E3236"/><rect x="5" y="3.2" width="6" height="2.2" rx="1.1" fill="#087CFF"/><rect x="19" y="3.2" width="6" height="2.2" rx="1.1" fill="#087CFF"/></svg>';
      record.markers.push(new lib.Marker({ element: el, anchor: "center", rotation: h, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat(spot).addTo(record.map));
    }
    // v402: 점 통일 — 지점(목적지·선택한 곳)은 흰 바탕 + 링(가운데 점 없음). 출발은 같은 모양의 회색 링
    const destinationSymbol = (color) => '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><circle cx="14" cy="14" r="8.5" fill="#FFFFFF" stroke="' + color + '" stroke-width="3.5"/></svg>';
    if (current) {
      const pointColor = place.selected && place.id !== place.currentId && place.coordinates ? "#AFB2B5" : "#087CFF";   // v410: 바뀌기 전 목적지는 출발점과 같은 회색 링
      point("current", current, place.currentName || "현재 목적지", destinationSymbol(pointColor), ["목적지", place.currentName || "현재 목적지"]);   // v412: 모든 지도 이름표에 구분어
    }
    // v418: 경유지가 있으면 경유지 자리도 점으로(QA — 경로만 꺾이고 어디에 들르는지 안 보였다). 큰 지도에선 "경유지 ○○" 이름표
    const stopId = typeof trip !== "undefined" ? trip.stopoverId : null, stopAt = stopId && typeof destinations !== "undefined" ? lngLat(destinations[stopId]?.lngLat) : null;
    if (stopAt && stopId !== place.currentId) point("stop", stopAt, destinations[stopId].name, destinationSymbol("#087CFF"), ["경유지", destinations[stopId].name]);
    if (!place.coordinates) {
      record.root.dataset.mapPlaceMissing = "true";
      return;
    }
    if (selected) record.marker = point("selected", selected, place.name, destinationSymbol("#087CFF"), [typeof editMode !== "undefined" && editMode === "stopover" ? "경유지" : "변경", place.name]);
  }
  // v377: 휴대폰은 주행 중(출발 뒤) 지도가 지금 차 위치를 따라간다 — 경로 전체 맞춤은 좁은 지도에서 실패해 출발 화면(탑승 지점 확대)의 카메라가 남아
  //   차가 화면 밖에 있었다(사용자: 출발 위치에 고정). 차 점을 시트 위 보이는 영역 가운데에, 앞길이 보이는 확대(15.8)로
  const FOLLOW_ZOOM = 15.8;
  function following(record) {
    return window.SERO_DEVICE === "phone" && !boarding() && !record.root.dataset.mapFocus && record.root.dataset.mapPreview !== "true" && typeof journeyPhase !== "undefined" && ["moving", "waiting"].includes(journeyPhase);
  }
  function followCar(record, { animate = true, duration = 900 } = {}) {
    const map = record.map, marker = (record.markers || []).find((m) => m.getElement().dataset.mapPoint === "origin");
    if (!map || !marker || !following(record)) return false;
    const h = map.getCanvas().clientHeight, at = marker.getLngLat();
    const target = { center: [at.lng, at.lat], zoom: FOLLOW_ZOOM, bearing: map.getBearing(), pitch: map.getPitch(), padding: 0, offset: [0, ((96 + h - 28) / 2) - h / 2] };
    if (animate && !reduced()) map.easeTo({ ...target, duration, easing: (t) => 1 - Math.pow(1 - t, 3) }); else map.jumpTo(target);
    record.root.dataset.mapFramed = "true";
    return true;
  }
  setInterval(() => { for (const record of records) if (record.ready && record.root.isConnected && !record.map?.isMoving() && !record.travelAt) followCar(record, { duration: 800 }); }, 1500);
  // v385: 진행 막대가 나아가면 지도의 차 점과 지난/남은 구간도 같이 나아간다(1.2초에 걸쳐). 데모 시계가 처음으로 돌아가면 바로 옮긴다
  setInterval(() => {
    for (const record of records) {
      if (!record.ready || !record.root.isConnected || record.travelAt != null || record.shownT == null) continue;
      const t = routeNow(record.place).t, last = record.shownT;
      if (Math.abs(t - last) < 1e-4) continue;
      record.shownT = t;
      travel(record, last, t, t > last ? 1200 : 1);
    }
  }, 500);
  function frameRoute(record, { animate = false, pitch, bearing, duration = 900, box = null } = {}) {
    const map = record.map;
    if (followCar(record, { animate, duration })) return;
    if (record.root.dataset.mapFocus === "pickup") {
      const o = lngLat(record.place.originCoordinates) || record.routeCoordinates?.[0];
      if (!map || !o) return;
      const w = map.getCanvas().clientWidth, hgt = map.getCanvas().clientHeight;
      map.jumpTo({ center: o, zoom: 17.4, bearing: BEARING, pitch: 0, padding: 0 });
      const p = map.project(o); map.panBy([p.x - w / 2, p.y - (96 + hgt - 28) / 2], { duration: 0 });   // 위 상태 표시줄(96)과 시트에 덮이는 아래(28)를 뺀 가운데
      record.root.dataset.mapFramed = "true";
      return;
    }
    if (!map || !record.routeCoordinates?.length) return;
    const coords = [...record.routeCoordinates, ...[record.place.originCoordinates, record.place.currentCoordinates, record.place.coordinates].filter(lngLat)];
    const width = map.getCanvas().clientWidth, height = map.getCanvas().clientHeight;
    if (!width || !height) return;
    // box: 지도가 잠시 카드보다 크게 놓인 동안(접히는 전환), 가운데 카드 크기 영역에 맞춘다
    const ox = box ? (width - box.w) / 2 : 0, oy = box ? (height - box.h) / 2 : 0;
    const phone = window.SERO_DEVICE === "phone", labeled = boarding() || !record.compact;   // 이름표가 뜨는 지도(탑승 확인·목적지 변경)
    // v412: 이름표는 점 위 가운데(사용자) — 양옆은 이름표 반 폭(차 128·휴대폰 104), 위는 이름표 높이만큼 비워 경로를 그 안에 맞춘다(지도가 한 단계 멀어진다)
    const side = labeled ? phone ? 104 : 128 : phone ? 64 : 48, lift = labeled ? 72 : 0;
    const area = !box && phone ? { left: side, right: width - (labeled ? side : 56), top: 118, bottom: height - (record.root.dataset.mapPreview === "true" ? 72 : 104) } : box ? { left: ox + 48, right: ox + box.w - 48, top: oy + 56, bottom: oy + box.h - 56 } : record.compact || width < 900 ? { left: side, right: width - (labeled ? side : 48), top: Math.max(lift, Math.min(56, height * 0.22)), bottom: height - Math.min(56, height * 0.22) } :   // 좁은 지도(휴대폰)는 오른쪽 패널 자리를 비우지 않는다
       { left: 100, right: width - 700, top: 130, bottom: height - 130 };
    if (area.right <= area.left || area.bottom <= area.top) return;
    const center = map.getCenter(), before = { center: [center.lng, center.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: 0 };
    map.stop();
    map.jumpTo({ padding: 0, ...pitch === void 0 ? {} : { pitch }, ...bearing === void 0 ? {} : { bearing } });
    for (let i = 0; i < 10; i++) {
      const points = coords.map((p) => map.project(p));
      const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const ratio = Math.min((area.right - area.left) / Math.max(1, maxX - minX), (area.bottom - area.top) / Math.max(1, maxY - minY));
      if (ratio < 0.99 || ratio > 1.12) map.jumpTo({ zoom: Math.min(record.compact ? 15.7 : 16.8, map.getZoom() + Math.log2(ratio) * 0.8) });
      const next = coords.map((p) => map.project(p));
      const dx = (Math.min(...next.map((p) => p.x)) + Math.max(...next.map((p) => p.x))) / 2 - (area.left + area.right) / 2;
      const dy = (Math.min(...next.map((p) => p.y)) + Math.max(...next.map((p) => p.y))) / 2 - (area.top + area.bottom) / 2;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && ratio >= 0.99 && ratio <= 1.12) break;
      map.panBy([dx, dy], { duration: 0 });
    }
    const fittedCenter = map.getCenter(), target = { center: [fittedCenter.lng, fittedCenter.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: 0 };
    record.root.dataset.mapFramed = "true";
    record.root.dataset.mapZoom = target.zoom.toFixed(3);
    if (animate && !reduced()) {
      map.jumpTo(before);
      map.easeTo({ ...target, duration, easing: (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 });   // 화면 전환 창과 같은 결(천천히 출발해 천천히 멈춤)
    } else storeCamera(record);
  }
  async function mount(root) {
    const record = { root, compact: root.dataset.mapCompact === "true", map: null, ready: false, place: JSON.parse(root.dataset.mapPlace || "{}") };
    records.add(record);
    try {
      const [lib, rawStyle] = await Promise.all([mapLibrary(), mapStyle(), routeCache()]);
      if (!root.isConnected) {
        records.delete(record);
        return;
      }
      record.lib = lib;
      const style = seroMapStyle(rawStyle);
      const camera = cameras[record.compact ? "compact" : "full"] || { center: CAMPUS, zoom: record.compact ? 15.2 : 16.8 };
      record.map = new lib.Map({ container: root.querySelector(".live-map-canvas"), style, center: camera.center, zoom: camera.zoom, bearing: modeFor(record.compact) === "3d" ? camera.bearing || -25 : BEARING, pitch: modeFor(record.compact) === "3d" ? 55 : 0, maxPitch: 70, attributionControl: false, canvasContextAttributes: { antialias: false, alpha: true }, localIdeographFontFamily: "Pretendard, sans-serif" });
      record.map.addControl(new lib.AttributionControl({ compact: false }), "bottom-right");   // 목적지 문구와 겹치지 않게 오른쪽 아래
      record.map.jumpTo({ padding: 0 });
      record.map.on("moveend", () => storeCamera(record));
      record.map.on("move", () => orientOrigin(record, record.travelAt ?? routeNow(record.place).t));
      record.map.on("resize", () => { if (!record.map.isMoving()) record.map.jumpTo({ padding: 0 }); });   // v206: 카메라가 흐르는 중(화면 전환)이면 끊지 않는다
      record.map.on("error", (event) => {
        record.lastError = event.error;
      });
      record.timeout = setTimeout(() => {
        if (!record.ready && root.isConnected) message(record, "지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.", true);
      }, 18e3);
      record.map.once("load", () => {
        if (!root.isConnected) {
          removeRecord(record);
          return;
        }
        record.ready = true;
        clearTimeout(record.timeout);
        try {
          buildings(record, style);
          if (record.compact) compactLabels(record);
          selectedMarker(record, lib);
          updateRoutes(record);
          frameRoute(record, { bearing: BEARING });
          root.querySelector(".live-map-message").hidden = true;
          root.dataset.mapReady = "true";
          record.map.once("idle", () => {
            if (root.isConnected) root.dataset.mapTilesReady = "true";
          });
          if (!record.place.coordinates) message(record, "선택한 장소의 위치를 아직 확인하지 못했어요.");
          record.map.resize();
        } catch (error) {
          record.lastError = error;
          message(record, "지도 정보를 표시하지 못했어요. 다시 시도해 주세요.", true);
        }
      });
      record.resize = new ResizeObserver(() => record.map?.resize());
      record.resize.observe(root);
    } catch (error) {
      record.lastError = error;
      if (root.isConnected) message(record, "지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.", true);
    }
  }

  /* ── 06. PUBLIC HOOKS ───────────────────────────────────────── */
  window.refreshSeroMapPlaces = function() {
    cleanup();
    for (const root of document.querySelectorAll(".live-map-root")) {
      const place = placeSnapshot(root.dataset.mapPreview === "true");
      root.dataset.mapPlace = JSON.stringify(place);
      const record = [...records].find((item) => item.root === root);
      if (!record) continue;
      record.place = place;
      if (record.ready) {
        delete root.dataset.mapPlaceMissing;
        selectedMarker(record, record.lib);
        updateRoutes(record);
        if (root.dataset.mapReady === "true") {
          root.querySelector(".live-map-message").hidden = true;
          if (!place.coordinates) message(record, "선택한 장소의 위치를 아직 확인하지 못했어요.");
        }
      }
    }
  };
  window.mountSeroMaps = function() {
    const parked = [...records].filter((record) => !record.root.isConnected && record.ready && record.map);
    for (const slot of document.querySelectorAll(".live-map-root")) {
      if ([...records].some((record) => record.root === slot) || !parked.length) continue;
      try { adopt(parked.pop(), slot); } catch (error) { console.warn("지도를 옮겨 꽂지 못했다", error); }
    }
    cleanup();
    syncControls();
    for (const root of document.querySelectorAll(".live-map-root")) if (![...records].some((record) => record.root === root)) mount(root);
  };

  /* ── 07. UI EVENT LISTENERS ───────────────────────────────── */
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-map-mode],[data-map-recenter],[data-map-retry]");
    if (!button) return;
    const root = button.closest(".live-map-root");
    if (!root) return;
    event.preventDefault();
    event.stopPropagation();
    if (button.hasAttribute("data-map-retry")) {
      const record2 = [...records].find((item) => item.root === root);
      if (record2) removeRecord(record2);
      root.querySelector(".live-map-canvas").replaceChildren();
      const temporary = { root };
      message(temporary, "지도를 다시 불러오고 있어요.");
      mount(root);
      return;
    }
    if (button.dataset.mapMode) {
      const compact = root.dataset.mapCompact === "true", mode = button.dataset.mapMode === "2d" ? "2d" : "3d";
      mapModes[compact ? "compact" : "full"] = mode;
      syncControls();
      for (const record2 of records) if (record2.map && record2.compact === compact) {
        if (record2.map.getLayer("sero-campus-buildings")) record2.map.setPaintProperty("sero-campus-buildings", "fill-extrusion-opacity", mode === "3d" ? 0.6 : 0);
        frameRoute(record2, { animate: true, pitch: mode === "3d" ? 55 : 0, bearing: mode === "3d" ? -25 : BEARING });
      }
      return;
    }
    const record = [...records].find((item) => item.root === root);
    if (record?.map) {
      // v375: 내 위치 버튼 = 지금 차가 있는 곳(경로를 진행률에서 자른 점). 예전엔 출발 좌표(originCoordinates)를 먼저 써서 출발지가 확대됐다(사용자)
      const { coords: route, t } = routeNow(record.place), here = route.length > 1 ? (t > 0 ? splitAt(route, Math.min(t, 1)).point : route[0]) : null;
      const marker = record.root.querySelector("[data-map-point=origin]");
      const origin = lngLat(here) || lngLat(marker ? [Number(marker.dataset.lng), Number(marker.dataset.lat)] : null) || lngLat(record.place.originCoordinates);
      if (origin) {
        record.map.stop();
        record.map.easeTo({ center: origin, zoom: 17.2, pitch: record.map.getPitch(), bearing: record.map.getBearing(), padding: 0, offset: record.compact ? [0, 0] : [-320, 0], duration: reduced() ? 0 : 900 });
        record.root.dataset.mapFocus = "origin";
      }
    }
  });
  const detachObserver = new MutationObserver(cleanup);
  detachObserver.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("pagehide", () => {
    for (const record of [...records]) removeRecord(record);
    detachObserver.disconnect();
  });
})();
