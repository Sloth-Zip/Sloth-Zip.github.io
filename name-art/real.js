/* Realistic 3D versions of the shapes (lit surfaces, not letters), plus zoom for both looks. */
(function () {
  var art = document.getElementById("art"), fig = art.parentNode, note = document.getElementById("status");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var letters = true, real = false, ready = false, name = "Rose", dist = 9, yaw = 0, pitch = 0.5, spin = true;
  var view, renderer, scene, camera, holder, flap = [], onScreen = true;

  var css = document.createElement("style");
  css.textContent = "#real{display:block;width:100%;max-width:min(46rem,max(20rem,82vh));margin:0 auto;aspect-ratio:1;border-radius:28px;border:1px solid var(--line);box-shadow:0 30px 80px rgba(0,0,0,.6);background:radial-gradient(circle at 50% 42%,#2a2a30,#050506 72%);touch-action:none;cursor:grab}#art{touch-action:none}.looks{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px}.looks button{min-width:44px}.looks button[aria-pressed=true]{background:#fff;color:#000}";
  document.head.appendChild(css);
  var bar = document.createElement("div"); bar.className = "looks";
  function btn(text, label, fn) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = text;
    if (label) b.setAttribute("aria-label", label);
    b.onclick = fn; bar.appendChild(b); return b;
  }
  var bArt = btn("Scramble art", "", function () { look(false); }), bText = btn("Word sculpture", "", function () { letters = true; look(true); }), bReal = btn("Plain", "", function () { letters = false; look(true); });
  btn("\u2212", "Zoom out", function () { zoomBy(1 / 1.3); });
  btn("+", "Zoom in", function () { zoomBy(1.3); });
  btn("Reset", "Reset the view", function () { dist = 9; zoom = 1; yaw = 0; pitch = 0.5; spin = true; apply(); });
  fig.insertBefore(bar, note);

  function apply() { if (calmNow()) draw(0); }
  function calmNow() { return still && ready && real; }
  function zoomBy(f) {
    if (real) dist = Math.max(2.5, Math.min(14, dist / f));
    else { zoom = Math.max(0.6, Math.min(3, zoom * f)); if (still) paint(); }
    apply();
  }

  // One finger turns, two fingers or the wheel zoom.
  function gestures(el, turn) {
    var pts = new Map(), gap = 0;
    el.addEventListener("pointerdown", function (e) { pts.set(e.pointerId, e); gap = 0; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener("pointermove", function (e) {
      var old = pts.get(e.pointerId); if (!old) return;
      pts.set(e.pointerId, e);
      if (pts.size === 2) {
        var p = Array.from(pts.values()), d = Math.hypot(p[0].clientX - p[1].clientX, p[0].clientY - p[1].clientY);
        if (gap) zoomBy(d / gap);
        gap = d; drag = null; // a pinch must not scatter the letters
      } else if (turn) turn(e.clientX - old.clientX, e.clientY - old.clientY);
    });
    ["pointerup", "pointercancel"].forEach(function (t) { el.addEventListener(t, function (e) { pts.delete(e.pointerId); gap = 0; }); });
    el.addEventListener("wheel", function (e) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  }
  gestures(art, null);

  var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  var col = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
  // A curved surface from a function of (u along, v across), coloured vertex by vertex.
  function surface(fn, colour, nu, nv, rough) {
    var pos = [], cols = [], uvs = [], index = [];
    var len = fn(0, 0).distanceTo(fn(0.5, 0)) + fn(0.5, 0).distanceTo(fn(1, 0)), wide = fn(0.6, -1).distanceTo(fn(0.6, 0)) + fn(0.6, 0).distanceTo(fn(0.6, 1));
    for (var i = 0; i <= nu; i++) for (var j = 0; j <= nv; j++) {
      var u = i / nu, v = j / nv * 2 - 1, p = fn(u, v), c = colour(u, v);
      pos.push(p.x, p.y, p.z); cols.push(c.r, c.g, c.b); uvs.push(v * wide / 2 / TILE, u * len / TILE);
    }
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) { var a = i * (nv + 1) + j, b = a + nv + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: rough || 0.62, metalness: 0 }));
  }
  function blend(a, b) { var x = col(a), y = col(b); return function (t) { return x.clone().lerp(y, Math.max(0, Math.min(1, t))); }; }
  function stem(g) {
    var path = new THREE.CatmullRomCurve3([V(0, -0.1, 0), V(0.12, -1.2, 0), V(-0.05, -2.4, 0.05), V(0, -3.4, 0)]);
    var green = new THREE.MeshStandardMaterial({ color: col("#2f6b32"), roughness: 0.75 });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.09, 12), green));
    var leaf = blend("#1f5a28", "#5fae48");
    [[-1.5, 1, 0.4], [-2.3, -1, -0.5]].forEach(function (l) {
      var m = surface(function (u, v) {
        var w = Math.sin(Math.PI * Math.pow(u, 0.8)) * 0.48 * (1 + 0.05 * Math.sin(u * 60) * Math.abs(v));
        return V(u * 1.5, Math.sin(u * 2.4) * 0.3 + Math.abs(v) * w * 0.35, v * w);
      }, function (u, v) { return leaf(Math.abs(v) < 0.08 ? 1 : u * 0.5 + Math.abs(Math.sin(u * 24 - Math.abs(v) * 5)) * 0.2); }, 40, 12, 0.55);
      m.position.set(0.03, l[0], 0); m.rotation.y = l[2] + (l[1] < 0 ? Math.PI : 0); g.add(m);
    });
  }
  function petal(o) { // reach outwards, rise, width, how far the lip curls back, start angle, colour
    return surface(function (u, v) {
      var w = o.w * Math.pow(Math.sin(Math.PI / 2 * Math.min(1, u * 1.25 + 0.04)), 0.7) * (1 - 0.35 * Math.pow(u, 5));
      var lip = Math.pow(Math.max(0, u - 0.62) / 0.38, 2) * o.curl;
      var r = 0.06 + o.reach * Math.sin(u * Math.PI * (0.5 + (o.shut || 0))) + lip * 0.45 - v * v * 0.04;
      var y = o.rise * (1 - Math.cos(u * Math.PI / 2)) - lip * 0.3 - Math.pow(v, 4) * u * u * 0.22 + Math.sin(v * 9 + o.a * 5) * 0.015 * u;
      var a = o.a + v * w;
      return V(Math.cos(a) * r, y, Math.sin(a) * r);
    }, o.colour, 22, 18, 0.58);
  }
  var TILE = 1.6;
  function words() { // the name in every script, or whatever was typed
    var typed = document.getElementById("name").value.split(",").map(function (t) { return t.trim().slice(0, 30); }).filter(Boolean);
    return typed.length ? typed.slice(0, 12) : NAMES;
  }
  function wordTexture(word) {
    var c = document.createElement("canvas"); c.width = 256; c.height = 96;
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = '800 66px -apple-system, "Noto Sans", "Segoe UI", sans-serif'; x.fillText(word, 128, 50, 250);
    var t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
  }
  // Rebuild every surface out of small separate words; only a dark shadow of the surface stays behind them.
  function print(group) {
    var list = words(), textures = list.map(wordTexture), targets = [];
    group.traverse(function (o) {
      if (o.isMesh && !o.isInstancedMesh && !o.material.flatShading && o.scale.x === 1 && o.scale.y === 1) targets.push(o);
    });
    var a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), n = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), p = V(0, 0, 0), e = V(0, 0, 0);
    var seed = 5, rand = function () { return (seed = seed * 16807 % 2147483647) / 2147483647; };
    var all = targets.map(function (o) {
      var g = o.geometry, pos = g.attributes.position, idx = g.index, tris = [], area = 0;
      for (var i = 0, total = idx ? idx.count : pos.count; i < total; i += 3) {
        var t = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
        a.fromBufferAttribute(pos, t[0]); b.fromBufferAttribute(pos, t[1]); c.fromBufferAttribute(pos, t[2]);
        area += e.subVectors(b, a).cross(p.subVectors(c, a)).length() / 2;
        tris.push({ t: t, upto: area });
      }
      return { o: o, tris: tris, area: area * (g.attributes.color ? 2 : 1) }; // petals and leaves have two faces
    });
    var sum = all.reduce(function (s, m) { return s + m.area; }, 0) || 1;
    var total = Math.min(6500, Math.max(1800, sum / 0.014)), size = Math.min(1.25, Math.max(0.75, Math.sqrt(sum / total / 0.014)));
    var quad = new THREE.PlaneGeometry(0.3 * size, 0.112 * size);
    all.forEach(function (m) {
      var o = m.o, g = o.geometry, pos = g.attributes.position, uv = g.attributes.uv, colours = g.attributes.color, mat = o.material, pixels = null;
      if (mat.map && mat.map.image) pixels = mat.map.image.getContext("2d").getImageData(0, 0, mat.map.image.width, mat.map.image.height);
      var mirrored = o.parent && o.parent.scale.x < 0, buckets = list.map(function () { return []; });
      for (var k = 0, count = Math.round(total * m.area / sum); k < count; k++) {
        var want = rand() * m.tris[m.tris.length - 1].upto, lo = 0, hi = m.tris.length - 1;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (m.tris[mid].upto < want) lo = mid + 1; else hi = mid; }
        var t = m.tris[lo].t, r = Math.sqrt(rand()), s2 = rand(), w = [1 - r, r * (1 - s2), r * s2];
        a.fromBufferAttribute(pos, t[0]); b.fromBufferAttribute(pos, t[1]); c.fromBufferAttribute(pos, t[2]);
        n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
        if (colours && k % 2) n.negate();
        p.set(0, 0, 0).addScaledVector(a, w[0]).addScaledVector(b, w[1]).addScaledVector(c, w[2]).addScaledVector(n, 0.012 + rand() * 0.02);
        var col = mat.color.clone();
        if (colours) col.setRGB(0, 1, 2).setRGB(
          w[0] * colours.getX(t[0]) + w[1] * colours.getX(t[1]) + w[2] * colours.getX(t[2]),
          w[0] * colours.getY(t[0]) + w[1] * colours.getY(t[1]) + w[2] * colours.getY(t[2]),
          w[0] * colours.getZ(t[0]) + w[1] * colours.getZ(t[1]) + w[2] * colours.getZ(t[2]));
        if (pixels) {
          var u = w[0] * uv.getX(t[0]) + w[1] * uv.getX(t[1]) + w[2] * uv.getX(t[2]), v = w[0] * uv.getY(t[0]) + w[1] * uv.getY(t[1]) + w[2] * uv.getY(t[2]);
          var at = (Math.min(pixels.height - 1, Math.floor((1 - v) * pixels.height)) * pixels.width + Math.min(pixels.width - 1, Math.floor(u * pixels.width))) * 4;
          if (pixels.data[at + 3] < 128) continue;
          col.setRGB(pixels.data[at] / 255, pixels.data[at + 1] / 255, pixels.data[at + 2] / 255).convertSRGBToLinear().addScalar(0.04);
        }
        right.set(mirrored ? -1 : 1, 0, 0).addScaledVector(n, mirrored ? n.x : -n.x);
        if (right.lengthSq() < 0.04) right.set(0, 0, 1).addScaledVector(n, -n.z);
        right.normalize(); up.crossVectors(n, right);
        var mx = new THREE.Matrix4().makeBasis(right, up, n).setPosition(p);
        buckets[k % list.length].push({ m: mx, c: col.multiplyScalar(1.5 + rand() * 0.6) });
      }
      // the surface itself turns into a soft shadow behind the words
      mat.color.multiplyScalar(pixels ? 0.3 : 0.16); if (pixels) { mat.alphaTest = 0.5; }
      buckets.forEach(function (bucket, i) {
        if (!bucket.length) return;
        var words3d = new THREE.InstancedMesh(quad, new THREE.MeshStandardMaterial({ map: textures[i], alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.15 }), bucket.length);
        bucket.forEach(function (item, j) { words3d.setMatrixAt(j, item.m); words3d.setColorAt(j, item.c); });
        o.add(words3d);
      });
    });
  }
  var models = {
    Rose: function (g) {
      var deep = blend("#4d0014", "#c4083a"), edge = col("#ff5c80");
      var colour = function (u, v) { return deep(Math.pow(u, 1.3)).lerp(edge, Math.pow(u, 6) * 0.7); };
      for (var i = 0; i < 34; i++) {
        var t = i / 33;
        g.add(petal({ a: i * 2.39996, reach: 0.18 + t * t * 1.3, rise: 1.0 + t * 0.55 - t * t * 1.0, w: 1.55 - t * 0.85, curl: t * t * 0.85, shut: 0.32 * Math.pow(1 - t, 2), colour: colour }));
      }
      var green = blend("#163c1b", "#3f7a33");
      for (i = 0; i < 5; i++) g.add(petal({ a: i * 1.2566, reach: 0.8, rise: -0.3, w: 0.2, curl: 0.35, colour: function (u) { return green(u); } }));
      stem(g); g.position.y = 0.5;
    },
    Sunflower: function (g) {
      var head = new THREE.Group(), yellow = blend("#e07a00", "#ffd21f");
      for (var i = 0; i < 44; i++) {
        var row = i % 2, a = i / 44 * Math.PI * 2;
        head.add(surface(function (u, v) {
          var w = 0.19 * Math.pow(Math.sin(Math.PI * Math.min(0.98, u * 0.9 + 0.08)), 0.8), r = 0.8 + u * (1.25 - row * 0.15), t = a + v * w / r;
          return V(Math.cos(t) * r, Math.sin(u * 2.6) * 0.18 - row * 0.09 + (Math.abs(v) - 0.5) * 0.09 * (1 - u), Math.sin(t) * r);
        }, function (u, v) { return yellow(u * 1.1 - (Math.abs(Math.abs(v) - 0.45) < 0.12 ? 0.25 : 0)); }, 16, 8, 0.6));
      }
      var seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 420);
      var m = new THREE.Matrix4(), brown = blend("#1c0d03", "#8a5a14");
      for (i = 0; i < 420; i++) {
        var r = 0.042 * Math.sqrt(i), t = i * 2.39996;
        m.makeTranslation(Math.cos(t) * r, 0.2 - r * r * 0.25, Math.sin(t) * r);
        seeds.setMatrixAt(i, m); seeds.setColorAt(i, brown(Math.pow(r / 0.86, 3)));
      }
      head.add(seeds); g.add(head); stem(g); g.position.y = 0.5;
    },
    Heart: function (g) {
      var s = new THREE.Shape();
      s.moveTo(0, -1.7); s.bezierCurveTo(-0.6, -1.0, -2.1, -0.2, -2.0, 0.8); s.bezierCurveTo(-1.9, 1.9, -0.4, 1.9, 0, 0.95);
      s.bezierCurveTo(0.4, 1.9, 1.9, 1.9, 2.0, 0.8); s.bezierCurveTo(2.1, -0.2, 0.6, -1.0, 0, -1.7);
      var geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.55, bevelSize: 0.16, bevelOffset: -0.02, bevelSegments: 24, curveSegments: 64 });
      geo.center();
      g.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: col("#b3001f"), metalness: 0.35, roughness: 0.18, clearcoat: 1, envMapIntensity: 1 })));
    },
    Ring: function (g) {
      var gold = new THREE.MeshStandardMaterial({ color: col("#ffcf6b"), metalness: 1, roughness: 0.18 });
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.2, 40, 160), gold));
      for (var i = 0; i < 6; i++) {
        var a = i / 6 * Math.PI * 2, claw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.62, 10), gold);
        claw.position.set(Math.cos(a) * 0.34, 2.02, Math.sin(a) * 0.34); claw.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); g.add(claw);
      }
      var cut = [[0, -0.5], [0.5, 0], [0.3, 0.22], [0, 0.22]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      var gem = new THREE.Mesh(new THREE.LatheGeometry(cut, 12).toNonIndexed(), new THREE.MeshPhysicalMaterial({ color: col("#e8f4ff"), metalness: 0.9, roughness: 0.02, flatShading: true, envMapIntensity: 2 }));
      gem.geometry.computeVertexNormals(); gem.position.y = 2.2; g.add(gem); g.position.y = -0.3;
    },
    Butterfly: function (g) {
      var c = document.createElement("canvas"); c.width = c.height = 1024;
      var x = c.getContext("2d");
      function wing() { x.beginPath(); x.moveTo(20, 520); x.bezierCurveTo(200, 20, 820, -20, 990, 120); x.bezierCurveTo(1010, 330, 800, 500, 520, 540); x.bezierCurveTo(860, 620, 830, 930, 600, 990); x.bezierCurveTo(330, 1010, 120, 760, 20, 540); x.closePath(); }
      var f = x.createRadialGradient(40, 520, 40, 40, 520, 960); f.addColorStop(0, "#123a7a"); f.addColorStop(0.45, "#1fa8ff"); f.addColorStop(0.75, "#7b4dff"); f.addColorStop(1, "#14051f");
      wing(); x.fillStyle = f; x.fill(); x.save(); x.clip();
      x.strokeStyle = "rgba(0,0,0,.6)"; x.lineWidth = 6;
      for (var i = 0; i < 13; i++) { var t = -1.05 + i * 0.17; x.beginPath(); x.moveTo(30, 525); x.quadraticCurveTo(400, 525 + Math.sin(t) * 150, 30 + Math.cos(t) * 1150, 525 + Math.sin(t) * 800); x.stroke(); }
      x.restore(); wing(); x.lineWidth = 46; x.strokeStyle = "#0a0510"; x.stroke(); x.save(); x.clip();
      x.fillStyle = "#fff"; for (i = 0; i < 260; i++) { var u = i * 137.5 % 1024, w = i * 291.7 % 1024; if (x.isPointInStroke(u, w)) { x.beginPath(); x.arc(u, w, 5, 0, 7); x.fill(); } }
      x.restore();
      var tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
      var mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.2 });
      [1, -1].forEach(function (side) {
        var p = new THREE.PlaneGeometry(2.6, 3.1, 8, 8); p.rotateX(-Math.PI / 2); p.translate(1.3, 0, 0);
        var m = new THREE.Mesh(p, mat), half = new THREE.Group(); half.scale.x = side; half.add(m); g.add(half); flap.push(m);
      });
      var dark = new THREE.MeshStandardMaterial({ color: col("#16101a"), roughness: 0.5 });
      var body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), dark); body.scale.set(0.12, 0.14, 0.9); g.add(body);
      [1, -1].forEach(function (s) { g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, 0, -0.8), V(s * 0.2, 0.3, -1.3), V(s * 0.55, 0.35, -1.7)), 16, 0.018, 6), dark)); });
    }
  };

  function room() { // soft studio lights for the shiny things to reflect
    var c = document.createElement("canvas"); c.width = 512; c.height = 256;
    var x = c.getContext("2d"), f = x.createLinearGradient(0, 0, 0, 256);
    f.addColorStop(0, "#9aa0b4"); f.addColorStop(0.5, "#33343c"); f.addColorStop(1, "#0a0a0c"); x.fillStyle = f; x.fillRect(0, 0, 512, 256);
    x.fillStyle = "#fff"; [[40, 40, 90, 46], [230, 70, 30, 90], [380, 30, 80, 40]].forEach(function (r) { x.fillRect(r[0], r[1], r[2], r[3]); });
    var t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function boot() {
    view = document.createElement("canvas"); view.id = "real"; view.setAttribute("role", "img");
    renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    scene = new THREE.Scene(); scene.environment = room();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x221a22, 0.45));
    [[4, 6, 5, 1.1, 0xfff1e0], [-6, 2, -4, 0.8, 0x88aaff]].forEach(function (l) { var d = new THREE.DirectionalLight(l[4], l[3]); d.position.set(l[0], l[1], l[2]); scene.add(d); });
    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    fig.insertBefore(view, art);
    gestures(view, function (dx, dy) { spin = false; yaw += dx * 0.01; pitch = Math.max(-1.2, Math.min(1.5, pitch + dy * 0.008)); apply(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; }).observe(view);
    ready = true;
    if (!still) requestAnimationFrame(loop);
  }
  function make() {
    if (holder) { scene.remove(holder); holder.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); if (o.material.emissiveMap) o.material.emissiveMap.dispose(); o.material.dispose(); } }); }
    holder = new THREE.Group(); var g = new THREE.Group(); flap = [];
    models[name](g); if (letters) print(g); holder.add(g); scene.add(holder);
    view.setAttribute("aria-label", "A 3D " + name.toLowerCase() + (letters ? " built from words" : ""));
  }
  function draw(t) {
    var w = view.clientWidth; if (!w) return;
    if (view.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, w, false);
    if (spin && !still) yaw += 0.004;
    flap.forEach(function (m) { m.rotation.z = 0.35 + Math.sin(t / 260) * 0.55; });
    holder.rotation.y = yaw;
    camera.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  function loop(t) { requestAnimationFrame(loop); if (real && onScreen && !document.hidden) draw(t); }

  function look(on) {
    if (on && !ready) { try { boot(); } catch (e) { note.textContent = "3D is not available on this device, so here is the letter version."; return look(false); } }
    real = on;
    if (on) make();
    art.style.display = on ? "none" : "";
    if (view) view.style.display = on ? "" : "none";
    bArt.setAttribute("aria-pressed", String(!on)); bReal.setAttribute("aria-pressed", String(on && !letters)); bText.setAttribute("aria-pressed", String(on && letters));
    document.getElementById("modes").style.display = document.getElementById("trails").style.display = document.getElementById("fx").style.display = on ? "none" : "";
    note.textContent = on ? "Drag to turn it. Pinch, scroll or use + to zoom." : "Drag to turn it. Move over it to push letters, tap to scramble, use + to zoom.";
    if (on) draw(0);
  }
  document.querySelectorAll("#shapes button").forEach(function (b) {
    b.addEventListener("click", function () { name = b.dataset.shape; yaw = 0; if (real) look(true); });
  });
  document.getElementById("photo").addEventListener("change", function () { look(false); });
  document.getElementById("namebar").addEventListener("submit", function () { if (real) look(true); });
  document.getElementById("reset").addEventListener("click", function () { if (real) look(true); });
  addEventListener("drop", function () { look(false); });
  document.getElementById("save").addEventListener("click", function (e) {
    if (!real) return;
    e.stopImmediatePropagation(); draw(0);
    var a = document.createElement("a"); a.download = "amaan-" + name.toLowerCase() + ".png"; a.href = view.toDataURL(); a.click();
  }, true);
  look(false);
})();
