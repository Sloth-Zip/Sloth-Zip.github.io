// Run with: node tests.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const MD = require("./md.js");

assert.strictEqual(MD.toHtml("<img src=x onerror=1>"), "<p>&lt;img src=x onerror=1&gt;</p>");
assert.ok(!MD.toHtml("[x](javascript:alert(1))").includes("href"));
assert.ok(!MD.toHtml('[x](https://a.com/"onmouseover="y)').includes('"onmouseover'));
assert.strictEqual(MD.toHtml("## Hi\n\n- a\n- b\n\n1. c"), "<h2>Hi</h2><ul><li>a</li><li>b</li></ul><ol><li>c</li></ol>");
assert.strictEqual(MD.toHtml("`**x**` and **y**"), "<p><code>**x**</code> and <strong>y</strong></p>");
assert.strictEqual(MD.toHtml("```\n<a>\n```"), "<pre><code>&lt;a&gt;</code></pre>");

const posts = JSON.parse(fs.readFileSync(path.join(__dirname, "posts.json"), "utf8"));
for (const p of posts) {
  assert.ok(/^[a-z0-9-]+$/.test(p.slug) && p.title && p.summary && p.tag && /^\d{4}-\d{2}-\d{2}$/.test(p.date), "bad entry " + p.slug);
  assert.ok(fs.existsSync(path.join(__dirname, "posts", p.slug + ".md")), "missing file for " + p.slug);
}
assert.strictEqual(MD.toHtml("> a *b*\n\n---"), "<blockquote>a <em>b</em></blockquote><hr>");
assert.ok(MD.toHtml("![me](images/a.jpg)").includes('<img src="images/a.jpg" alt="me"'));
assert.ok(!MD.toHtml("![x](javascript:alert(1))").includes("<img"));

// Publishing, against a pretend GitHub.
const G = require("./github.js");
const files = { "blog/posts.json": G.encode("[]") };
const calls = [];
const fake = async (url, o) => {
  const file = url.split("/contents/")[1];
  calls.push(o.method + " " + file);
  assert.strictEqual(o.headers.Authorization, "Bearer t");
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  if (o.method === "GET") return files[file] === undefined ? { ok: false, status: 404 } : ok({ sha: "s", content: files[file] });
  if (o.method === "PUT") files[file] = JSON.parse(o.body).content; else delete files[file];
  return ok({});
};
(async () => {
  const hub = G.client("t", fake);
  const post = { slug: G.slugify("My Trip: Goa & more!"), title: "My Trip", date: "2026-12-29", tag: "Travel", summary: "x" };
  assert.strictEqual(post.slug, "my-trip-goa-more");
  await hub.publish(post, "Hi नमस्ते", false);
  assert.strictEqual(await hub.text(post.slug), "Hi नमस्ते");
  assert.ok(calls.indexOf("PUT blog/posts/my-trip-goa-more.md") < calls.indexOf("PUT blog/posts.json"));
  await assert.rejects(hub.publish(post, "again", false), /already exists/);
  await hub.publish({ ...post, title: "New" }, "edited", true);
  assert.strictEqual((await hub.index())[0].title, "New");
  assert.ok(G.decode(files["blog/feed.xml"]).includes("<title>New</title>"));
  await hub.remove(post.slug);
  assert.deepStrictEqual(await hub.index(), []);
  assert.strictEqual(files["blog/posts/my-trip-goa-more.md"], undefined);
  await assert.rejects(G.client("t", async () => ({ ok: false, status: 401 })).index(), /token/);
  console.log("blog tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
