// The planner agent: task tools, an offline command reader and the model loop.
// No page code in here, so tests can run it in Node.
(function (root) {
  const MODELS = ["gemini-3.8-flash", "gemini-flash-latest"];
  const PRIORITY = { high: 0, medium: 1, low: 2 };

  const pad = (n) => String(n).padStart(2, "0");
  const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const clockOf = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
  const addDays = (day, n) => { const d = new Date(day + "T12:00:00"); d.setDate(d.getDate() + n); return dayOf(d); };
  const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(new Date(s + "T12:00:00")) && addDays(s, 0) === s;

  // Checks what the model (or the user) sent before it gets into the list.
  function clean(args, today) {
    const out = {};
    if (typeof args.title === "string" && args.title.trim()) out.title = args.title.trim().slice(0, 140);
    if (args.date !== undefined) out.date = isDay(args.date) ? args.date : today;
    if (args.priority !== undefined) out.priority = args.priority in PRIORITY ? args.priority : "medium";
    if (args.minutes !== undefined) out.minutes = Math.min(480, Math.max(5, Math.round(Number(args.minutes)) || 30));
    if (args.done !== undefined) out.done = args.done === true || args.done === "true";
    return out;
  }

  function makeTools(state, today) {
    const find = (id) => state.tasks.find((t) => t.id === Number(id));
    const sorted = (list) => list.slice().sort((a, b) => a.date.localeCompare(b.date) || PRIORITY[a.priority] - PRIORITY[b.priority] || a.id - b.id);
    return {
      add_task(args) {
        const c = clean(args, today);
        if (!c.title) return { error: "A task needs a title." };
        const task = { id: state.next++, date: today, priority: "medium", minutes: 30, done: false, ...c };
        state.tasks.push(task);
        return { added: task };
      },
      list_tasks(args = {}) {
        return { tasks: sorted(state.tasks.filter((t) => !args.date || t.date === args.date)) };
      },
      update_task(args) {
        const task = find(args.id);
        if (!task) return { error: `There is no task ${args.id}.` };
        const { id, ...rest } = args;
        Object.assign(task, clean(rest, today));
        if (task.done) task.doneOn = task.doneOn || today; else delete task.doneOn;
        return { updated: task };
      },
      delete_task(args) {
        const task = find(args.id);
        if (!task) return { error: `There is no task ${args.id}.` };
        state.tasks.splice(state.tasks.indexOf(task), 1);
        return { deleted: task };
      },
      // Puts the open tasks of one day on a clock, most important first, with a short break after each.
      plan_day(args = {}) {
        const date = isDay(args.date) ? args.date : today;
        const m = /^(\d{1,2}):(\d{2})$/.exec(args.start || "");
        let at = m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : 9 * 60;
        const slots = [], left = [];
        for (const t of sorted(state.tasks.filter((t) => t.date === date && !t.done))) {
          if (at + t.minutes > 24 * 60) { left.push(t.title); continue; }
          slots.push({ from: clockOf(at), to: clockOf(at + t.minutes), id: t.id, title: t.title });
          at += t.minutes + 10;
        }
        return { date, slots, did_not_fit: left };
      },
    };
  }

  const str = (description) => ({ type: "string", description });
  const fields = {
    title: str("Short task title"),
    date: str("Day as YYYY-MM-DD"),
    priority: { type: "string", enum: ["high", "medium", "low"] },
    minutes: { type: "integer", description: "How long it takes" },
  };
  const DECLARATIONS = [
    { name: "add_task", description: "Add one task to the plan.", parameters: { type: "object", properties: fields, required: ["title"] } },
    { name: "list_tasks", description: "Read saved tasks. Leave date out to get all of them.", parameters: { type: "object", properties: { date: fields.date } } },
    { name: "update_task", description: "Change a task: mark it done, move it, rename it.", parameters: { type: "object", properties: { id: { type: "integer" }, ...fields, done: { type: "boolean" } }, required: ["id"] } },
    { name: "delete_task", description: "Remove a task.", parameters: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] } },
    { name: "plan_day", description: "Make a timetable for one day from its open tasks.", parameters: { type: "object", properties: { date: fields.date, start: str("Start time, HH:MM, 24 hour") } } },
  ];

  const instructions = (today) => {
    const name = new Date(today + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long" });
    return `You are a personal planner. Today is ${name}, ${today}. Use the tools to read and change the user's plan; never claim a change you did not make with a tool. Read the tasks before changing or removing one. When the user gives a goal, break it into small tasks (25 to 90 minutes) spread over realistic days, at most 14 tasks at once. Only delete when asked. Reply in a few short plain sentences without markdown.`;
  };

  // The agent loop: ask the model, run the tools it picks, send back the results, repeat until it just talks.
  async function runAgent({ text, key, history, tools, today, fetcher, onStep = () => {} }) {
    const contents = history.slice();
    contents.push({ role: "user", parts: [{ text }] });
    let model = 0;
    for (let turn = 0; turn < 8; turn++) {
      const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${MODELS[model]}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: instructions(today) }] }, contents, tools: [{ functionDeclarations: DECLARATIONS }] }),
      });
      if (res.status === 404 && model < MODELS.length - 1) { model++; turn--; continue; }
      if (!res.ok) throw new Error(problem(res.status));
      const data = await res.json();
      const content = data.candidates && data.candidates[0] && data.candidates[0].content;
      if (!content || !content.parts) throw new Error("The model sent an empty answer. Try saying it another way.");
      contents.push(content); // kept exactly as sent: the model needs its own signatures back
      const calls = content.parts.filter((p) => p.functionCall).map((p) => p.functionCall);
      if (!calls.length) {
        const reply = content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("").trim();
        return { reply: reply || "Done.", history: contents };
      }
      const parts = calls.map((c) => {
        const result = Object.prototype.hasOwnProperty.call(tools, c.name) ? tools[c.name](c.args || {}) : { error: "Unknown tool." };
        onStep(c.name, result);
        return { functionResponse: { name: c.name, ...(c.id ? { id: c.id } : {}), response: result } };
      });
      contents.push({ role: "user", parts });
    }
    return { reply: "I stopped after several steps. Check the list and tell me what is left.", history: contents };
  }

  function problem(status) {
    if (status === 400 || status === 401 || status === 403) return "The API key was not accepted. Check it under Settings.";
    if (status === 429) return "The free limit is used up for now. Wait a minute and try again.";
    return `The model could not be reached (error ${status}). Try again shortly.`;
  }

  // Numbers for the dashboard. The streak counts days in a row with at least one task finished.
  function stats(tasks, today) {
    const todays = tasks.filter((t) => t.date === today);
    const finished = new Set(tasks.filter((t) => t.done).map((t) => t.doneOn));
    let streak = 0;
    for (let day = finished.has(today) ? today : addDays(today, -1); finished.has(day); day = addDays(day, -1)) streak++;
    return {
      done: todays.filter((t) => t.done).length,
      total: todays.length,
      minutesLeft: todays.filter((t) => !t.done).reduce((n, t) => n + t.minutes, 0),
      streak,
      overdue: tasks.filter((t) => !t.done && t.date < today).length,
    };
  }

  // Ready-made study plans, so goals work without a key: one step a day.
  const STEPS = [
    ["Read the basics of", 45, "high"], ["Write your own notes on", 30, "medium"], ["Do easy practice on", 45, "high"],
    ["Do harder problems on", 60, "high"], ["Build something small with", 60, "medium"], ["Fix your weak spots in", 40, "medium"], ["Test yourself on", 30, "high"],
  ];
  function goalPlan(topic, days, tools, today) {
    const n = Math.min(14, Math.max(2, days));
    const added = [];
    for (let i = 0; i < n; i++) {
      // Spread the seven steps over the days, always starting with basics and ending with a test.
      const [verb, minutes, priority] = STEPS[Math.round((i * (STEPS.length - 1)) / (n - 1))];
      added.push(tools.add_task({ title: `${verb} ${topic}`, date: addDays(today, i), minutes, priority }).added);
    }
    return added;
  }

  // A calendar file (.ics) from a day's timetable, in the phone's own time.
  function toCalendar(plan, stamp) {
    const at = (time) => plan.date.replace(/-/g, "") + "T" + time.replace(":", "") + "00";
    const safe = (t) => t.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/[\r\n]+/g, " ");
    const events = plan.slots.map((x) => ["BEGIN:VEVENT", `UID:${plan.date}-${x.id}@planner`, `DTSTAMP:${stamp}`,
      `DTSTART:${at(x.from)}`, `DTEND:${x.to === "00:00" ? at("23:59") : at(x.to)}`, `SUMMARY:${safe(x.title)}`, "END:VEVENT"].join("\r\n"));
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Planner Agent//EN", ...events, "END:VCALENDAR", ""].join("\r\n");
  }

  // Without a key, a few plain commands still work.
  function runCommand(text, tools, today, onStep = () => {}) {
    const run = (name, args) => { const r = tools[name](args); onStep(name, r); return r; };
    let m;
    const say = text.trim();
    if ((m = /^(?:goal|learn|study)\s+(.+?)(?:\s+in\s+(?:(\d+)\s*days?|a\s+week|(\d+)\s*weeks?))?$/i.exec(say))) {
      const days = m[2] ? +m[2] : m[3] ? +m[3] * 7 : 7;
      const added = goalPlan(m[1].slice(0, 80), days, tools, today);
      onStep("add_task", { added: { title: `${added.length} steps for ${m[1]}` } });
      return `Made a ${added.length}-day plan for ${m[1]}. Tap a day above the list to see each step.`;
    }
    if ((m = /^add\s+(.+)$/i.exec(say))) {
      let title = m[1], date = today, priority = "medium", minutes = 30, x;
      if (/\s+tomorrow\b/i.test(title)) { date = addDays(today, 1); title = title.replace(/\s+tomorrow\b/i, ""); }
      title = title.replace(/\s+today\b/i, "");
      if ((x = /\s+(\d+)\s*(min|mins|minutes)\b/i.exec(title))) { minutes = +x[1]; title = title.replace(x[0], ""); }
      if (/\s+(urgent|important)\b/i.test(title)) { priority = "high"; title = title.replace(/\s+(urgent|important)\b/i, ""); }
      const r = run("add_task", { title, date, priority, minutes });
      return r.error || `Added "${r.added.title}" for ${date === today ? "today" : "tomorrow"}.`;
    }
    if ((m = /^(done|delete|remove)\s+#?(\d+)$/i.exec(say))) {
      const done = m[1].toLowerCase() === "done";
      const r = run(done ? "update_task" : "delete_task", done ? { id: m[2], done: true } : { id: m[2] });
      return r.error || (done ? `Marked "${r.updated.title}" as done.` : `Removed "${r.deleted.title}".`);
    }
    if ((m = /^plan(?:\s+my\s+day)?(?:\s+(?:from|at)\s+(\d{1,2}:\d{2}))?$/i.exec(say))) {
      const r = run("plan_day", { start: m[1] });
      return r.slots.length ? "Here is your day:\n" + r.slots.map((s) => `${s.from} to ${s.to}  ${s.title}`).join("\n") : "Nothing open for today. Add a task first.";
    }
    return "Without a key I understand: learn pointers in 7 days, add revise arrays 45 min, done 2, delete 2, plan my day from 17:00. Add a key under Settings to talk normally.";
  }

  const api = { stats, goalPlan, toCalendar, makeTools, runAgent, runCommand, dayOf, addDays, DECLARATIONS, MODELS };
  if (typeof module !== "undefined") module.exports = api; else root.Planner = api;
})(this);
