// Publishing: writes posts into this site's repository with the owner's own GitHub token.
(function (root) {
  const REPO = "Sloth-Zip/Sloth-Zip.github.io";
  const toBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); };
  const encode = (text) => toBase64(new TextEncoder().encode(text));
  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const slugify = (title) => title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

  const xml = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function feed(list) {
    const site = "https://sloth-zip.github.io/blog/";
    const items = [...list].sort((a, b) => b.date.localeCompare(a.date)).map((p) =>
      `<item><title>${xml(p.title)}</title><link>${site}#${p.slug}</link><guid>${site}#${p.slug}</guid><pubDate>${new Date(p.date + "T12:00:00Z").toUTCString()}</pubDate><description>${xml(p.summary)}</description></item>`);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Amaan's blog</title><link>${site}</link><description>Notes on what I build and what I learn.</description>\n${items.join("\n")}\n</channel></rss>\n`;
  }

  function problem(status) {
    if (status === 401) return "GitHub did not accept the token. Check it, or make a new one.";
    if (status === 403 || status === 404) return "The token cannot write to the site. It needs Contents: Read and write on Sloth-Zip.github.io.";
    if (status === 409 || status === 422) return "The file changed while saving. Press the button again.";
    return `GitHub could not be reached (error ${status}). Try again shortly.`;
  }

  function client(token, fetcher) {
    async function call(method, path, body) {
      const res = await fetcher(`https://api.github.com/repos/${REPO}/contents/${path}`, {
        method, cache: "no-store",
        headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token },
        body: body && JSON.stringify(body),
      });
      if (res.status === 404 && method === "GET") return null;
      if (!res.ok) throw new Error(problem(res.status));
      return res.json();
    }
    const read = async (path) => { const f = await call("GET", path); return f && { sha: f.sha, text: decode(f.content) }; };
    async function write(path, content64, message) {
      const old = await call("GET", path);
      return call("PUT", path, { message, content: content64, ...(old ? { sha: old.sha } : {}) });
    }
    async function index() {
      const f = await read("blog/posts.json");
      if (!f) throw new Error(problem(404));
      return JSON.parse(f.text);
    }
    async function saveIndex(list, message) {
      await write("blog/posts.json", encode("[\n" + list.map((p) => "  " + JSON.stringify(p)).join(",\n") + "\n]\n"), message);
      await write("blog/feed.xml", encode(feed(list)), "Update feed");
    }

    return {
      index,
      text: async (slug) => ((await read(`blog/posts/${slug}.md`)) || { text: "" }).text,
      // The post goes up before the list, so the list never points at a missing file.
      async publish(post, text, editing) {
        const list = await index();
        if (!editing && list.some((p) => p.slug === post.slug)) throw new Error("A post with this title already exists. Change the title, or open it under “Edit a post”.");
        await write(`blog/posts/${post.slug}.md`, encode(text), (editing ? "Update post: " : "New post: ") + post.title);
        const at = list.findIndex((p) => p.slug === post.slug);
        if (at < 0) list.unshift(post); else list[at] = post;
        await saveIndex(list, "Update post list");
      },
      async remove(slug) {
        const list = await index();
        await saveIndex(list.filter((p) => p.slug !== slug), "Remove post from list");
        const f = await call("GET", `blog/posts/${slug}.md`);
        if (f) await call("DELETE", `blog/posts/${slug}.md`, { message: "Delete post", sha: f.sha });
      },
      async image(name, bytes) {
        await write("blog/images/" + name, toBase64(bytes), "Add blog image");
        return "images/" + name;
      },
    };
  }
  const api = { client, slugify, encode, decode, feed };
  if (typeof module !== "undefined") module.exports = api; else root.Blog = api;
})(this);
