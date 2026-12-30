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

// Redesign: theme, full-width preview, matching icons.
(() => {
  if (!matchMedia("(min-width:901px)").matches) return;
  const $ = id => document.getElementById(id);
  const theme = $("editorThemeSelect"), device = $("previewDevice");
  const sync = () => document.body.dataset.kl = theme.value;
  theme.addEventListener("change", sync);
  const dark = theme.querySelector('[value="kodelith-dark"]');
  if (dark) dark.textContent = "Midnight";
  const change = (el, value) => { el.value = value; el.dispatchEvent(new Event("change")); };
  // Applied once; your later choices are kept.
  let done; try { done = localStorage.getItem("kl-redesign"); } catch {}
  // Wait for the code editor, so its colors change too.
  const apply = (tries = 0) => {
    if (!document.querySelector(".CodeMirror") && tries < 40) return setTimeout(() => apply(tries + 1), 250);
    if (!done) {
      change(theme, "kodelith-dark"); change(device, "responsive");
      try { localStorage.setItem("kl-redesign", "1"); } catch {}
    }
    sync();
  };
  apply();

  const icons = {
    explorerActivity: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    importActivity: '<path d="M12 15V4M8 8l4-4 4 4M4 15v5h16v-5"/>',
    settingsActivity: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    aiToggle: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
    previewToggle: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    runButton: '<path d="M7 4l13 8-13 8z"/>',
    exportButton: '<path d="M12 4v11M8 11l4 4 4-4M4 20h16"/>',
    deployButton: '<path d="M7 17L17 7M9 7h8v8"/>',
    undoButton: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 016 6"/>',
    redoButton: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6"/>',
    formatButton: '<path d="M4 6h16M4 12h10M4 18h13"/>',
    checkProjectButton: '<path d="M4 12l5 5L20 6"/>',
    terminalToggle: '<path d="M4 6l6 6-6 6M12 19h8"/>',
    splitEditorToggle: '<path d="M4 4h16v16H4zM12 4v16"/>'
  };
  for (const [id, path] of Object.entries(icons)) {
    const el = $(id); if (!el) continue;
    const label = el.classList.contains("activity-button") ? "" : el.textContent.replace(/^[^A-Za-z]+/, "").trim();
    el.innerHTML = `<svg class="kl-i" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>` + (label ? `<span>${label}</span>` : "");
  }
})();
