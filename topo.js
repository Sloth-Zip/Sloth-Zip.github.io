// Living contour lines behind every page. The pointer raises a small hill; a tap sends a ripple.
(function () {
  if (window.__topo) return;
  window.__topo = true;
  var root = document.documentElement;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  canvas.id = "topo";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none;margin:0;padding:0;max-width:none;max-height:none;aspect-ratio:auto;border:0;border-radius:0;box-shadow:none;background:transparent;cursor:auto;touch-action:auto";
  var CELL = 11, LEVELS = 11, w, h, cols, rows, field;
  var mouse = { x: -999, y: -999, lift: 0 }, ripples = [];
  var INK = {
    noir: ["255,255,255", "214,40,57"], future: ["57,230,255", "255,61,203"], dark: ["196,166,255", "255,79,163"],
    light: ["106,63,208", "217,42,130"], emerald: ["15,122,85", "184,134,11"]
  };

  // Smooth noise from a small table of random heights.
  var table = [], seed = 7;
  for (var i = 0; i < 4096; i++) { seed = (seed * 16807) % 2147483647; table.push(seed / 2147483647); }
  function at(x, y) { return table[((x & 63) + (y & 63) * 64)]; }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi;
    a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    var top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * a;
    var low = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * a;
    return top + (low - top) * b;
  }

  function size() {
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    cols = Math.ceil(w / CELL) + 1; rows = Math.ceil(h / CELL) + 1;
    field = new Float32Array(cols * rows);
  }

  function draw(t) {
    var drift = t * 0.000035, scroll = window.scrollY * 0.0007, x, y, i;
    for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) {
      var px = x * CELL, py = y * CELL;
      var v = noise(px / 260 + drift, py / 260 + scroll) * 0.72 + noise(px / 110 - drift * 1.7, py / 110 + drift + scroll * 2) * 0.28;
      if (mouse.lift > 0.01) { var dx = px - mouse.x, dy = py - mouse.y; v += mouse.lift * 0.22 * Math.exp(-(dx * dx + dy * dy) / 16000); }
      for (i = 0; i < ripples.length; i++) {
        var r = ripples[i], age = (t - r.t) / 1400, d = Math.hypot(px - r.x, py - r.y) - age * 420;
        v += 0.1 * (1 - age) * Math.exp(-d * d / 2400);
      }
      field[x + y * cols] = v;
    }
    g.clearRect(0, 0, w, h);
    var ink = INK[root.dataset.theme] || INK.noir;
    for (var l = 1; l < LEVELS; l++) {
      var level = l / LEVELS, main = l % 4 === 0, red = l === 7;
      g.beginPath();
      for (y = 0; y < rows - 1; y++) for (x = 0; x < cols - 1; x++) {
        var k = x + y * cols, a = field[k] - level, b = field[k + 1] - level, c = field[k + cols + 1] - level, d2 = field[k + cols] - level;
        var p = [];
        if (a > 0 !== b > 0) p.push((x + a / (a - b)) * CELL, y * CELL);
        if (b > 0 !== c > 0) p.push((x + 1) * CELL, (y + b / (b - c)) * CELL);
        if (d2 > 0 !== c > 0) p.push((x + d2 / (d2 - c)) * CELL, (y + 1) * CELL);
        if (a > 0 !== d2 > 0) p.push(x * CELL, (y + a / (a - d2)) * CELL);
        for (i = 0; i + 3 < p.length; i += 4) { g.moveTo(p[i], p[i + 1]); g.lineTo(p[i + 2], p[i + 3]); }
      }
      g.lineWidth = main || red ? 1.3 : 0.8;
      g.strokeStyle = "rgba(" + (red ? ink[1] : ink[0]) + "," + (red ? 0.42 : main ? 0.2 : 0.1) + ")";
      g.stroke();
    }
  }

  var last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden || t - last < 30) return; // about 30 frames a second: smooth without straining phones
    last = t;
    mouse.lift += (mouse.target - mouse.lift) * 0.12 || 0;
    ripples = ripples.filter(function (r) { return t - r.t < 1400; });
    draw(t);
  }

  function start() {
    document.body.insertBefore(canvas, document.body.firstChild);
    size();
    window.addEventListener("resize", function () { size(); if (still) draw(0); });
    window.addEventListener("themechange", function () { if (still) draw(0); });
    if (still) return draw(0);
    mouse.target = 0;
    window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.target = 1; }, { passive: true });
    window.addEventListener("pointerdown", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; if (ripples.length < 3) ripples.push({ x: e.clientX, y: e.clientY, t: performance.now() }); }, { passive: true });
    document.addEventListener("pointerleave", function () { mouse.target = 0; });
    window.addEventListener("pointerup", function (e) { if (e.pointerType === "touch") mouse.target = 0; }, { passive: true });
    requestAnimationFrame(frame);
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
