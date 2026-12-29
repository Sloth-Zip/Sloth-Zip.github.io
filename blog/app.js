const $ = (id) => document.getElementById(id);
let posts = [], tag = "All";

function theme(name) {
  document.documentElement.dataset.theme = name;
  $("themebtn").textContent = name === "dark" ? "Light" : "Dark";
}
let saved = null;
try { saved = localStorage.getItem("theme"); } catch (e) {}
theme(saved === "dark" ? "dark" : "light");
$("themebtn").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  theme(next);
  try { localStorage.setItem("theme", next); } catch (e) {}
};

const nice = (day) => new Date(day + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
function make(name, text, cls) {
  const node = document.createElement(name);
  node.textContent = text || "";
  if (cls) node.className = cls;
  return node;
}

function showList() {
  const q = $("search").value.trim().toLowerCase();
  const found = posts.filter((p) => (tag === "All" || p.tag === tag) && (p.title + " " + p.summary + " " + p.tag).toLowerCase().includes(q));
  $("posts").textContent = "";
  for (const p of found) {
    const card = make("a", "", "card");
    card.href = "#" + p.slug;
    card.append(make("span", `${nice(p.date)} · ${p.tag}`, "meta"), make("h2", p.title), make("p", p.summary));
    $("posts").append(card);
  }
  if (!found.length) $("posts").append(make("p", "No posts match that.", "lead"));
}

function showTags() {
  $("tags").textContent = "";
  for (const name of ["All", ...new Set(posts.map((p) => p.tag))]) {
    const b = make("button", name);
    b.type = "button";
    b.setAttribute("aria-pressed", name === tag);
    b.onclick = () => { tag = name; showTags(); showList(); };
    $("tags").append(b);
  }
}

async function route() {
  const post = posts.find((p) => p.slug === location.hash.slice(1));
  $("list").hidden = !!post;
  $("post").hidden = !post;
  document.title = (post ? post.title : "Blog") + " | Amaan Naik";
  progress();
  if (!post) return;
  $("title").textContent = post.title;
  $("meta").textContent = `${nice(post.date)} · ${post.tag}`;
  $("body").textContent = "Loading...";
  scrollTo(0, 0);
  try {
    const res = await fetch(`posts/${post.slug}.md`);
    if (!res.ok) throw new Error(res.status);
    const text = await res.text();
    if (location.hash.slice(1) !== post.slug) return; // the reader moved on
    $("body").innerHTML = MD.toHtml(text);
    $("meta").textContent += ` · ${MD.minutes(text)} min read`;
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
$("search").oninput = showList;

fetch("posts.json")
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((list) => {
    posts = list.sort((a, b) => b.date.localeCompare(a.date));
    showTags();
    showList();
    route();
  })
  .catch(() => { $("posts").textContent = "Posts could not be loaded. Refresh to try again."; });
