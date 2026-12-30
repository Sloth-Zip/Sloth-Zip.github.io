const $ = (id) => document.getElementById(id);
const get = (area, k) => { try { return window[area].getItem(k); } catch (e) { return null; } };
const put = (area, k, v) => { try { if (v === null) window[area].removeItem(k); else window[area].setItem(k, v); } catch (e) {} };
const FIELDS = ["title", "summary", "tag", "date", "text"];
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
let token = get("sessionStorage", "blog.token") || get("localStorage", "blog.token") || "";
let editing = null, cover = "", posts = [], busy = false;
const local = {}; // photos just uploaded, shown in the preview before the site has them

const say = (text) => { $("message").textContent = text; };
const connected = () => { $("state").textContent = token ? "· connected" : "· not connected"; };
function github() {
  if (token) return Blog.client(token, (u, o) => fetch(u, o));
  $("connect").open = true;
  $("connect").scrollIntoView({ behavior: "smooth" });
  throw new Error("Connect to GitHub first (the box at the top).");
}

function preview() {
  const text = $("text").value;
  $("preview").innerHTML = MD.toHtml(text || "*Your preview appears here.*");
  $("preview").querySelectorAll("img").forEach((img) => { const u = local[img.getAttribute("src")]; if (u) img.src = u; });
  const words = text.split(/\s+/).filter(Boolean).length;
  $("count").textContent = `${words} words · ${MD.minutes(text)} min read`;
}
function keepDraft() {
  if (!editing) put("localStorage", "blog.draft", JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f, $(f).value]))));
}
function fill(data) {
  for (const f of FIELDS) $(f).value = data[f] || (f === "date" ? today() : "");
  cover = data.cover || "";
  $("covername").textContent = cover;
  $("pinned").checked = !!data.pinned;
  preview();
}
const draft = () => { try { return JSON.parse(get("localStorage", "blog.draft")) || {}; } catch (e) { return {}; } };

async function open(slug) {
  const p = posts.find((x) => x.slug === slug);
  editing = p ? p.slug : null;
  $("existing").value = editing || "";
  $("delete").hidden = !editing;
  $("publish").textContent = editing ? "Save changes" : "Publish";
  if (!p) return fill(draft());
  say("Opening...");
  try {
    const res = token ? { text: await github().text(p.slug) } : { text: await (await fetch(`posts/${p.slug}.md`, { cache: "no-cache" })).text() };
    fill({ ...p, text: res.text });
    say("");
  } catch (e) { say(e.message); }
}

async function loadList() {
  try {
    posts = token ? await github().index() : await (await fetch("posts.json", { cache: "no-cache" })).json();
  } catch (e) { say(e.message); return; }
  $("existing").length = 1;
  for (const p of posts) $("existing").add(new Option(p.title, p.slug));
  $("topics").textContent = "";
  for (const name of new Set([...posts.map((p) => p.tag), "Life", "Code", "Travel"])) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    b.onclick = () => { $("tag").value = name; keepDraft(); };
    $("topics").append(b);
  }
}

// Shrinks a photo before upload, which also removes location details stored inside it.
async function upload(file) {
  const api = github();
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.82));
  const path = await api.image(`${Date.now().toString(36)}.jpg`, new Uint8Array(await blob.arrayBuffer()));
  local[path] = URL.createObjectURL(blob);
  return path;
}

// Runs one GitHub job at a time and shows what happened.
async function job(label, work) {
  if (busy) return;
  busy = true;
  $("publish").disabled = $("delete").disabled = true;
  say(label);
  try { say(await work()); } catch (e) { say(e instanceof TypeError ? "No connection. Your draft is safe. Try again." : e.message); }
  busy = false;
  $("publish").disabled = $("delete").disabled = false;
}

