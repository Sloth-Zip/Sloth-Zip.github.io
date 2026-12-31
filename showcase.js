/* 3D project showcase. Turns the project grid into a rotating deck; the Grid button brings the list back. */
(function () {
  var grid = document.querySelector("#work .grid"), filters = document.querySelector("#work .filters");
  if (!grid || !filters) return;
  var cards = [].slice.call(grid.querySelectorAll(".tile")), pos = 0, on = false, startX = null, dragged = false;

  var css = document.createElement("style");
  css.textContent =
    "#work .grid.deck{display:block;position:relative;perspective:1400px;overflow:hidden;touch-action:pan-y;cursor:grab;padding:0}" +
    "#work .grid.deck .tile{position:absolute;top:clamp(70px,9vw,130px);left:50%;width:min(460px,80%);margin:0;transition:transform .7s cubic-bezier(.2,.8,.2,1),opacity .5s,filter .5s;-webkit-user-select:none;user-select:none}" +
    "#work .grid.deck .tile img{-webkit-user-drag:none}" +
    "#work .grid.deck .tile.front{box-shadow:0 30px 70px rgba(0,0,0,.45),0 0 0 1px var(--line)}" +
    "#work .grid.deck .deckname{position:absolute;top:0;left:0;right:0;text-align:center;font-family:inherit;font-weight:700;letter-spacing:-.05em;line-height:1;white-space:nowrap;color:transparent;background:linear-gradient(180deg,var(--ink) 20%,transparent 95%);-webkit-background-clip:text;background-clip:text;opacity:.5;pointer-events:none}" +
    "#work .grid.deck .deckfloor{position:absolute;left:-30%;right:-30%;bottom:-40px;height:230px;transform:rotateX(74deg);transform-origin:bottom;pointer-events:none;background:radial-gradient(closest-side,rgba(229,72,90,.28),transparent),repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px 64px),repeating-linear-gradient(0deg,var(--line) 0 1px,transparent 1px 46px);-webkit-mask:radial-gradient(closest-side,#000,transparent);mask:radial-gradient(closest-side,#000,transparent)}" +
    ".deckname,.deckfloor{display:none}#work .grid.deck>.deckname,#work .grid.deck>.deckfloor{display:block}" +
    "#work .grid.deck .tile,#work .grid.deck .tile .body{transform-style:flat}#work .grid.deck .tile .body{transform:none}" +
    "#work .grid.deck .tile.front{background-color:var(--bg);-webkit-backdrop-filter:none;backdrop-filter:none}" +
    ".deckbar{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;margin-top:14px}" +
    ".deckbar span{min-width:5ch;text-align:center;font-variant-numeric:tabular-nums}";
  document.head.appendChild(css);

  function button(text, label, fn) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "fchip"; b.textContent = text;
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", fn);
    return b;
  }
  var title = document.createElement("div"), floor = document.createElement("div"), timer = 0, touched = false;
  title.className = "deckname"; floor.className = "deckfloor";
  title.setAttribute("aria-hidden", "true"); floor.setAttribute("aria-hidden", "true");
  grid.appendChild(floor); grid.appendChild(title);

  function name(card) {
    var h = card.querySelector("h3"); if (!h) return;
    title.textContent = h.textContent;
    title.style.fontSize = "100px";
    var r = document.createRange(); r.selectNodeContents(title);
    title.style.fontSize = Math.min(150, 100 * (grid.clientWidth * 0.96) / r.getBoundingClientRect().width) + "px";
    if (title.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      title.animate([{ opacity: 0, transform: "translateY(30px)" }, { opacity: 0.5, transform: "none" }], { duration: 600, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  // Turns by itself until someone uses it, and only while it is on screen.
  function auto() {
    clearInterval(timer);
    if (touched || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer = setInterval(function () {
      var r = grid.getBoundingClientRect();
      if (on && !document.hidden && r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.4) go(pos + 1);
    }, 3500);
  }
  function stop() { touched = true; clearInterval(timer); }

  var bar = document.createElement("div"), count = document.createElement("span");
  bar.className = "deckbar";
  bar.appendChild(button("\u2190", "Previous project", function () { go(pos - 1); }));
  bar.appendChild(count);
  bar.appendChild(button("\u2192", "Next project", function () { go(pos + 1); }));
  grid.parentNode.insertBefore(bar, grid.nextSibling);
  var toggle = button("Grid view", "", function () { set(!on); });
  filters.appendChild(toggle);

  function shown() { return cards.filter(function (c) { return !c.hidden && getComputedStyle(c).display !== "none"; }); }

  function go(n) {
    var list = shown(); if (!list.length) return;
    pos = (n + list.length) % list.length;
    var tall = 0;
    cards.forEach(function (c) { c.style.height = ""; });
    list.forEach(function (c) { tall = Math.max(tall, c.offsetHeight); });
    list.forEach(function (c, i) {
      var d = i - pos, a = Math.abs(d), side = d > 0 ? 1 : d < 0 ? -1 : 0;
      c.style.transform = a ? "translateX(-50%) translateX(" + (d * 58) + "%) translateZ(" + (-a * 240) + "px) rotateY(" + (-side * 36) + "deg)" : "translateX(-50%)";
      c.style.opacity = a > 2 ? "0" : String(1 - a * 0.3);
      c.style.filter = a ? "brightness(.6)" : "none";
      c.style.zIndex = String(100 - a);
      c.style.visibility = a > 3 ? "hidden" : "visible";
      c.classList.toggle("front", !d);
      c.style.height = tall + "px";
    });
    grid.style.height = (tall + title.offsetTop + parseFloat(getComputedStyle(list[0]).top) + 70) + "px";
    name(list[pos]);
    count.textContent = (pos + 1) + " / " + list.length;
  }

  function set(v) {
    on = v;
    grid.classList.toggle("deck", on);
    bar.hidden = !on; bar.style.display = on ? "" : "none";
    toggle.textContent = on ? "Grid view" : "3D view";
    if (on) return go(pos);
    grid.style.height = "";
    cards.forEach(function (c) {
      ["height", "transform", "opacity", "filter", "zIndex", "visibility"].forEach(function (k) { c.style[k] = ""; });
      c.classList.remove("front");
    });
  }

  filters.addEventListener("click", function (e) {
    if (e.target !== toggle && on) setTimeout(function () { go(0); }, 30);
  });
  ["pointerdown", "focusin"].forEach(function (t) { grid.addEventListener(t, stop); bar.addEventListener(t, stop); });
  addEventListener("keydown", function (e) { if (/^Arrow/.test(e.key)) stop(); });
  filters.addEventListener("click", stop);
  grid.addEventListener("pointerdown", function (e) { startX = e.clientX; dragged = false; });
  addEventListener("pointerup", function (e) {
    if (startX === null || !on) { startX = null; return; }
    var dx = e.clientX - startX; startX = null;
    if (Math.abs(dx) > 40) { dragged = true; go(pos - Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / 220))); }
  });
  addEventListener("pointercancel", function () { startX = null; });
  grid.addEventListener("click", function (e) {
    if (!on) return;
    var card = e.target.closest(".tile"); if (!card) return;
    var i = shown().indexOf(card);
    if (dragged || i !== pos) { e.preventDefault(); e.stopPropagation(); if (!dragged) go(i); dragged = false; }
  }, true);
  grid.addEventListener("focusin", function (e) {
    var card = e.target.closest(".tile"); if (on && card) { grid.scrollLeft = 0; go(shown().indexOf(card)); }
  });
  addEventListener("keydown", function (e) {
    if (!on || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var r = grid.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    go(pos + (e.key === "ArrowRight" ? 1 : -1));
  });
  addEventListener("resize", function () { if (on) go(pos); });
  addEventListener("load", function () { if (on) go(pos); });
  set(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  auto();
})();
