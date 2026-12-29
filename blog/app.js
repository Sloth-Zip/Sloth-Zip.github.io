const $ = (id) => document.getElementById(id);
let posts = [], tag = "All", saved = [];
try { saved = JSON.parse(localStorage.getItem("blog.saved")) || []; } catch (e) {}
const showSave = (slug) => { $("save").textContent = saved.includes(slug) ? "Saved \u2713" : "Save"; };
const nice = (day) => new Date(day + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
function make(name, text, cls) {
  const node = document.createElement(name);
  node.textContent = text || "";
  if (cls) node.className = cls;
  return node;
}
// A post's picture, or colours made from its name so every card looks different.
function paint(node, p) {
  let n = 0;
  for (const c of p.slug) n = (n * 31 + c.charCodeAt(0)) % 360;
  const photo = /^(images\/|https:\/\/)[^"\\]+$/.test(p.cover || "");
  node.classList.toggle("photo", photo);
  node.dataset.letter = p.title[0];
  node.style.backgroundImage = photo ? `url("${p.cover}")`
    : `radial-gradient(circle at 20% 20%, hsl(${n} 95% 65%), transparent 60%), radial-gradient(circle at 85% 80%, hsl(${(n + 90) % 360} 95% 60%), transparent 60%), linear-gradient(135deg, hsl(${(n + 200) % 360} 70% 22%), hsl(${(n + 260) % 360} 70% 12%))`;
}

function showList() {
  const q = $("search").value.trim().toLowerCase();
  const found = posts.filter((p) => (tag === "All" || (tag === "Saved" ? saved.includes(p.slug) : p.tag === tag)) && (p.title + " " + p.summary + " " + p.tag).toLowerCase().includes(q));
  $("posts").textContent = "";
  found.forEach((p, i) => {
    const card = make("a", "", "card post" + (i === 0 && !q && tag === "All" ? " featured" : ""));
    card.href = "#" + p.slug;
    card.style.animationDelay = i * 0.07 + "s";
    const cover = make("div", "", "cover"), text = make("div", "", "text");
    paint(cover, p);
    text.append(make("span", `${p.pinned ? "Pinned · " : ""}${nice(p.date)} · ${p.tag}`, "meta"), make("h2", p.title), make("p", p.summary));
    card.append(cover, text);
    $("posts").append(card);
  });
  if (!found.length) $("posts").append(make("p", posts.length ? "No posts match that." : "No posts yet.", "lead"));
}

function showTags() {
  $("tags").textContent = "";
  for (const name of ["All", ...new Set(posts.map((p) => p.tag)), ...(posts.some((p) => saved.includes(p.slug)) ? ["Saved"] : [])]) {
    const b = make("button", name);
    b.type = "button";
    b.setAttribute("aria-pressed", name === tag);
    b.onclick = () => { tag = name; showTags(); showList(); };
    $("tags").append(b);
  }
  $("stats").textContent = "";
  for (const [value, label] of [[posts.length, "posts"], [new Set(posts.map((p) => p.tag)).size, "topics"], [posts.length ? nice(posts.map((p) => p.date).sort().pop()).replace(/ \d{4}$/, "") : "-", "latest"]]) {
    const item = make("div");
    item.append(make("b", String(value)), make("span", label));
    $("stats").append(item);
  }
}

function dressArticle() {
  $("toc").textContent = "";
  const heads = $("body").querySelectorAll("h2, h3");
  $("toc").hidden = heads.length < 2;
  heads.forEach((h, i) => {
    h.id = "part-" + i;
    const a = make("a", h.textContent);
    a.href = "#" + location.hash.slice(1);
    a.onclick = (e) => { e.preventDefault(); h.scrollIntoView({ behavior: "smooth" }); };
    $("toc").append(a);
  });
  $("body").querySelectorAll("pre").forEach((pre) => {
    const code = pre.textContent, b = make("button", "Copy");
    b.type = "button";
    b.onclick = () => navigator.clipboard.writeText(code).then(() => { b.textContent = "Copied"; }, () => { b.textContent = "Select and copy"; });
    pre.append(b);
  });
}

async function route() {
  if (window.speechSynthesis) { speechSynthesis.cancel(); $("listen").textContent = "Listen"; }
  const at = posts.findIndex((p) => p.slug === location.hash.slice(1)), post = posts[at];
  $("list").hidden = !!post;
  $("post").hidden = !post;
  document.title = (post ? post.title : "Blog") + " | Amaan Naik";
  progress();
  if (!post) return;
  paint($("cover"), post);
  showSave(post.slug);
  $("title").textContent = post.title;
  $("meta").textContent = `${nice(post.date)} · ${post.tag}`;
  $("edit").href = "write.html#" + post.slug;
  $("body").textContent = "Loading...";
  $("toc").hidden = true;
  $("more").textContent = "";
  for (const [p, label] of [[posts[at - 1], "Newer"], [posts[at + 1], "Older"]]) {
    if (!p) continue;
    const a = make("a", "", "card");
    a.href = "#" + p.slug;
    a.append(make("div", label, "meta"), make("strong", p.title));
    $("more").append(a);
  }
  scrollTo(0, 0);
  try {
    const res = await fetch(`posts/${post.slug}.md`, { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    const text = await res.text();
    if (location.hash.slice(1) !== post.slug) return; // the reader moved on
    $("body").innerHTML = MD.toHtml(text);
    $("meta").textContent += ` · ${MD.minutes(text)} min read`;
    dressArticle();
    $("title").focus({ preventScroll: true });
  } catch (e) {
    $("body").textContent = "This post could not be loaded. Check your connection and refresh.";
  }
  progress();
}

function progress() {
  const room = document.documentElement.scrollHeight - innerHeight;
  $("progress").style.width = !$("post").hidden && room > 0 ? (scrollY / room) * 100 + "%" : "0";
}
addEventListener("scroll", progress, { passive: true });
addEventListener("hashchange", route);
addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !$("list").hidden) { e.preventDefault(); $("search").focus(); }
});
$("search").oninput = showList;
$("save").onclick = () => {
  const slug = location.hash.slice(1);
  saved = saved.includes(slug) ? saved.filter((s) => s !== slug) : [...saved, slug];
  try { localStorage.setItem("blog.saved", JSON.stringify(saved)); } catch (e) {}
  if (tag === "Saved" && !saved.length) tag = "All";
  showSave(slug); showTags(); showList();
};
$("top").onclick = () => scrollTo({ top: 0, behavior: "smooth" });
$("surprise").onclick = () => { if (posts.length) location.hash = posts[Math.floor(Math.random() * posts.length)].slug; };
$("share").onclick = async () => {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url: location.href });
    else { await navigator.clipboard.writeText(location.href); $("share").textContent = "Link copied"; }
  } catch (e) {}
};
$("listen").hidden = !window.speechSynthesis;
$("listen").onclick = () => {
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); $("listen").textContent = "Listen"; return; }
  const words = new SpeechSynthesisUtterance($("title").textContent + ". " + $("body").textContent.replace(/Copy/g, ""));
  words.onend = () => { $("listen").textContent = "Listen"; };
  speechSynthesis.speak(words);
  $("listen").textContent = "Stop";
};
let size = 0;
$("bigger").onclick = () => { size = (size + 1) % 3; $("body").style.fontSize = ["", "1.28rem", "1.45rem"][size]; };

fetch("posts.json", { cache: "no-cache" })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((list) => {
    posts = list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.date.localeCompare(a.date));
    showTags();
    showList();
    route();
  })
  .catch(() => { $("posts").textContent = "Posts could not be loaded. Refresh to try again."; });
