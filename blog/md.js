// A tiny, safe Markdown reader: everything is escaped first, then a few marks become tags.
(function (root) {
  const escape = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const inline = (s) => escape(s).split(/(`[^`]+`)/).map((part) => {
    if (part.length > 1 && part[0] === "`") return "<code>" + part.slice(1, -1) + "</code>";
    return part
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|\.\.?\/|#)[^)\s]*)\)/g, '<a href="$2">$1</a>');
  }).join("");

  function toHtml(text) {
    const lines = text.replace(/\r/g, "").split("\n");
    let out = "", para = [], list = "", code = null;
    const close = () => {
      if (para.length) out += "<p>" + inline(para.join(" ")) + "</p>";
      if (list) out += "</" + list + ">";
      para = [];
      list = "";
    };
    for (const line of lines) {
      if (code !== null) {
        if (line.startsWith("```")) { out += "<pre><code>" + escape(code.join("\n")) + "</code></pre>"; code = null; }
        else code.push(line);
        continue;
      }
      let m;
      if (line.startsWith("```")) { close(); code = []; }
      else if ((m = /^(#{2,3})\s+(.*)/.exec(line))) { close(); out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
      else if ((m = /^(?:(-)|\d+\.)\s+(.*)/.exec(line))) {
        const kind = m[1] ? "ul" : "ol";
        if (list !== kind) { close(); out += "<" + kind + ">"; list = kind; }
        out += "<li>" + inline(m[2]) + "</li>";
      } else if (!line.trim()) close();
      else { if (list) close(); para.push(line.trim()); }
    }
    if (code !== null) out += "<pre><code>" + escape(code.join("\n")) + "</code></pre>";
    close();
    return out;
  }
  const minutes = (text) => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200));
  const api = { toHtml, minutes };
  if (typeof module !== "undefined") module.exports = api; else root.MD = api;
})(this);