function insert(before, after, fallback) {
  const t = $("text"), a = t.selectionStart, b = t.selectionEnd, chosen = t.value.slice(a, b) || fallback;
  t.setRangeText(before + chosen + after, a, b, "end");
  t.focus();
  preview();
  keepDraft();
}
document.querySelectorAll("[data-wrap]").forEach((b) => { b.onclick = () => insert(b.dataset.wrap, b.dataset.wrap, "text"); });
document.querySelectorAll("[data-line]").forEach((b) => { b.onclick = () => insert("\n\n" + b.dataset.line, "\n", "text"); });
document.querySelector("[data-link]").onclick = () => insert("[", "](https://)", "link text");
function addPhotos(files) {
  const images = [...files].filter((file) => file.type.startsWith("image/"));
  if (!images.length) return false;
  job(images.length > 1 ? `Uploading ${images.length} photos...` : "Uploading photo...", async () => {
    for (const file of images) insert("\n\n![", `](${await upload(file)})\n`, "photo");
    return images.length > 1 ? "Photos added." : "Photo added.";
  });
  return true;
}
$("photofile").onchange = () => { addPhotos($("photofile").files); $("photofile").value = ""; };
$("text").onpaste = (e) => { if (addPhotos(e.clipboardData.files)) e.preventDefault(); };
$("text").ondragover = (e) => e.preventDefault();
$("text").ondrop = (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addPhotos(e.dataTransfer.files); } };
$("peek").onclick = () => {
  $("preview").hidden = !$("preview").hidden;
  $("peek").setAttribute("aria-pressed", !$("preview").hidden);
  preview();
};
$("text").onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("publish").click(); } };
$("coverfile").onchange = () => {
  const file = $("coverfile").files[0];
  $("coverfile").value = "";
  if (file) job("Uploading cover...", async () => { cover = await upload(file); $("covername").textContent = cover; return "Cover added. Publish to use it."; });
};
for (const f of FIELDS) $(f).oninput = () => { if (f === "text") preview(); keepDraft(); };
$("existing").onchange = () => { location.hash = $("existing").value; open($("existing").value); };
$("publish").onclick = () => job("Publishing...", async () => {
  let title = $("title").value.trim(), text = $("text").value.trim();
  if (!text) throw new Error("Write something first.");
  if (!title) {
    const [first, ...rest] = text.split("\n");
    title = first.replace(/!\[[^\]]*\]\([^)]*\)|[#>*`\[\]]|\(https?:[^)]*\)/g, "").replace(/^[-\s]+/, "").trim();
    if (title.length > 70) title = title.slice(0, 70).replace(/\s+\S*$/, "") + "...";
    else if (rest.join("").trim() && title) text = rest.join("\n").trim(); // the line moves up to be the title
    title = title || "Photos, " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  }
  const slug = editing || Blog.slugify(title) || "post-" + Date.now().toString(36);
  const post = { slug, title, date: $("date").value || today(), tag: $("tag").value.trim() || "Notes", summary: $("summary").value.trim() || text.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/[#>*`\[\]]|\(https?:[^)]*\)/g, "").replace(/\s+/g, " ").trim().slice(0, 120) };
  const picture = cover || (/!\[[^\]]*\]\((images\/[^)\s]+)\)/.exec(text) || [])[1];
  if (picture) post.cover = picture;
  if ($("pinned").checked) post.pinned = true;
  await github().publish(post, text + "\n", !!editing);
  if (!editing) put("localStorage", "blog.draft", null);
  await loadList();
  $("title").value = title;
  $("text").value = text;
  editing = slug;
  $("existing").value = slug;
  $("delete").hidden = false;
  $("publish").textContent = "Save changes";
  return "Published. It appears on your blog in about a minute.";
});
let armed = 0;
$("delete").onclick = () => {
  if (Date.now() - armed > 4000) { armed = Date.now(); $("delete").textContent = "Tap again to delete"; setTimeout(() => { $("delete").textContent = "Delete post"; }, 4000); return; }
  job("Deleting...", async () => { await github().remove(editing); location.hash = ""; await loadList(); await open(""); return "Deleted. The blog updates in about a minute."; });
};
$("fresh").onclick = () => { if (!editing) put("localStorage", "blog.draft", null); location.hash = ""; open(""); say(""); };
$("tokenform").onsubmit = async (e) => {
  e.preventDefault();
  const value = $("token").value.trim();
  if (!value) return;
  token = value;
  put("sessionStorage", "blog.token", token);
  put("localStorage", "blog.token", $("keep").checked ? token : null);
  $("token").value = "";
  $("connect").open = false;
  connected();
  say("Token saved.");
  await loadList();
};
$("forget").onclick = () => { token = ""; put("sessionStorage", "blog.token", null); put("localStorage", "blog.token", null); connected(); say("Token removed from this device."); };

connected();
fill(draft());
loadList().then(() => { if (location.hash) open(location.hash.slice(1)); });
