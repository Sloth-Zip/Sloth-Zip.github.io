const $ = (id) => document.getElementById(id);
const store = (area) => ({
  get: (k) => { try { return window[area].getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { window[area].setItem(k, v); } catch (e) {} },
  drop: (k) => { try { window[area].removeItem(k); } catch (e) {} },
});
const local = store("localStorage"), session = store("sessionStorage");

let state = { tasks: [], next: 1 };
try {
  const saved = JSON.parse(local.get("planner.tasks"));
  if (saved && Array.isArray(saved.tasks)) state = saved;
} catch (e) {}
let key = session.get("planner.key") || local.get("planner.key") || "";
let history = [];
let chatLog = [];
try { chatLog = JSON.parse(local.get("planner.chat")) || []; } catch (e) {}
let before = null; // the plan as it was before the last message, for Undo
const today = () => Planner.dayOf(new Date());
const tools = () => Planner.makeTools(state, today());
const save = () => local.set("planner.tasks", JSON.stringify(state));

function add(cls, text) {
  const el = document.createElement("div");
  el.className = cls;
  if (cls.startsWith("msg bot")) el.innerHTML = MD.toHtml(text); // MD escapes everything first
  else el.textContent = text;
  if (cls.startsWith("msg")) { chatLog = [...chatLog, [cls, text]].slice(-30); local.set("planner.chat", JSON.stringify(chatLog)); }
  $("chat").append(el);
  $("chat").scrollTop = $("chat").scrollHeight;
  return el;
}

const STEPS = {
  add_task: (r) => `Added: ${r.added.title}`,
  list_tasks: () => "Read your tasks",
  update_task: (r) => `Updated: ${r.updated.title}`,
  delete_task: (r) => `Removed: ${r.deleted.title}`,
  plan_day: (r) => `Planned ${r.date}`,
  catch_up: (r) => `Moved ${r.moved} overdue`,
  remember: (r) => `Remembered: ${r.remembered}`,
  forget: (r) => `Forgot ${r.forgotten}`,
  web_search: (r) => `Searched the web: ${r.query}`,
};
function onStep(name, result) {
  add("step", result.error || STEPS[name](result));
  for (const s of result.sources || []) {
    if (!/^https:\/\//.test(s.url)) continue;
    const a = add("step", "");
    const link = element("a", s.title || s.url);
    link.href = s.url; link.target = "_blank"; link.rel = "noopener";
    a.append(link);
  }
  save();
  render();
}

function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

let picked = today(); // the day shown in the list and timetable
const dayName = (day, opts) => new Date(day + "T12:00:00").toLocaleDateString("en-IN", opts);
const change = (name, args) => { const r = tools()[name](args); save(); render(); return r; };

function row(t) {
  const li = element("li", "", t.done ? "done" : "");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = t.done;
  box.setAttribute("aria-label", "Done: " + t.title);
  box.onchange = () => {
    change("update_task", { id: t.id, done: box.checked });
    const s = Planner.stats(state.tasks, today());
    if (box.checked && t.date === today() && s.total && s.done === s.total) celebrate();
  };
  const what = element("span", t.title, "what");
  const info = element("small");
  info.append(element("span", `#${t.id}`), ...(t.at ? [element("span", "at " + t.at)] : []), element("span", `${t.minutes} min`), element("span", t.priority, "tag " + t.priority));
  if (t.date < today()) info.append(element("span", "from " + dayName(t.date, { day: "numeric", month: "short" })));
  what.append(info);
  const button = (label, name, act) => {
    const b = element("button", label, "plain");
    b.type = "button";
    b.setAttribute("aria-label", `${name} ${t.title}`);
    b.onclick = act;
    return b;
  };
  li.append(box, what);
  if (!t.done) li.append(button("▶", "Start a focus timer for", () => startFocus(t)));
  li.append(button("✕", "Delete", () => change("delete_task", { id: t.id })));
  return li;
}

function renderStats() {
  const s = Planner.stats(state.tasks, today());
  const share = s.total ? s.done / s.total : 0;
  const around = 2 * Math.PI * 22;
  $("ring").style.strokeDasharray = around;
  $("ring").style.strokeDashoffset = around * (1 - share);
  $("ring").style.opacity = share ? 1 : 0;
  $("percent").textContent = Math.round(share * 100) + "%";
  $("count").textContent = `${s.done}/${s.total}`;
  $("left").textContent = s.minutesLeft >= 60 ? `${Math.floor(s.minutesLeft / 60)}h ${s.minutesLeft % 60}m` : s.minutesLeft + "m";
  $("streak").textContent = s.streak;
}

function renderWeek() {
  $("week").textContent = "";
  for (let i = 0; i < 7; i++) {
    const day = Planner.addDays(today(), i);
    const open = state.tasks.filter((t) => t.date === day && !t.done).length;
    const b = element("button", "", open ? "busy" : "");
    b.type = "button";
    b.setAttribute("aria-pressed", day === picked);
    b.setAttribute("aria-label", `${dayName(day, { weekday: "long", day: "numeric", month: "long" })}, ${open} open tasks`);
    b.append(element("small", dayName(day, { weekday: "short" })), element("b", String(+day.slice(8))), element("i"));
    b.onclick = () => { picked = day; render(); };
    $("week").append(b);
  }
}

function renderTimeline() {
  const { slots, did_not_fit } = tools().plan_day({ date: picked, start: $("start").value });
  const box = $("timeline");
  box.textContent = "";
  $("export").disabled = !slots.length;
  if (!slots.length) return box.append(element("p", "Nothing to schedule on this day.", "empty"));
  for (const x of slots) {
    const item = element("div", "", "slot");
    item.append(element("time", x.from), element("div", `${x.title} (until ${x.to})`));
    box.append(item);
  }
  if (did_not_fit.length) box.append(element("p", "Does not fit before midnight: " + did_not_fit.join(", "), "note"));
}

function render() {
  renderStats();
  renderWeek();
  const plan = $("plan");
  plan.textContent = "";
  const all = tools().list_tasks().tasks;
  const group = (name, list) => {
    if (!list.length) return;
    const ul = document.createElement("ul");
    ul.append(...list.map(row));
    plan.append(element("div", name, "group"), ul);
  };
  if (picked === today()) group("Overdue", all.filter((t) => !t.done && t.date < today()));
  group(picked === today() ? "Today" : dayName(picked, { weekday: "long", day: "numeric", month: "long" }), all.filter((t) => t.date === picked));
  const later = all.filter((t) => t.date > Planner.addDays(today(), 6)).length;
  if (!plan.children.length) plan.append(element("p", "Nothing here yet. Add a task or give the planner a goal.", "empty"));
  if (later) plan.append(element("p", `${later} more after this week.`, "note"));
  renderTimeline();
  const notes = state.notes || [];
  $("memory").textContent = "";
  if (!notes.length) $("memory").append(element("p", "Nothing yet. Say: remember I have college till 4pm.", "note"));
  for (const n of notes) {
    const b = element("button", n + "  \u2715", "plain");
    b.type = "button";
    b.setAttribute("aria-label", "Forget: " + n);
    b.onclick = () => { state.notes = state.notes.filter((x) => x !== n); history = []; save(); render(); };
    $("memory").append(b);
  }
}

// Focus timer. It counts from the clock, so it stays right even when the tab sleeps.
let focus = null, audio = null;
function startFocus(t) {
  clearInterval(focus && focus.timer);
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {}
  const length = Math.min(t.minutes, 25) * 60000;
  focus = { id: t.id, length, left: length, end: Date.now() + length, timer: setInterval(tick, 250) };
  $("focusname").textContent = "Focusing on: " + t.title;
  $("pause").textContent = "Pause";
  $("pause").hidden = false;
  $("focus").hidden = false;
  $("focus").scrollIntoView({ block: "nearest", behavior: "smooth" });
  tick();
}
function tick() {
  if (focus.end) focus.left = Math.max(0, focus.end - Date.now());
  const sec = Math.ceil(focus.left / 1000);
  $("clock").textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  $("fill").style.width = (1 - focus.left / focus.length) * 100 + "%";
  if (!focus.left && focus.end) {
    focus.end = null;
    clearInterval(focus.timer);
    $("pause").hidden = true;
    $("focusname").textContent = "Time is up. Take a short break.";
    beep();
  }
}
function beep() {
  if (!audio) return;
  [0, 0.25, 0.5].forEach((at) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.15;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + at);
    o.stop(audio.currentTime + at + 0.15);
  });
}
function closeFocus() { clearInterval(focus && focus.timer); focus = null; $("focus").hidden = true; }
$("pause").onclick = () => {
  if (focus.end) { tick(); focus.end = null; $("pause").textContent = "Resume"; }
  else { focus.end = Date.now() + focus.left; $("pause").textContent = "Pause"; }
};
$("stop").onclick = closeFocus;
$("finish").onclick = () => { change("update_task", { id: focus.id, done: true }); closeFocus(); celebrate(); };

