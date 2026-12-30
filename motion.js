/* Film grain over every page, plus a soft swoosh when you move between pages (mute button, bottom left). */
(function () {
  if (window.__motion) return; window.__motion = true;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches, muted = false, ac;
  try { muted = localStorage.getItem("sound") === "off"; } catch (e) {}

  var c = document.createElement("canvas"); c.width = c.height = 160;
  var g = c.getContext("2d"), img = g.createImageData(160, 160);
  for (var i = 0; i < img.data.length; i += 4) { var v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  var css = document.createElement("style");
  css.textContent =
    ".grain{position:fixed;inset:-80px;z-index:2147483000;pointer-events:none;opacity:.07;background:url(" + c.toDataURL() + ")}" +
    (still ? "" : ".grain{animation:grain .6s steps(4) infinite}@keyframes grain{25%{transform:translate(31px,-47px)}50%{transform:translate(-53px,19px)}75%{transform:translate(43px,37px)}}") +
    ".soundbtn{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(68px + env(safe-area-inset-bottom,0px));z-index:60;width:40px;height:40px;border-radius:50%;border:1px solid rgba(128,128,128,.5);background:rgba(20,20,20,.75);color:#fff;font:18px sans-serif;cursor:pointer}";
  document.head.appendChild(css);

  function swoosh() {
    var A = window.AudioContext || window.webkitAudioContext; if (muted || !A) return false;
    ac = ac || new A(); ac.resume();
    var n = Math.floor(ac.sampleRate * 0.35), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = ac.createBufferSource(), f = ac.createBiquadFilter(), vol = ac.createGain(), t = ac.currentTime;
    src.buffer = buf; f.type = "bandpass"; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.3);
    vol.gain.setValueAtTime(0.001, t); vol.gain.exponentialRampToValueAtTime(0.12, t + 0.1); vol.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    src.connect(f); f.connect(vol); vol.connect(ac.destination); src.start(t);
    return true;
  }

  function start() {
    var grain = document.createElement("div"); grain.className = "grain"; grain.setAttribute("aria-hidden", "true");
    var b = document.createElement("button"); b.type = "button"; b.className = "soundbtn";
    function paint() { b.textContent = muted ? "\uD83D\uDD07" : "\uD83D\uDD0A"; b.setAttribute("aria-label", muted ? "Turn page sound on" : "Turn page sound off"); }
    b.addEventListener("click", function () {
      muted = !muted; try { localStorage.setItem("sound", muted ? "off" : "on"); } catch (e) {}
      paint(); swoosh();
    });
    paint(); document.body.appendChild(grain); document.body.appendChild(b);
  }
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);

  addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.hasAttribute("download")) return;
    var url = new URL(a.href, location.href);
    if (!/^https?:$/.test(url.protocol) || (url.pathname === location.pathname && url.host === location.host && url.hash)) return;
    if (swoosh() && a.target !== "_blank" && url.host === location.host) {
      e.preventDefault(); setTimeout(function () { location.href = url.href; }, 220); // let the sound be heard
    }
  });
})();
