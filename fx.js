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
  function recolour(css) {
    return css.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?![-\w])/g, function (all, x) {
      if (x.length === 3) x = x.replace(/./g, "$&$&");
      var n = swap(parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4), 16));
      return n ? "rgb(" + n.join(", ") + ")" : all;
    }).replace(/(rgba?)\(\s*(\d+),\s*(\d+),\s*(\d+)([^)]*)\)/g, function (all, fn, r, g, b, rest) {
      var n = swap(+r, +g, +b);
      return n ? fn + "(" + n.join(", ") + rest + ")" : all;
    });
  }

  var DEEP = ':root[data-theme="emerald"] { --bg: #062018; --ink: #f7efd9; --mute: #b7c8b6; --line: rgba(247, 239, 217, 0.17); --blue: #0f8a5f; --blue-hi: #e9c46a; --violet: #d4a93f; --fill: rgba(247, 239, 217, 0.12); --raised: #2f6b53; --card: #0b2b20; }' +
    ':root[data-theme="emerald"] body { background-image: radial-gradient(ellipse 80% 40% at 50% -5%, rgba(16, 185, 129, 0.24), transparent 70%); }' +
    ':root[data-theme="emerald"] body::before { background: radial-gradient(ellipse 80% 50% at 50% -10%, rgba(16, 185, 129, 0.22), transparent 70%), var(--bg); }';

  function emeraldCss() {
    if (!hasLight) return DEEP;
    var css = "";
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      var node = s.ownerNode;
      if (s.disabled || !node || node.id === "fx-emerald" || node.id === "fx-base") return; // never recolour our own picker
      try { Array.prototype.forEach.call(s.cssRules, function (r) { css += r.cssText + "\n"; }); } catch (e) {} // other sites' fonts can't be read
    });
    return recolour(css);
  }

  function wear(on) {
    if (sheet) { sheet.remove(); sheet = null; }
    if (on) {
      if (hasLight && root.dataset.theme === "dark" && toggle) toggle.click(); // start from the light look
      sheet = document.createElement("style");
      sheet.id = "fx-emerald";
      sheet.textContent = emeraldCss();
      document.head.appendChild(sheet);
      root.dataset.theme = "emerald";
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && on) meta.content = hasLight ? "#f7efd9" : "#062018";
    mark();
    window.dispatchEvent(new Event("themechange"));
  }

  function choose(name) {
    write(name);
    if (name === "emerald") return wear(true);
    var was = sheet;
    if (was) { was.remove(); sheet = null; }
    if (!hasLight) { delete root.dataset.theme; mark(); return window.dispatchEvent(new Event("themechange")); }
    if (was) root.dataset.theme = "light"; // the page's own light theme is underneath
    if ((root.dataset.theme === "dark") !== (name === "dark") && toggle) toggle.click();
    write(name);
    mark();
  }

  function mark() {
    var now = root.dataset.theme === "emerald" ? "emerald" : !hasLight ? "dark" : root.dataset.theme === "dark" ? "dark" : "light";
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
    "@media (prefers-reduced-motion: reduce) { .liquid i, .fx-liquid i { animation: none !important; } }"
  ].join("\n");

  function start() {
    toggle = document.getElementById("themebtn") || document.getElementById("theme");
    hasLight = !!toggle;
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
    (hasLight ? [["light", "Violet light"], ["dark", "Midnight"], ["emerald", "Emerald and cream"]] : [["dark", "Midnight"], ["emerald", "Deep emerald"]]).forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.dataset.t = t[0];
      b.title = t[1];
      b.setAttribute("aria-label", t[1] + " theme");
      b.addEventListener("click", function () { choose(t[0]); });
      dots.appendChild(b);
    });
    document.body.appendChild(dots);
    // The page's own light/dark button takes us out of emerald.
    new MutationObserver(function () {
      if (sheet && root.dataset.theme !== "emerald") { sheet.remove(); sheet = null; }
      mark();
    }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    if (read() === "emerald") wear(true); else mark();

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
