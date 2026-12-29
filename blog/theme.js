(function () {
  const btn = document.getElementById("themebtn");
  const set = (name) => { document.documentElement.dataset.theme = name; btn.textContent = name === "dark" ? "Light" : "Dark"; };
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  set(saved === "dark" ? "dark" : "light");
  btn.onclick = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    set(next);
    try { localStorage.setItem("theme", next); } catch (e) {}
  };
})();