function celebrate() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = $("confetti"), g = c.getContext("2d");
  c.width = innerWidth;
  c.height = innerHeight;
  const bits = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height * 0.5, v: 3 + Math.random() * 5, d: Math.random() * 6, color: ["#8b5cf6", "#ec4899", "#38bdf8", "#facc15", "#34d399"][Math.floor(Math.random() * 5)] }));
  let frames = 0;
  (function fall() {
    g.clearRect(0, 0, c.width, c.height);
    if (++frames > 170) return;
    for (const b of bits) {
      b.y += b.v;
      b.x += Math.sin((frames + b.d * 10) / 12);
      g.fillStyle = b.color;
      g.fillRect(b.x, b.y, 7, 11 * Math.abs(Math.sin(frames / 9 + b.d)) + 2);
    }
    requestAnimationFrame(fall);
  })();
}

$("quick").onsubmit = (e) => {
  e.preventDefault();
  const title = $("title").value.trim();
  if (!title) return;
  $("title").value = "";
  change("add_task", { title, date: picked });
};
$("start").onchange = renderTimeline;
$("export").onclick = () => {
  const plan = tools().plan_day({ date: picked, start: $("start").value });
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([Planner.toCalendar(plan, stamp)], { type: "text/calendar" }));
  link.download = `plan-${picked}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

// Voice typing, where the browser has it.
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  const ear = new Speech();
  ear.lang = "en-IN";
  let listening = false;
  ear.onresult = (e) => { $("text").value = e.results[0][0].transcript.replace(/\.$/, ""); $("text").focus(); };
  ear.onend = () => { listening = false; $("mic").classList.remove("listening"); };
  ear.onerror = () => add("step", "Could not hear you. Check the microphone permission.");
  $("mic").hidden = false;
  $("mic").onclick = () => {
    if (listening) return ear.stop();
    try { ear.start(); listening = true; $("mic").classList.add("listening"); } catch (e) {}
  };
}

function offerUndo() {
  const changed = JSON.stringify(state) !== before;
  $("undo").hidden = !changed;
}
async function ask(text) {
  add("msg you", text);
  before = JSON.stringify(state);
  if (!key) { add("msg bot", Planner.runCommand(text, tools(), today(), onStep, state)); save(); return offerUndo(); }
  $("send").disabled = true;
  const wait = add("step", "Thinking…");
  try {
    const out = await Planner.runAgent({ text, key, history, tools: tools(), today: today(), notes: state.notes || [], now: new Date().toTimeString().slice(0, 5), fetcher: (u, o) => fetch(u, o), onStep });
    history = out.history.length > 40 ? [] : out.history; // start fresh before the chat gets long and costly
    add("msg bot", out.reply);
  } catch (e) {
    add("msg bot bad", e instanceof TypeError ? "No connection. Check your internet and try again." : e.message);
  } finally {
    wait.remove();
    $("send").disabled = false;
    save();
    offerUndo();
  }
}

$("ask").onsubmit = (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text || $("send").disabled) return;
  $("text").value = "";
  ask(text);
};

function mode() {
  $("mode").textContent = key ? "· AI on" : "· basic commands";
  $("turnon").hidden = !!key;
  const ideas = key
    ? ["Brief me", "Make me a 2 week DSA plan", "Explain pointers with an example", "Plan my day from 5pm", "Catch up"]
    : ["brief me", "learn C pointers in 7 days", "add practice guitar at 6pm", "plan my day from 17:00", "catch up"];
  $("chips").textContent = "";
  for (const idea of ideas) {
    const b = element("button", idea, "plain");
    b.type = "button";
    b.onclick = () => { if (!$("send").disabled) ask(idea); };
    $("chips").append(b);
  }
}

$("keyform").onsubmit = (e) => {
  e.preventDefault();
  const value = $("key").value.trim();
  if (!value) return;
  key = value;
  history = [];
  session.set("planner.key", key);
  if ($("keep").checked) local.set("planner.key", key); else local.drop("planner.key");
  $("key").value = "";
  $("settings").open = false;
  mode();
  add("msg bot", "Key saved. Tell me a goal.");
};
$("forget").onclick = () => { key = ""; history = []; session.drop("planner.key"); local.drop("planner.key"); mode(); add("msg bot", "Key removed."); };
let armed = null;
$("clear").onclick = () => {
  if (!armed) { $("clear").textContent = "Tap again to delete"; armed = setTimeout(() => { $("clear").textContent = "Delete all tasks"; armed = null; }, 4000); return; }
  clearTimeout(armed); armed = null;
  state = { tasks: [], next: 1, notes: state.notes || [] }; history = []; chatLog = []; local.drop("planner.chat"); $("chat").textContent = ""; $("undo").hidden = true; save(); render();
  $("clear").textContent = "Delete all tasks";
};

function theme(name) {
  document.documentElement.dataset.theme = name;
  $("theme").textContent = name === "dark" ? "Light" : "Dark";
}
theme(local.get("theme") === "dark" ? "dark" : "light");
$("theme").onclick = () => { const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; theme(next); local.set("theme", next); };

const hour = new Date().getHours();
$("hello").textContent = hour < 12 ? "Good morning." : hour < 17 ? "Good afternoon." : "Good evening.";
mode();
render();
$("undo").onclick = () => {
  state = JSON.parse(before); history = []; $("undo").hidden = true; save(); render(); add("step", "Undone.");
};
$("turnon").onclick = () => { $("settings").open = true; $("settings").scrollIntoView({ behavior: "smooth" }); $("key").focus({ preventScroll: true }); };

// Reminders for tasks with a set time, while this page is open.
const reminded = new Set();
$("remind").hidden = !window.Notification || Notification.permission === "granted";
$("remind").onclick = () => Notification.requestPermission().then((p) => { $("remind").hidden = p === "granted"; });
function remind() {
  const now = new Date().toTimeString().slice(0, 5);
  for (const t of state.tasks) {
    if (t.done || t.date !== today() || t.at !== now || reminded.has(t.id + now)) continue;
    reminded.add(t.id + now);
    add("msg bot", `It is ${now}. Time for **${t.title}**.`);
    try { if (Notification.permission === "granted") new Notification("Planner", { body: t.title }); } catch (e) {}
  }
}
setInterval(remind, 15000);

if (chatLog.length) {
  const saved = chatLog;
  chatLog = [];
  saved.forEach(([cls, text]) => add(cls, text));
}
add("msg bot", Planner.briefing(state.tasks, today()));
chatLog.pop(); // the greeting is made fresh each visit
