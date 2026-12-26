/* Quantum circuit simulator: a small state-vector engine.
   Qubit k is bit k of the basis index. State labels print q0 first. */
(function (root) {
  "use strict";

  var S = Math.SQRT1_2;
  var C = function (re, im) { return { re: re, im: im || 0 }; };

  /* Single-qubit gates as [[a, b], [c, d]] with complex entries. */
  var GATES = {
    H: [[C(S), C(S)], [C(S), C(-S)]],
    X: [[C(0), C(1)], [C(1), C(0)]],
    Y: [[C(0), C(0, -1)], [C(0, 1), C(0)]],
    Z: [[C(1), C(0)], [C(0), C(-1)]],
    S: [[C(1), C(0)], [C(0), C(0, 1)]],
    T: [[C(1), C(0)], [C(0), C(S, S)]]
  };

  var INFO = {
    H: "Hadamard. Turns |0> into an equal mix of |0> and |1>.",
    X: "Bit flip. Swaps |0> and |1>.",
    Y: "Flips the bit and adds a phase of i.",
    Z: "Phase flip. Leaves |0>, turns |1> into -|1>.",
    S: "Quarter turn of phase (90 degrees) on |1>.",
    T: "Eighth turn of phase (45 degrees) on |1>.",
    CNOT: "Controlled NOT. Flips the target when the control is 1.",
    CZ: "Controlled Z. Flips the sign when both qubits are 1.",
    SWAP: "Swaps the states of two qubits."
  };

  function zeroState(n) {
    var re = new Float64Array(1 << n), im = new Float64Array(1 << n);
    re[0] = 1;
    return { n: n, re: re, im: im };
  }

  function apply1(st, g, q) {
    var m = GATES[g], bit = 1 << q, size = 1 << st.n;
    for (var i = 0; i < size; i++) {
      if (i & bit) continue;
      var j = i | bit;
      var ar = st.re[i], ai = st.im[i], br = st.re[j], bi = st.im[j];
      st.re[i] = m[0][0].re * ar - m[0][0].im * ai + m[0][1].re * br - m[0][1].im * bi;
      st.im[i] = m[0][0].re * ai + m[0][0].im * ar + m[0][1].re * bi + m[0][1].im * br;
      st.re[j] = m[1][0].re * ar - m[1][0].im * ai + m[1][1].re * br - m[1][1].im * bi;
      st.im[j] = m[1][0].re * ai + m[1][0].im * ar + m[1][1].re * bi + m[1][1].im * br;
    }
  }

  function applyCNOT(st, c, t) {
    var cb = 1 << c, tb = 1 << t, size = 1 << st.n;
    for (var i = 0; i < size; i++) {
      if ((i & cb) && !(i & tb)) {
        var j = i | tb, r = st.re[i], m = st.im[i];
        st.re[i] = st.re[j]; st.im[i] = st.im[j];
        st.re[j] = r; st.im[j] = m;
      }
    }
  }

  function applyCZ(st, a, b) {
    var mask = (1 << a) | (1 << b), size = 1 << st.n;
    for (var i = 0; i < size; i++) {
      if ((i & mask) === mask) { st.re[i] = -st.re[i]; st.im[i] = -st.im[i]; }
    }
  }

  function applySWAP(st, a, b) {
    var ab = 1 << a, bb = 1 << b, size = 1 << st.n;
    for (var i = 0; i < size; i++) {
      if ((i & ab) && !(i & bb)) {
        var j = (i ^ ab) | bb, r = st.re[i], m = st.im[i];
        st.re[i] = st.re[j]; st.im[i] = st.im[j];
        st.re[j] = r; st.im[j] = m;
      }
    }
  }

  /* A circuit is an array of columns. Each column is an array of
     {g: "H", q: 0} or {g: "CNOT", q: control, t: target}. */
  function run(n, columns, upTo) {
    var st = zeroState(n);
    var limit = upTo == null ? columns.length : upTo;
    for (var c = 0; c < limit; c++) {
      var col = columns[c];
      for (var k = 0; k < col.length; k++) {
        var op = col[k];
        if (op.g === "CNOT") applyCNOT(st, op.q, op.t);
        else if (op.g === "CZ") applyCZ(st, op.q, op.t);
        else if (op.g === "SWAP") applySWAP(st, op.q, op.t);
        else apply1(st, op.g, op.q);
      }
    }
    return st;
  }

  function probabilities(st) {
    var p = new Float64Array(st.re.length);
    for (var i = 0; i < p.length; i++) p[i] = st.re[i] * st.re[i] + st.im[i] * st.im[i];
    return p;
  }

  function label(i, n) {
    var s = "";
    for (var q = 0; q < n; q++) s += (i >> q) & 1;
    return s;
  }

  /* Bloch vector of one qubit from its reduced density matrix.
     Length below 1 means the qubit is entangled with the others. */
  function bloch(st, q) {
    var bit = 1 << q, r00 = 0, r11 = 0, xr = 0, xi = 0;
    for (var i = 0; i < st.re.length; i++) {
      if (i & bit) continue;
      var j = i | bit;
      r00 += st.re[i] * st.re[i] + st.im[i] * st.im[i];
      r11 += st.re[j] * st.re[j] + st.im[j] * st.im[j];
      xr += st.re[i] * st.re[j] + st.im[i] * st.im[j];
      xi += st.im[i] * st.re[j] - st.re[i] * st.im[j];
    }
    return { x: 2 * xr, y: -2 * xi, z: r00 - r11 };
  }

  /* Sample measurements. Pass a random function for repeatable tests. */
  function sample(st, shots, rnd) {
    rnd = rnd || Math.random;
    var p = probabilities(st), counts = {}, cum = [], t = 0, i;
    for (i = 0; i < p.length; i++) { t += p[i]; cum.push(t); }
    for (var s = 0; s < shots; s++) {
      var r = rnd() * t, k = 0;
      while (k < cum.length - 1 && cum[k] < r) k++;
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }

  var PRESETS = {
    "Bell pair": { n: 2, cols: [[{ g: "H", q: 0 }], [{ g: "CNOT", q: 0, t: 1 }]],
      note: "Two qubits that always agree. Measure one and you know the other." },
    "GHZ state": { n: 3, cols: [[{ g: "H", q: 0 }], [{ g: "CNOT", q: 0, t: 1 }], [{ g: "CNOT", q: 1, t: 2 }]],
      note: "Three qubits tied together: all 0 or all 1, never a mix." },
    "Superposition": { n: 3, cols: [[{ g: "H", q: 0 }, { g: "H", q: 1 }, { g: "H", q: 2 }]],
      note: "Every one of the 8 outcomes is equally likely." },
    "Grover search": { n: 2, cols: [
      [{ g: "H", q: 0 }, { g: "H", q: 1 }],
      [{ g: "CZ", q: 0, t: 1 }],
      [{ g: "H", q: 0 }, { g: "H", q: 1 }],
      [{ g: "X", q: 0 }, { g: "X", q: 1 }],
      [{ g: "CZ", q: 0, t: 1 }],
      [{ g: "X", q: 0 }, { g: "X", q: 1 }],
      [{ g: "H", q: 0 }, { g: "H", q: 1 }]],
      note: "Finds the marked answer 11 in a single round. A classical search needs up to 4 tries." },
    "Phase kickback": { n: 2, cols: [
      [{ g: "X", q: 1 }],
      [{ g: "H", q: 0 }, { g: "H", q: 1 }],
      [{ g: "CNOT", q: 0, t: 1 }],
      [{ g: "H", q: 0 }]],
      note: "The control qubit ends up flipped, even though only the target was acted on." }
  };

  var api = { GATES: GATES, INFO: INFO, zeroState: zeroState, run: run, probabilities: probabilities,
              label: label, bloch: bloch, sample: sample, PRESETS: PRESETS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QSim = api;
})(typeof self !== "undefined" ? self : this);
