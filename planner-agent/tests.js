// Run with: node tests.js
const assert = require("assert");
const P = require("./agent.js");
const today = "2026-12-28";
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const fresh = () => { const state = { tasks: [], next: 1 }; return { state, tools: P.makeTools(state, today) }; };
const reply = (parts, status = 200) => ({ ok: status === 200, status, json: async () => ({ candidates: [{ content: { role: "model", parts } }] }) });

(async () => {
  await test("adds with defaults and fixes bad values", () => {
    const { tools } = fresh();
    const t = tools.add_task({ title: "  Read  ", date: "2026-02-31", priority: "huge", minutes: 9999 }).added;
    assert.deepStrictEqual([t.title, t.date, t.priority, t.minutes], ["Read", today, "medium", 480]);
    assert.ok(tools.add_task({}).error);
  });
  await test("update and delete report missing tasks", () => {
    const { tools } = fresh();
    assert.ok(tools.update_task({ id: 4, done: true }).error);
    assert.ok(tools.delete_task({ id: 4 }).error);
  });
  await test("an update cannot change the id", () => {
    const { tools } = fresh();
    tools.add_task({ title: "A" });
    assert.strictEqual(tools.update_task({ id: 1, done: true }).updated.id, 1);
  });
  await test("day plan puts high priority first with breaks", () => {
    const { tools } = fresh();
    tools.add_task({ title: "low", priority: "low", minutes: 30 });
    tools.add_task({ title: "high", priority: "high", minutes: 45 });
    const { slots } = tools.plan_day({ start: "17:00" });
    assert.deepStrictEqual(slots.map((s) => [s.title, s.from, s.to]), [["high", "17:00", "17:45"], ["low", "17:55", "18:25"]]);
  });
  await test("tasks past midnight are reported", () => {
    const { tools } = fresh();
    tools.add_task({ title: "long", minutes: 120 });
    assert.deepStrictEqual(tools.plan_day({ start: "23:00" }).did_not_fit, ["long"]);
  });
  await test("commands work without a key", () => {
    const { tools, state } = fresh();
    P.runCommand("add revise arrays tomorrow 45 min urgent", tools, today);
    assert.deepStrictEqual([state.tasks[0].title, state.tasks[0].date, state.tasks[0].minutes, state.tasks[0].priority], ["revise arrays", "2026-12-29", 45, "high"]);
    P.runCommand("done 1", tools, today);
    assert.ok(state.tasks[0].done);
    P.runCommand("delete 1", tools, today);
    assert.strictEqual(state.tasks.length, 0);
  });
  await test("agent runs the chosen tools and returns results with ids and signatures", async () => {
    const { tools, state } = fresh();
    const sent = [];
    const answers = [
      reply([{ functionCall: { name: "add_task", id: "a", args: { title: "one" } }, thoughtSignature: "sig" }, { functionCall: { name: "add_task", id: "b", args: { title: "two", date: "2026-12-29" } } }]),
      reply([{ text: "Added two tasks." }]),
    ];
    const out = await P.runAgent({ text: "plan", key: "k", history: [], tools, today, fetcher: async (u, o) => { sent.push(JSON.parse(o.body)); return answers.shift(); } });
    assert.strictEqual(out.reply, "Added two tasks.");
    assert.strictEqual(state.tasks.length, 2);
    assert.strictEqual(sent[1].contents[1].parts[0].thoughtSignature, "sig");
    assert.deepStrictEqual(sent[1].contents[2].parts.map((p) => p.functionResponse.id), ["a", "b"]);
  });
  await test("agent tries the next model name on 404", async () => {
    const urls = [];
    const out = await P.runAgent({ text: "hi", key: "k", history: [], tools: fresh().tools, today, fetcher: async (u) => { urls.push(u); return urls.length === 1 ? reply([], 404) : reply([{ text: "hello" }]); } });
    assert.strictEqual(out.reply, "hello");
    assert.ok(urls[1].includes(P.MODELS[1]));
  });
  await test("agent refuses unknown tools and stops looping", async () => {
    let n = 0;
    const out = await P.runAgent({ text: "x", key: "k", history: [], tools: fresh().tools, today, fetcher: async () => { n++; return reply([{ functionCall: { name: "constructor", args: {} } }]); } });
    assert.strictEqual(n, 8);
    assert.ok(/stopped/.test(out.reply));
  });
  await test("bad key gives a clear message and keeps history unchanged", async () => {
    const history = [];
    await assert.rejects(P.runAgent({ text: "x", key: "k", history, tools: fresh().tools, today, fetcher: async () => reply([], 400) }), /API key/);
    assert.strictEqual(history.length, 0);
  });
  await test("streak counts days in a row and allows today to be open", () => {
    const t = (doneOn) => ({ date: today, done: true, doneOn, minutes: 30 });
    assert.strictEqual(P.stats([t("2026-12-27"), t("2026-12-26"), t("2026-12-24")], today).streak, 2);
    assert.strictEqual(P.stats([t(today), t("2026-12-27")], today).streak, 2);
    assert.strictEqual(P.stats([], today).streak, 0);
  });
  await test("finishing and reopening sets and clears the finish day", () => {
    const { tools, state } = fresh();
    tools.add_task({ title: "A" });
    tools.update_task({ id: 1, done: true });
    assert.strictEqual(state.tasks[0].doneOn, today);
    tools.update_task({ id: 1, done: false });
    assert.strictEqual(state.tasks[0].doneOn, undefined);
  });
  await test("a goal becomes one step a day, basics first and test last", () => {
    const { tools, state } = fresh();
    P.runCommand("learn C pointers in 5 days", tools, today);
    assert.strictEqual(state.tasks.length, 5);
    assert.ok(/^Read the basics of C pointers$/.test(state.tasks[0].title));
    assert.ok(/^Test yourself/.test(state.tasks[4].title));
    assert.strictEqual(state.tasks[4].date, "2027-01-01");
    P.runCommand("study guitar in a week", tools, today);
    assert.strictEqual(state.tasks.length, 12);
  });
  await test("calendar file has events and escapes titles", () => {
    const { tools } = fresh();
    tools.add_task({ title: "Read, revise; repeat", minutes: 30 });
    const ics = P.toCalendar(tools.plan_day({ start: "17:00" }), "20261228T000000Z");
    assert.ok(ics.includes("DTSTART:20261228T170000") && ics.includes("DTEND:20261228T173000"));
    assert.ok(ics.includes("SUMMARY:Read\\, revise\\; repeat"));
  });
  await test("set times are kept and other tasks fill around them", () => {
    const { tools, state } = fresh();
    P.runCommand("add maths class at 5pm 60 min", tools, today);
    tools.add_task({ title: "Revise", minutes: 30 });
    assert.strictEqual(state.tasks[0].at, "17:00");
    assert.deepStrictEqual(tools.plan_day({ start: "17:00" }).slots.map((s) => s.from), ["17:00", "18:10"]);
  });
  await test("catch up moves overdue work and memory can be forgotten", () => {
    const { tools, state } = fresh();
    tools.add_task({ title: "Old", date: "2026-01-01", minutes: 120 });
    tools.add_task({ title: "Older", date: "2026-01-02", minutes: 120 });
    assert.strictEqual(tools.catch_up().moved, 2);
    assert.ok(state.tasks.every((t) => t.date >= today));
    tools.remember({ fact: "College till 4pm" });
    assert.strictEqual(tools.forget({ about: "college" }).forgotten, 1);
  });
  await test("agent can search the web and then answer", async () => {
    const seen = [];
    let n = 0;
    const out = await P.runAgent({ text: "x", key: "k", history: [], tools: fresh().tools, today, onStep: (name, r) => seen.push(name, r.answer),
      fetcher: async () => { n++; if (n === 1) return reply([{ functionCall: { name: "web_search", args: { query: "q" } } }]); return reply([{ text: n === 2 ? "found" : "done" }]); } });
    assert.deepStrictEqual(seen, ["web_search", "found"]);
    assert.strictEqual(out.reply, "done");
  });
  console.log(`${passed} tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
