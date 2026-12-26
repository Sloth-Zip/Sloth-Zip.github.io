(function () {
  "use strict";
  var Q = window.QSim;
  var COLS = 10;
  var SINGLE = ["H", "X", "Y", "Z", "S", "T"];
  var DOUBLE = ["CNOT", "CZ", "SWAP"];
  var SYMBOL = { CNOT: "CNOT", CZ: "CZ", SWAP: "SWAP" };

  var n = 2, cols = blank(), tool = "H", pending = null, step = COLS, undoStack = [], presetName = "";

  var $ = function (id) { return document.getElementById(id); };
  var gridEl = $("grid"), statusEl = $("status"), noteEl = $("presetNote");

  function blank() { var a = []; for (var i = 0; i < COLS; i++) a.push([]); return a; }
  function clone(c) { return JSON.parse(JSON.stringify(c)); }
  function say(t) { statusEl.textContent = t; }

  /* ---------- controls ---------- */
  function buildControls() {
    var seg = $("qubitSeg");
    [1, 2, 3, 4].forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = k + (k === 1 ? " qubit" : " qubits"); b.dataset.n = k;
      b.addEventListener("click", function () { setQubits(k); });
      seg.appendChild(b);
    });

    var pal = $("palette");
    SINGLE.concat(DOUBLE).forEach(function (g) { pal.appendChild(gateButton(g, g)); });
    var er = gateButton("ERASE", "Erase");
    er.classList.add("erase");
    pal.appendChild(er);

    var pre = $("presets");
    Object.keys(Q.PRESETS).forEach(function (name) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = name; b.dataset.name = name;
      b.addEventListener("click", function () { loadPreset(name); });
      pre.appendChild(b);
    });

    $("undo").addEventListener("click", undo);
    $("clear").addEventListener("click", function () { snapshot(); cols = blank(); pending = null; presetName = ""; say("Circuit cleared."); update(); });
    $("share").addEventListener("click", copyLink);
    $("measure").addEventListener("click", measure);
    $("stepRange").addEventListener("input", function () { step = +this.value; update(true); });
  }

  function gateButton(g, text) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "gate-btn"; b.textContent = text; b.dataset.g = g;
    b.addEventListener("click", function () { selectTool(g); });
    return b;
  }

  function selectTool(g) {
    tool = g; pending = null;
    say(g === "ERASE" ? "Erase: click a gate to remove it." : (Q.INFO[g] || "") + (DOUBLE.indexOf(g) >= 0 ? " Click the first qubit, then a second one in the same column." : " Click a wire to place it."));
    update(true);
  }

  function setQubits(k) {
    snapshot();
    n = k; pending = null;
    cols = cols.map(function (col) { return col.filter(function (o) { return o.q < n && (o.t == null || o.t < n); }); });
    update();
  }

  function loadPreset(name) {
    var p = Q.PRESETS[name];
    snapshot();
    n = p.n; cols = blank(); pending = null; presetName = name; step = COLS;
    p.cols.forEach(function (c, i) { cols[i] = clone(c); });
    update();
    say("Loaded " + name + ".");
  }

  /* ---------- editing ---------- */
  function touches(o, q) { return o.q === q || o.t === q; }

  function place(col, op) {
    cols[col] = cols[col].filter(function (o) { return !touches(o, op.q) && !(op.t != null && touches(o, op.t)); });
    cols[col].push(op);
  }

  function opAt(col, q) {
    var c = cols[col];
    for (var i = 0; i < c.length; i++) if (touches(c[i], q)) return c[i];
    return null;
  }

  function cellClick(col, q) {
    var here = opAt(col, q);
    presetName = "";
    if (tool === "ERASE") {
      if (here) { snapshot(); cols[col] = cols[col].filter(function (o) { return o !== here; }); say("Removed " + here.g + "."); update(); }
      else say("Nothing to erase there.");
      return;
    }
    if (DOUBLE.indexOf(tool) >= 0) {
      if (!pending || pending.col !== col) {
        pending = { col: col, q: q };
        say("Now click a different qubit in this column for the second part of " + tool + ".");
        update(true); return;
      }
      if (pending.q === q) { pending = null; say("Cancelled."); update(true); return; }
      snapshot();
      place(col, { g: tool, q: pending.q, t: q });
      pending = null;
      say(tool + " placed.");
      update(); return;
    }
    snapshot();
    place(col, { g: tool, q: q });
    pending = null;
    say(tool + " placed on qubit " + q + ".");
    update();
  }

  function snapshot() { undoStack.push({ n: n, cols: clone(cols) }); if (undoStack.length > 60) undoStack.shift(); }
  function undo() {
    var h = undoStack.pop();
    if (!h) { say("Nothing to undo."); return; }
    n = h.n; cols = h.cols; pending = null; presetName = "";
    say("Undone."); update();
  }

  /* ---------- rendering ---------- */
  function renderGrid() {
    gridEl.style.setProperty("--cols", COLS);
    gridEl.textContent = "";
    for (var q = 0; q < n; q++) {
      var lab = document.createElement("div");
      lab.className = "qlabel"; lab.textContent = "q" + q;
      gridEl.appendChild(lab);
      for (var c = 0; c < COLS; c++) gridEl.appendChild(makeCell(c, q));
    }
  }

  function makeCell(c, q) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "cell";
    var op = opAt(c, q), d;
    if (pending && pending.col === c && pending.q === q) b.classList.add("pending");
    var names = "Qubit " + q + ", step " + (c + 1);

    // wires passing through this cell for two-qubit gates
    cols[c].forEach(function (o) {
      if (o.t == null) return;
      var lo = Math.min(o.q, o.t), hi = Math.max(o.q, o.t);
      if (q < lo || q > hi) return;
      var link = document.createElement("span");
      link.className = "link";
      link.style.top = q === lo ? "50%" : "0";
      link.style.bottom = q === hi ? "50%" : "0";
      b.appendChild(link);
    });

    if (op) {
      if (op.t == null) {
        d = document.createElement("span"); d.className = "box " + op.g; d.textContent = op.g; b.appendChild(d);
        names += ", " + op.g + " gate";
      } else {
        var isFirst = op.q === q;
        d = document.createElement("span");
        if (op.g === "SWAP") d.className = "cross";
        else if (op.g === "CZ") d.className = "dot";
        else d.className = isFirst ? "dot" : "targ";
        b.appendChild(d);
        names += ", " + op.g + (isFirst ? " control" : " target");
      }
    } else {
      d = document.createElement("span"); d.className = "box ghost"; d.textContent = DOUBLE.indexOf(tool) >= 0 || tool === "ERASE" ? "" : tool; b.appendChild(d);
      names += ", empty";
    }
    b.setAttribute("aria-label", names);
    b.addEventListener("click", function () { cellClick(c, q); });
    return b;
  }

  function renderTabs() {
    Array.prototype.forEach.call($("qubitSeg").children, function (b) { b.setAttribute("aria-pressed", String(+b.dataset.n === n)); });
    Array.prototype.forEach.call($("palette").children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.g === tool)); });
    Array.prototype.forEach.call($("presets").children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.name === presetName)); });
    noteEl.textContent = presetName ? Q.PRESETS[presetName].note : "Start from an example or place your own gates.";
  }

  function phaseColor(re, im, p) {
    var hue = (Math.atan2(im, re) * 180 / Math.PI + 360) % 360;
    return "hsl(" + hue.toFixed(0) + ", 80%, " + (p > 0.001 ? 62 : 40) + "%)";
  }

  function renderBars(st) {
    var p = Q.probabilities(st), el = $("bars");
    el.textContent = "";
    for (var i = 0; i < p.length; i++) {
      var row = document.createElement("div"); row.className = "bar";
      var l = document.createElement("span"); l.textContent = "|" + Q.label(i, n) + ">";
      var t = document.createElement("span"); t.className = "track";
      var f = document.createElement("span"); f.className = "fill";
      f.style.width = (p[i] * 100).toFixed(1) + "%"; f.style.background = phaseColor(st.re[i], st.im[i], p[i]);
      t.appendChild(f);
      var v = document.createElement("span"); v.className = "pct"; v.textContent = (p[i] * 100).toFixed(1) + "%";
      row.title = "Amplitude " + st.re[i].toFixed(3) + (st.im[i] < 0 ? " - " : " + ") + Math.abs(st.im[i]).toFixed(3) + "i";
      row.appendChild(l); row.appendChild(t); row.appendChild(v);
      el.appendChild(row);
    }
  }

  /* Bloch sphere drawn on a 2D canvas with a fixed camera. */
  var TH = -0.52, PH = 0.42;
  function project(x, y, z) {
    var x1 = x * Math.cos(TH) - y * Math.sin(TH), y1 = x * Math.sin(TH) + y * Math.cos(TH);
    return { x: x1, y: -(z * Math.cos(PH) - y1 * Math.sin(PH)), d: y1 * Math.cos(PH) + z * Math.sin(PH) };
  }

  function drawBloch(cv, b) {
    var dpr = window.devicePixelRatio || 1, W = 140;
    cv.width = W * dpr; cv.height = W * dpr;
    var g = cv.getContext("2d"); g.scale(dpr, dpr);
    var cx = W / 2, cy = W / 2, R = 52;
    var P = function (x, y, z) { var p = project(x, y, z); return [cx + p.x * R, cy + p.y * R]; };
    g.clearRect(0, 0, W, W);
    g.lineWidth = 1;
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.18)";
    g.beginPath();
    for (var a = 0; a <= 64; a++) { var t = a / 64 * 6.2832, p = P(Math.cos(t), Math.sin(t), 0); a ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
    g.stroke();
    g.beginPath();
    for (a = 0; a <= 64; a++) { t = a / 64 * 6.2832; p = P(Math.cos(t), 0, Math.sin(t)); a ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
    g.stroke();
    var axes = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, 1, 0]];
    g.strokeStyle = "rgba(255,255,255,0.28)";
    axes.forEach(function (v) { var e = P(v[0], v[1], v[2]); g.beginPath(); g.moveTo(cx, cy); g.lineTo(e[0], e[1]); g.stroke(); });
    g.fillStyle = "#a1a1a6"; g.font = "11px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    var lab = [["|0>", 0, 0, 1.28], ["|1>", 0, 0, -1.28], ["x", 1.22, 0, 0], ["y", 0, 1.22, 0]];
    lab.forEach(function (l) { var e = P(l[1], l[2], l[3]); g.fillText(l[0], e[0], e[1]); });
    var tip = P(b.x, b.y, b.z), len = Math.hypot(b.x, b.y, b.z);
    g.strokeStyle = len > 0.99 ? "#2997ff" : "#bf5af2"; g.lineWidth = 3; g.lineCap = "round";
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(tip[0], tip[1]); g.stroke();
    g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(tip[0], tip[1], 5, 0, 6.2832); g.fill();
  }

  function renderBlochs(st) {
    var el = $("blochs");
    el.textContent = "";
    for (var q = 0; q < n; q++) {
      var b = Q.bloch(st, q), len = Math.hypot(b.x, b.y, b.z);
      var w = document.createElement("div"); w.className = "bloch";
      var cv = document.createElement("canvas");
      cv.setAttribute("role", "img");
      cv.setAttribute("aria-label", "Qubit " + q + " Bloch vector x " + b.x.toFixed(2) + ", y " + b.y.toFixed(2) + ", z " + b.z.toFixed(2));
      var cap = document.createElement("span");
      cap.innerHTML = "<b>q" + q + "</b> " + (len > 0.99 ? "pure" : len < 0.01 ? "fully entangled" : "entangled");
      w.appendChild(cv); w.appendChild(cap); el.appendChild(w);
      drawBloch(cv, b);
    }
  }

  function renderHistEmpty() {
    $("hist").innerHTML = '<span class="empty">Press the button to run 1024 measurements.</span>';
  }

  function measure() {
    var st = Q.run(n, cols, step), shots = 1024, counts = Q.sample(st, shots);
    var keys = Object.keys(counts).map(Number).sort(function (a, b) { return a - b; });
    var max = Math.max.apply(null, keys.map(function (k) { return counts[k]; }));
    var el = $("hist"); el.textContent = "";
    keys.forEach(function (k) {
      var col = document.createElement("div"); col.className = "col";
      var num = document.createElement("span"); num.textContent = counts[k];
      var bar = document.createElement("div"); bar.className = "stick"; bar.style.height = Math.max(2, counts[k] / max * 90) + "px";
      var lb = document.createElement("span"); lb.textContent = Q.label(k, n);
      col.appendChild(num); col.appendChild(bar); col.appendChild(lb); el.appendChild(col);
    });
  }

  function update(keepHist) {
    var range = $("stepRange");
    if (step > COLS) step = COLS;
    range.max = COLS; range.value = step; $("stepOut").textContent = step;
    renderGrid(); renderTabs();
    var st = Q.run(n, cols, step);
    renderBars(st); renderBlochs(st);
    if (!keepHist) renderHistEmpty();
    saveHash();
  }

  /* ---------- sharing ---------- */
  function encode() {
    var last = -1;
    cols.forEach(function (c, i) { if (c.length) last = i; });
    var parts = [];
    for (var i = 0; i <= last; i++) {
      parts.push(cols[i].map(function (o) { return o.g + o.q + (o.t != null ? "." + o.t : ""); }).join("-"));
    }
    return "n=" + n + "&c=" + parts.join("_");
  }

  function decode(h) {
    var m = /n=(\d)&c=([A-Z0-9._-]*)/.exec(h);
    if (!m) return false;
    var k = +m[1];
    if (k < 1 || k > 4) return false;
    var out = blank(), ok = true;
    m[2].split("_").slice(0, COLS).forEach(function (cs, i) {
      if (!cs) return;
      cs.split("-").forEach(function (s) {
        var r = /^([A-Z]+)(\d)(?:\.(\d))?$/.exec(s);
        if (!r || (SINGLE.indexOf(r[1]) < 0 && DOUBLE.indexOf(r[1]) < 0) || +r[2] >= k || (r[3] != null && +r[3] >= k)) { ok = false; return; }
        var op = { g: r[1], q: +r[2] };
        if (r[3] != null) op.t = +r[3];
        out[i].push(op);
      });
    });
    if (!ok) return false;
    n = k; cols = out;
    return true;
  }

  function saveHash() {
    try { history.replaceState(null, "", "#" + encode()); } catch (e) { /* ignore */ }
  }

  function copyLink() {
    var url = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { say("Link copied. Anyone who opens it sees your circuit."); },
        function () { say("Copy this address from the bar to share your circuit."); });
    } else say("Copy this address from the bar to share your circuit.");
  }

  /* ---------- start ---------- */
  buildControls();
  if (!decode(location.hash.slice(1))) { var p = Q.PRESETS["Bell pair"]; n = p.n; p.cols.forEach(function (c, i) { cols[i] = clone(c); }); presetName = "Bell pair"; }
  update();
  say("H selected. Click a wire to place it.");
  window.addEventListener("hashchange", function () { if (decode(location.hash.slice(1))) { presetName = ""; update(); } });
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { update(true); }, 150); });
})();
