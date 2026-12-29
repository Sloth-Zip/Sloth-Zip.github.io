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
console.log("blog tests passed");
