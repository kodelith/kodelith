(() => {
  if (!matchMedia("(min-width:901px)").matches) return;
  const $ = id => document.getElementById(id);

  // "More" menu: the original buttons are moved, so their actions still work.
  const bar = document.querySelector(".editor-toolbar");
  const more = document.createElement("button");
  more.type = "button"; more.className = "toolbar-button kl-more"; more.textContent = "More ▾";
  more.setAttribute("aria-expanded", "false");
  const menu = document.createElement("div");
  menu.className = "kl-menu"; menu.hidden = true;
  ["undoButton","redoButton","formatButton","checkProjectButton","terminalToggle","splitEditorToggle"]
    .forEach(id => $(id) && menu.append($(id)));
  bar.insertBefore(more, $("runButton"));
  document.body.append(menu);
  const show = open => {
    menu.hidden = !open; more.setAttribute("aria-expanded", String(open));
    if (open) {
      const r = more.getBoundingClientRect();
      menu.style.top = r.bottom + 4 + "px";
      menu.style.left = Math.max(8, r.right - menu.offsetWidth) + "px";
    }
  };
  more.addEventListener("click", e => { e.stopPropagation(); show(menu.hidden); });
  document.addEventListener("click", () => show(false));
  document.addEventListener("keydown", e => e.key === "Escape" && show(false));

  // Welcome screen (uses the existing buttons).
  const empty = $("emptyEditor");
  empty.innerHTML = '<div class="kl-title">Welcome to Kodelith</div><div>Create a file to start building, or bring in a project.</div><div class="kl-actions"></div>';
  [["New file","newFileButton"],["New project","sidebarNewProject"],["Import","importActivity"]].forEach(([label, id]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.addEventListener("click", e => { e.stopPropagation(); $(id).click(); });
    empty.querySelector(".kl-actions").append(b);
  });
})();
