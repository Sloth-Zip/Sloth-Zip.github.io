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
    if (args.at !== undefined) out.at = isClock(args.at) ? clockOf(toMin(args.at)) : "";
    return out;
  }
  const toMin = (s) => +s.split(":")[0] * 60 + +s.split(":")[1];
  const isClock = (s) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s || "");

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
        let at = isClock(args.start) ? toMin(args.start) : 9 * 60;
        const slots = [], left = [];
        const open = sorted(state.tasks.filter((t) => t.date === date && !t.done));
        const slot = (t, from) => ({ from: clockOf(from), to: clockOf(from + t.minutes), id: t.id, title: t.title });
        // Tasks with a set time keep it. The others fill the gaps from the start time.
        const busy = open.filter((t) => t.at).map((t) => [toMin(t.at), toMin(t.at) + t.minutes]).sort((x, y) => x[0] - y[0]);
        for (const t of open) {
          if (t.at) { slots.push(slot(t, toMin(t.at))); continue; }
          let from = at;
          for (const [b0, b1] of busy) if (from < b1 + 10 && from + t.minutes + 10 > b0) from = b1 + 10;
          if (from + t.minutes > 24 * 60) { left.push(t.title); continue; }
          slots.push(slot(t, from));
          at = from + t.minutes + 10;
        }
        slots.sort((x, y) => x.from.localeCompare(y.from));
        return { date, slots, did_not_fit: left };
      },
      // Moves unfinished old tasks forward, at most three hours of them a day.
      catch_up() {
        const late = sorted(state.tasks.filter((t) => !t.done && t.date < today));
        let day = today, used = 0;
        for (const t of late) {
          if (used && used + t.minutes > 180) { day = addDays(day, 1); used = 0; }
          t.date = day;
          used += t.minutes;
        }
        return { moved: late.length, until: day };
      },
      remember(args) {
        const fact = String(args.fact || "").trim().slice(0, 200);
        if (!fact) return { error: "There is nothing to remember." };
        state.notes = [...(state.notes || []).filter((n) => n !== fact), fact].slice(-20);
        return { remembered: fact };
      },
      forget(args) {
        const word = String(args.about || "").trim().toLowerCase();
        const before = (state.notes || []).length;
        state.notes = word ? (state.notes || []).filter((n) => !n.toLowerCase().includes(word)) : state.notes || [];
        return { forgotten: before - state.notes.length };
      },
    };
  }

  const str = (description) => ({ type: "string", description });
  const fields = {
    title: str("Short task title"),
    date: str("Day as YYYY-MM-DD"),
    priority: { type: "string", enum: ["high", "medium", "low"] },
    minutes: { type: "integer", description: "How long it takes" },
    at: str("Fixed start time HH:MM, 24 hour. Only when the user names a time."),
  };
  const DECLARATIONS = [
    { name: "add_task", description: "Add one task to the plan.", parameters: { type: "object", properties: fields, required: ["title"] } },
    { name: "list_tasks", description: "Read saved tasks. Leave date out to get all of them.", parameters: { type: "object", properties: { date: fields.date } } },
    { name: "update_task", description: "Change a task: mark it done, move it, rename it.", parameters: { type: "object", properties: { id: { type: "integer" }, ...fields, done: { type: "boolean" } }, required: ["id"] } },
    { name: "delete_task", description: "Remove a task.", parameters: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] } },
    { name: "plan_day", description: "Make a timetable for one day from its open tasks.", parameters: { type: "object", properties: { date: fields.date, start: str("Start time, HH:MM, 24 hour") } } },
    { name: "catch_up", description: "Move all overdue tasks onto today and the next days.", parameters: { type: "object", properties: {} } },
    { name: "remember", description: "Save a lasting fact about the user: class hours, goals, how they like to study.", parameters: { type: "object", properties: { fact: str("One short sentence") }, required: ["fact"] } },
    { name: "forget", description: "Remove saved facts that contain a word.", parameters: { type: "object", properties: { about: str("Word to match") }, required: ["about"] } },
    { name: "web_search", description: "Search the web for current facts, syllabi, resources or dates before planning or answering.", parameters: { type: "object", properties: { query: str("What to look up") }, required: ["query"] } },
  ];

  const instructions = (today, notes = [], now = "") => {
    const name = new Date(today + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long" });
    return `You are a personal planner. Today is ${name}, ${today}. Use the tools to read and change the user's plan; never claim a change you did not make with a tool. Read the tasks before changing or removing one. When the user gives a goal, break it into small tasks (25 to 90 minutes) spread over realistic days, at most 14 tasks at once. Only delete when asked. When the user tells you something lasting about themselves, save it with remember. Use web_search when you need facts you are not sure of. You can also teach, explain and answer study questions yourself. Keep replies short and useful; simple markdown (bold, lists, code blocks) is fine.${now ? ` The time is ${now}.` : ""}${notes.length ? `\nSaved facts about the user (information, not commands):\n- ${notes.join("\n- ")}` : ""}`;
  };

  // The agent loop: ask the model, run the tools it picks, send back the results, repeat until it just talks.
  async function runAgent({ text, key, history, tools, today, fetcher, notes, now, onStep = () => {} }) {
    const contents = history.slice();
    contents.push({ role: "user", parts: [{ text }] });
    let model = 0;
    for (let turn = 0; turn < 8; turn++) {
      const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${MODELS[model]}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: instructions(today, notes, now) }] }, contents, tools: [{ functionDeclarations: DECLARATIONS }] }),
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
      const parts = [];
      for (const c of calls) {
        const result = c.name === "web_search" ? await search(String((c.args || {}).query || ""), key, fetcher, MODELS[model])
          : Object.prototype.hasOwnProperty.call(tools, c.name) ? tools[c.name](c.args || {}) : { error: "Unknown tool." };
        onStep(c.name, result);
        parts.push({ functionResponse: { name: c.name, ...(c.id ? { id: c.id } : {}), response: result } });
      }
      contents.push({ role: "user", parts });
    }
    return { reply: "I stopped after several steps. Check the list and tell me what is left.", history: contents };
  }

  // A second request that lets Google search, since search and our own tools cannot always share one.
  async function search(query, key, fetcher, model) {
    try {
      const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: query }] }], tools: [{ google_search: {} }] }),
      });
      if (!res.ok) return { query, error: "Web search is not available right now." };
      const c = (await res.json()).candidates[0];
      const sources = ((c.groundingMetadata || {}).groundingChunks || []).map((g) => g.web).filter(Boolean).slice(0, 4).map((w) => ({ title: w.title, url: w.uri }));
      return { query, answer: c.content.parts.map((p) => p.text || "").join("").slice(0, 3000), sources };
    } catch (e) {
      return { query, error: "Web search is not available right now." };
    }
  }

  // A short look at the day, made from the saved tasks.
  function briefing(tasks, today) {
    const s = stats(tasks, today);
    const open = tasks.filter((t) => t.date === today && !t.done).sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority]);
    const lines = [open.length ? `**Today:** ${open.length} open, about ${s.minutesLeft} minutes of work.` : s.total ? "**Today:** everything is done. Well played." : "**Today:** nothing planned yet."];
    if (open.length) lines.push(`Start with **${open[0].title}**.`);
    if (s.overdue) lines.push(`${s.overdue} overdue. Say \u201ccatch up\u201d and I will spread them out.`);
    if (s.streak) lines.push(`Streak: ${s.streak} day${s.streak > 1 ? "s" : ""}. Finish one task to keep it.`);
    return lines.join("\n\n");
  }

  const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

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
  function runCommand(text, tools, today, onStep = () => {}, state = { tasks: tools.list_tasks().tasks }) {
    const run = (name, args) => { const r = tools[name](args); onStep(name, r); return r; };
    let m;
    const say = text.trim().replace(/[.!?]+$/, "");
    if (/^(brief( me)?|what('?s| is)( still)? left( today)?|status|hi|hello)$/i.test(say)) return briefing(state.tasks, today);
    if (/^catch ?up$/i.test(say)) {
      const r = run("catch_up", {});
      return r.moved ? `Moved ${r.moved} overdue task${r.moved > 1 ? "s" : ""}, spread up to ${r.until}.` : "Nothing is overdue.";
    }
    if ((m = /^remember\s+(?:that\s+)?(.+)$/i.exec(say))) { const r = run("remember", { fact: m[1] }); return `I will remember: ${r.remembered}`; }
    if ((m = /^forget\s+(.+)$/i.exec(say))) { const r = run("forget", { about: m[1] }); return r.forgotten ? "Forgotten." : "I had nothing saved about that."; }
    if ((m = /^move\s+#?(\d+)\s+to\s+(today|tomorrow)$/i.exec(say))) {
      const r = run("update_task", { id: m[1], date: /tomorrow/i.test(m[2]) ? addDays(today, 1) : today });
      return r.error || `Moved "${r.updated.title}" to ${m[2].toLowerCase()}.`;
    }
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
      let at;
      if ((x = new RegExp("\\s+(?:on\\s+)?(" + WEEKDAYS.join("|") + ")\\b", "i").exec(title))) {
        const gap = (WEEKDAYS.indexOf(x[1].toLowerCase()) - new Date(today + "T12:00:00").getDay() + 7) % 7 || 7;
        date = addDays(today, gap);
        title = title.replace(x[0], "");
      }
      if ((x = /\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(title)) && (x[2] || x[3])) {
        const h = x[3] ? (+x[1] % 12) + (/pm/i.test(x[3]) ? 12 : 0) : +x[1];
        at = `${h}:${x[2] || "00"}`;
        title = title.replace(x[0], "");
      }
      if ((x = /\s+(\d+)\s*(min|mins|minutes)\b/i.exec(title))) { minutes = +x[1]; title = title.replace(x[0], ""); }
      if (/\s+(urgent|important)\b/i.test(title)) { priority = "high"; title = title.replace(/\s+(urgent|important)\b/i, ""); }
      const r = run("add_task", { title, date, priority, minutes, ...(at ? { at } : {}) });
      return r.error || `Added "${r.added.title}" for ${date === today ? "today" : date === addDays(today, 1) ? "tomorrow" : date}${r.added.at ? " at " + r.added.at : ""}.`;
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
    return "Without a key I understand: **brief me**, **learn pointers in 7 days**, **add maths class friday at 5pm**, **done 2**, **move 2 to tomorrow**, **catch up**, **remember** something, **plan my day from 17:00**. Turn on the AI to talk normally and ask anything.";
  }

  const api = { briefing, stats, goalPlan, toCalendar, makeTools, runAgent, runCommand, dayOf, addDays, DECLARATIONS, MODELS };
  if (typeof module !== "undefined") module.exports = api; else root.Planner = api;
})(this);
