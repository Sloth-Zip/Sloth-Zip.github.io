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
const today = () => Planner.dayOf(new Date());
const tools = () => Planner.makeTools(state, today());
const save = () => local.set("planner.tasks", JSON.stringify(state));

function add(cls, text) {
  const el = document.createElement("div");
  el.className = cls;
  el.textContent = text;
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
};
function onStep(name, result) {
  add("step", result.error || STEPS[name](result));
  save();
  render();
}

function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function render() {
  const plan = $("plan");
  plan.textContent = "";
  const { tasks } = tools().list_tasks();
  if (!tasks.length) return plan.append(element("p", "No tasks yet. Try “add revise C arrays 45 min”.", "empty"));
  let day = "", list;
  for (const t of tasks) {
    if (t.date !== day) {
      day = t.date;
      const label = day === today() ? "Today" : day === Planner.addDays(today(), 1) ? "Tomorrow"
        : new Date(day + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
      list = document.createElement("ul");
      plan.append(element("div", label, "day"), list);
    }
    const li = element("li", "", t.done ? "done" : "");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = t.done;
    box.setAttribute("aria-label", "Done: " + t.title);
    box.onchange = () => { tools().update_task({ id: t.id, done: box.checked }); save(); render(); };
    const what = element("span", t.title, "what");
    what.append(element("small", `#${t.id} · ${t.minutes} min · ${t.priority}`));
    const del = element("button", "✕", "plain");
    del.type = "button";
    del.setAttribute("aria-label", "Delete " + t.title);
    del.onclick = () => { tools().delete_task({ id: t.id }); save(); render(); };
    li.append(box, what, del);
    list.append(li);
  }
}

async function ask(text) {
  add("msg you", text);
  if (!key) return add("msg bot", Planner.runCommand(text, tools(), today(), onStep));
  $("send").disabled = true;
  const wait = add("step", "Thinking…");
  try {
    const out = await Planner.runAgent({ text, key, history, tools: tools(), today: today(), fetcher: (u, o) => fetch(u, o), onStep });
    history = out.history.length > 40 ? [] : out.history; // start fresh before the chat gets long and costly
    add("msg bot", out.reply);
  } catch (e) {
    add("msg bot bad", e instanceof TypeError ? "No connection. Check your internet and try again." : e.message);
  } finally {
    wait.remove();
    $("send").disabled = false;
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
  const ideas = key
    ? ["Help me learn C pointers in a week", "Plan my day from 5pm", "What is still left today?"]
    : ["add revise C arrays 45 min", "add practice guitar 30 min", "plan my day from 17:00"];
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
  state = { tasks: [], next: 1 }; history = []; save(); render();
  $("clear").textContent = "Delete all tasks";
};

function theme(name) {
  document.documentElement.dataset.theme = name;
  $("theme").textContent = name === "dark" ? "Light" : "Dark";
}
theme(local.get("theme") === "dark" ? "dark" : "light");
$("theme").onclick = () => { const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; theme(next); local.set("theme", next); };

mode();
render();
add("msg bot", key ? "Hi. What do you want to get done?" : "Hi. Try one of the buttons below. Add a key under Settings and I can plan from a goal.");
