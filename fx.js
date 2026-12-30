/* Shared by every project on sloth-zip.github.io: emerald and cream theme, liquid background, tap splash.
   Pages with light and dark themes get emerald as a cream theme. Dark-only pages get a deep emerald one. */
(function () {
  var root = document.documentElement;
  var toggle, hasLight, sheet = null;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var read = function () { try { return localStorage.getItem("theme"); } catch (e) { return null; } };
  var write = function (v) { try { localStorage.setItem("theme", v); } catch (e) {} };

  // ---- recolouring: purples, pinks and blues become emerald, gold and cream ----
  function toHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo, h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    }
    return [h * 60, s, l];
  }
  function toRgb(h, s, l) {
    var a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map(function (n) { var k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
  }
  function swap(r, g, b) {
    var c = toHsl(r, g, b), h = c[0], s = c[1], l = c[2];
    if (s < 0.06 || h < 180 || h > 350) return null;
    if (l > 0.86) return toRgb(42, 0.62, Math.min(l, 0.945));
    if (h >= 300) return toRgb(38, 0.68, Math.min(Math.max(l, 0.3), 0.62));
    if (l < 0.25) return toRgb(160, Math.min(s, 0.6), l);
    return toRgb(155, Math.min(Math.max(s, 0.55), 0.8), l * (l < 0.8 ? 0.82 : 0.9));
  }
  // Future: violets and blues become electric cyan, pinks become magenta, dark surfaces become deep navy.
  function neon(r, g, b) {
    var c = toHsl(r, g, b), h = c[0], s = c[1], l = c[2];
    if (s < 0.06 || h < 180 || h > 350) return null;
    if (l < 0.18) return toRgb(225, Math.max(s, 0.55), l * 0.8);
    if (h >= 290) return toRgb(315, 1, Math.min(Math.max(l, 0.5), 0.74));
    return toRgb(188, 1, l > 0.86 ? l : Math.min(Math.max(l, 0.45), 0.72));
  }
  // Noir: black, white and silver, with pinks turned a deep red.
  function mono(r, g, b) {
    var c = toHsl(r, g, b), h = c[0], s = c[1], l = c[2];
    if (s < 0.06) return null;
    if ((h >= 290 || h < 20) && l < 0.85) return toRgb(355, 0.72, Math.min(Math.max(l, 0.42), 0.6));
    return toRgb(0, 0, l);
  }
  function recolour(css, map) {
    return css.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?![-\w])/g, function (all, x) {
      if (x.length === 3) x = x.replace(/./g, "$&$&");
      var n = map(parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4), 16));
      return n ? "rgb(" + n.join(", ") + ")" : all;
    }).replace(/(rgba?)\(\s*(\d+),\s*(\d+),\s*(\d+)([^)]*)\)/g, function (all, fn, r, g, b, rest) {
      var n = map(+r, +g, +b);
      return n ? fn + "(" + n.join(", ") + rest + ")" : all;
    });
  }

  var DEEP = ':root[data-theme="emerald"] { --bg: #062018; --ink: #f7efd9; --mute: #b7c8b6; --line: rgba(247, 239, 217, 0.17); --blue: #0f8a5f; --blue-hi: #e9c46a; --violet: #d4a93f; --fill: rgba(247, 239, 217, 0.12); --raised: #2f6b53; --card: #0b2b20; }' +
    ':root[data-theme="emerald"] body { background-image: radial-gradient(ellipse 80% 40% at 50% -5%, rgba(16, 185, 129, 0.24), transparent 70%); }' +
    ':root[data-theme="emerald"] body::before { background: radial-gradient(ellipse 80% 50% at 50% -10%, rgba(16, 185, 129, 0.22), transparent 70%), var(--bg); }';

  var NEON = ':root[data-theme="future"] { --bg: #030712; --ink: #e6fbff; --mute: #8fb6c9; --line: rgba(57, 230, 255, 0.28); --blue: #0891b2; --blue-hi: #39e6ff; --violet: #ff3dcb; --fill: rgba(57, 230, 255, 0.12); --raised: #155e75; --card: #07111f; }' +
    ':root[data-theme="future"] body { background-image: radial-gradient(ellipse 80% 40% at 50% -5%, rgba(57, 230, 255, 0.22), transparent 70%); }' +
    ':root[data-theme="future"] body::before { background: radial-gradient(ellipse 80% 50% at 50% -10%, rgba(57, 230, 255, 0.2), transparent 70%), var(--bg); }';

  function skinCss(name) {
    if (!hasLight && name !== "noir") return name === "future" ? NEON : DEEP;
    var css = "";
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      var node = s.ownerNode;
      if (s.disabled || !node || node.id === "fx-skin" || node.id === "fx-base" || (s.href && /future\.css/.test(s.href))) return; // never recolour our own extras
      try { Array.prototype.forEach.call(s.cssRules, function (r) { css += r.cssText + "\n"; }); } catch (e) {} // other sites' fonts can't be read
    });
    if (name === "emerald") return recolour(css, swap);
    return recolour(css.replace(/data-theme="dark"/g, 'data-theme="' + name + '"'), name === "noir" ? mono : neon);
  }

  var isSkin = function (name) { return name === "emerald" || name === "future" || name === "noir"; };
  var skin = null; // the skin being worn, if any

  function drop() {
    if (sheet) { sheet.remove(); sheet = null; }
    skin = null;
  }

  // Emerald starts from the page's light look, Future from its dark one.
  function wear(name) {
    var saved = read();
    drop();
    var base = name === "emerald" ? "light" : "dark";
    if (hasLight) {
      if (isSkin(root.dataset.theme)) root.dataset.theme = root.dataset.was || "light";
      if ((root.dataset.theme === "dark") !== (base === "dark") && toggle) toggle.click();
    }
    var css = skinCss(name);
    root.dataset.was = hasLight ? base : "";
    sheet = document.createElement("style");
    sheet.id = "fx-skin";
    sheet.textContent = css;
    document.head.appendChild(sheet);
    skin = name;
    root.dataset.theme = name;
    // Pressing the page's button above saved its own value, so put the visitor's choice back.
    try { if (saved === null) localStorage.removeItem("theme"); else localStorage.setItem("theme", saved); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = name === "noir" ? "#050505" : name === "future" ? "#030712" : hasLight ? "#f7efd9" : "#062018";
    mark();
    window.dispatchEvent(new Event("themechange"));
  }

  function choose(name) {
    write(name);
    if (isSkin(name)) return wear(name);
    var had = skin;
    drop();
    if (!hasLight) { delete root.dataset.theme; mark(); return window.dispatchEvent(new Event("themechange")); }
    if (had) root.dataset.theme = root.dataset.was || "light"; // the page's own theme is underneath
    if ((root.dataset.theme === "dark") !== (name === "dark") && toggle) toggle.click();
    write(name);
    mark();
  }

  function mark() {
    var now = skin || (!hasLight || root.dataset.theme === "dark" ? "dark" : "light");
    Array.prototype.forEach.call(document.querySelectorAll(".fx-dots button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.t === now)); });
  }

  var BASE = [
    ".fx-liquid { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }",
    ".fx-liquid i { position: absolute; }",
    ".fx-liquid i:nth-child(1) { left: -14vmax; top: -12vmax; width: 46vmax; background: radial-gradient(circle, #7a4dff, transparent 70%); }",
    ".fx-liquid i:nth-child(2) { right: -12vmax; top: 20vh; height: 38vmax; background: radial-gradient(circle, #ff4fa3, transparent 70%); }",
    ".fx-liquid i:nth-child(3) { left: 22vw; bottom: -18vmax; width: 44vmax; background: radial-gradient(circle, #4f7dff, transparent 70%); }",
    ".liquid i:not(.follow), .fx-liquid i { border-radius: 42% 58% 55% 45%; filter: blur(60px); opacity: 0.4; }",
    ".liquid i:nth-child(1), .fx-liquid i:nth-child(1) { height: 34vmax; animation: fx1 17s ease-in-out infinite alternate; }",
    ".liquid i:nth-child(2), .fx-liquid i:nth-child(2) { width: 30vmax; animation: fx2 21s ease-in-out infinite alternate; }",
    ".liquid i:nth-child(3), .fx-liquid i:nth-child(3) { height: 32vmax; animation: fx3 25s ease-in-out infinite alternate; }",
    "@keyframes fx1 { 50% { transform: translate3d(14vw, 26vh, 0) rotate(110deg) scale(1.25, 0.85); } to { transform: translate3d(34vw, 8vh, 0) rotate(220deg) scale(0.95, 1.2); } }",
    "@keyframes fx2 { 50% { transform: translate3d(-30vw, 6vh, 0) rotate(-95deg) scale(0.85, 1.3); } to { transform: translate3d(-16vw, 38vh, 0) rotate(-200deg) scale(1.2, 0.9); } }",
    "@keyframes fx3 { 50% { transform: translate3d(-24vw, -30vh, 0) rotate(130deg) scale(1.3, 0.9); } to { transform: translate3d(22vw, -16vh, 0) rotate(250deg) scale(0.9, 1.15); } }",
    "@media (max-width: 640px) { .liquid i:not(.follow), .fx-liquid i { filter: blur(44px); } }",
    ".fx-splash { position: fixed; z-index: 2147483000; width: 130px; height: 130px; margin: -65px 0 0 -65px; pointer-events: none; border-radius: 42% 58% 55% 45%; background: radial-gradient(circle, rgba(139, 92, 246, 0.55), rgba(255, 79, 163, 0.28) 45%, transparent 70%); animation: fx-splash 0.75s ease-out forwards; }",
    ":root[data-theme=\"emerald\"] .fx-splash { background: radial-gradient(circle, rgba(16, 185, 129, 0.55), rgba(233, 196, 106, 0.35) 45%, transparent 70%); }",
    "@keyframes fx-splash { from { transform: scale(0.2) rotate(0); opacity: 1; } to { transform: scale(2.3) rotate(140deg); opacity: 0; } }",
    ".fx-dots { position: fixed; left: max(10px, env(safe-area-inset-left, 0px)); bottom: calc(10px + env(safe-area-inset-bottom, 0px)); z-index: 60; display: flex; gap: 2px; padding: 4px; border-radius: 999px; border: 1px solid rgba(128, 128, 128, 0.35); background: rgba(128, 128, 128, 0.18); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }",
    ".fx-dots button { all: unset; box-sizing: border-box; width: 26px; height: 26px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; }",
    ".fx-dots:not(.open) button:not([aria-pressed=\"true\"]) { display: none; }",
    ".fx-dots button[aria-pressed=\"true\"] { border-color: #888; box-shadow: 0 0 0 2px #fff inset; }",
    ".fx-dots button:focus-visible { outline: 3px solid #888; }",
    "div.fx-dots button[data-t=\"light\"] { background: linear-gradient(135deg, #f5f1ff 45%, #7a4dff 55%); }",
    "div.fx-dots button[data-t=\"dark\"] { background: linear-gradient(135deg, #07040d 45%, #8b5cf6 55%); }",
    "div.fx-dots button[data-t=\"emerald\"] { background: linear-gradient(135deg, #f7efd9 45%, #0f8a5f 55%); }",
    "body { padding-bottom: max(52px, env(safe-area-inset-bottom, 0px)); }",
    ".fx-dots.top { left: auto; bottom: auto; right: max(8px, env(safe-area-inset-right, 0px)); top: calc(5px + env(safe-area-inset-top, 0px)); padding: 3px; }",
    ".fx-dots.top button { width: 22px; height: 22px; }",
    ":root[data-theme=\"emerald\"] .fx-liquid i:nth-child(1) { background: radial-gradient(circle, #10b981, transparent 70%); }",
    ":root[data-theme=\"emerald\"] .fx-liquid i:nth-child(2) { background: radial-gradient(circle, #e9c46a, transparent 70%); }",
    ":root[data-theme=\"emerald\"] .fx-liquid i:nth-child(3) { background: radial-gradient(circle, #0b5d42, transparent 70%); }",
    "div.fx-dots button[data-t=\"future\"] { background: linear-gradient(135deg, #39e6ff 45%, #ff3dcb 55%); }",
    ":root[data-theme=\"future\"] .fx-liquid i:nth-child(1) { background: radial-gradient(circle, #06b6d4, transparent 70%); }",
    ":root[data-theme=\"future\"] .fx-liquid i:nth-child(2) { background: radial-gradient(circle, #ff3dcb, transparent 70%); }",
    ":root[data-theme=\"future\"] .fx-liquid i:nth-child(3) { background: radial-gradient(circle, #2563eb, transparent 70%); }",
    ":root[data-theme=\"future\"] .fx-splash { background: radial-gradient(circle, rgba(57, 230, 255, 0.6), rgba(255, 61, 203, 0.35) 45%, transparent 70%); }",
    "div.fx-dots button[data-t=\"noir\"] { background: linear-gradient(135deg, #f2f2f2 30%, #0a0a0a 50%, #0a0a0a 72%, #a3121f 74%); }",
    ":root[data-theme=\"noir\"] :is(.liquid, .fx-liquid, .blobs) i { filter: blur(60px) grayscale(1); opacity: 0.22; }",
    ":root[data-theme=\"noir\"] .cover { filter: grayscale(1) contrast(1.15); }",
    ":root[data-theme=\"noir\"] .cover:not(.photo) { filter: none; background-image: radial-gradient(circle at 85% 15%, rgba(163, 18, 31, 0.65), transparent 60%), repeating-linear-gradient(115deg, transparent 0 22px, rgba(255, 255, 255, 0.05) 22px 23px), linear-gradient(135deg, #222, #0a0a0a) !important; }",
    ":root[data-theme=\"noir\"] img:not(article img) { filter: grayscale(1) contrast(1.08); }",
    ":root[data-theme=\"noir\"] .fx-splash { background: radial-gradient(circle, rgba(255, 255, 255, 0.5), rgba(163, 18, 31, 0.35) 45%, transparent 70%); }",
    "@media (prefers-reduced-motion: reduce) { .liquid i, .fx-liquid i { animation: none !important; } }"
  ].join("\n");

  // Only the current colour shows. Tapping it opens the rest.
  function fold(box) {
    var set = function (open) { box.classList.toggle("open", open); };
    box.addEventListener("click", function (e) {
      if (!e.target.closest("button")) return;
      if (!box.classList.contains("open")) { e.stopImmediatePropagation(); e.preventDefault(); set(true); } else set(false);
    }, true);
    document.addEventListener("click", function (e) { if (!box.contains(e.target)) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") set(false); });
  }

  function start() {
    toggle = document.getElementById("themebtn") || document.getElementById("theme");
    hasLight = !!toggle;
    var extra = document.createElement("link");
    extra.rel = "stylesheet";
    extra.href = "/future.css";
    document.head.appendChild(extra);
    var topo = document.createElement("script");
    topo.src = "/topo.js";
    var motion = document.createElement("script");
    motion.src = "/motion.js";
    document.head.appendChild(motion);
    document.head.appendChild(topo);
    var style = document.createElement("style");
    style.id = "fx-base";
    style.textContent = BASE;
    document.head.appendChild(style);

    if (!document.querySelector(".liquid, .blobs")) {
      var lq = document.createElement("div");
      lq.className = "fx-liquid";
      lq.setAttribute("aria-hidden", "true");
      lq.innerHTML = "<i></i><i></i><i></i>";
      document.body.insertBefore(lq, document.body.firstChild);
    }

    var dots = document.createElement("div");
    dots.className = hasLight ? "fx-dots" : "fx-dots top"; // dark pages have tool bars along the bottom
    dots.setAttribute("role", "group");
    dots.setAttribute("aria-label", "Colour theme");
    (hasLight ? [["noir", "Noir"], ["future", "Future"], ["light", "Violet light"], ["dark", "Midnight"], ["emerald", "Emerald and cream"]] : [["noir", "Noir"], ["future", "Future"], ["dark", "Midnight"], ["emerald", "Deep emerald"]]).forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.dataset.t = t[0];
      b.title = t[1];
      b.setAttribute("aria-label", t[1] + " theme");
      b.addEventListener("click", function () { choose(t[0]); });
      dots.appendChild(b);
    });
    document.body.appendChild(dots);
    fold(dots);
    // The page's own light/dark button takes us out of emerald.
    new MutationObserver(function () {
      if (skin && root.dataset.theme !== skin) drop();
      mark();
    }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    try { if (!localStorage.getItem("theme.noir")) { localStorage.removeItem("theme"); localStorage.setItem("theme.noir", "1"); } } catch (e) {}
    var first = read() || "noir"; // new visitors see the Noir theme
    if (isSkin(first)) wear(first); else mark();

    // A splash wherever you tap empty space.
    var down = null;
    if (!still) {
      window.addEventListener("pointerdown", function (e) { down = { x: e.clientX, y: e.clientY }; }, { passive: true });
      window.addEventListener("pointerup", function (e) {
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
        if (e.target.closest && e.target.closest("a, button, input, textarea, select, label, summary, canvas, video")) return;
        if (document.querySelectorAll(".fx-splash").length > 4) return;
        var s = document.createElement("i");
        s.className = "fx-splash";
        s.style.left = e.clientX + "px";
        s.style.top = e.clientY + "px";
        s.addEventListener("animationend", function () { s.remove(); });
        document.body.appendChild(s);
      }, { passive: true });
    }
  }

  // Wait until every stylesheet has arrived, so they can all be recoloured.
  if (document.readyState === "complete") start(); else window.addEventListener("load", start);
})();
