(() => {
  "use strict";
  let nextWidgetId = 0;
  let completionProvidersRegistered = false;

  class KodelithMonacoAdapter {
    constructor(textarea, options = {}) {
      if (!window.monaco || !textarea) throw new Error("Monaco Editor is not ready.");
      this.textarea = textarea;
      this.host = document.createElement("div");
      this.host.className = "kodelith-monaco-host";
      this.host.setAttribute("role", "presentation");
      textarea.insertAdjacentElement("afterend", this.host);
      textarea.hidden = true;
      this.inputListeners = new Set();
      this.handlers = new Map();
      this.suppressChanges = false;
      this.widgets = new Set();

      const themeDefinitions = {
        "kodelith-light": {
          base: "vs", inherit: true,
          rules: [{ token: "comment", foreground: "008000", fontStyle: "italic" }, { token: "keyword", foreground: "0000FF" }, { token: "string", foreground: "A31515" }, { token: "number", foreground: "098658" }],
          colors: { "editor.background": "#ffffff", "editor.foreground": "#1f1f1f", "editorLineNumber.foreground": "#858585", "editorLineNumber.activeForeground": "#333333", "editorCursor.foreground": "#7953d2", "editor.selectionBackground": "#add6ff", "editor.lineHighlightBackground": "#f6f8fa", "editorIndentGuide.background": "#e8e8e8" }
        },
        "kodelith-dark": {
          base: "vs-dark", inherit: true,
          rules: [{ token: "comment", foreground: "6A9955", fontStyle: "italic" }, { token: "keyword", foreground: "569CD6" }, { token: "string", foreground: "CE9178" }, { token: "number", foreground: "B5CEA8" }],
          colors: { "editor.background": "#1e1e1e", "editor.foreground": "#d4d4d4", "editorLineNumber.foreground": "#858585", "editorLineNumber.activeForeground": "#c6c6c6", "editorCursor.foreground": "#aeafad", "editor.selectionBackground": "#264f78", "editor.lineHighlightBackground": "#252526", "editorIndentGuide.background": "#404040" }
        },
        "kodelith-monokai": {
          base: "vs-dark", inherit: true,
          rules: [{ token: "comment", foreground: "88846F", fontStyle: "italic" }, { token: "keyword", foreground: "F92672" }, { token: "string", foreground: "E6DB74" }, { token: "number", foreground: "AE81FF" }, { token: "type", foreground: "66D9EF" }, { token: "function", foreground: "A6E22E" }],
          colors: { "editor.background": "#272822", "editor.foreground": "#F8F8F2", "editorLineNumber.foreground": "#90908A", "editorLineNumber.activeForeground": "#F8F8F2", "editorCursor.foreground": "#F8F8F0", "editor.selectionBackground": "#49483E", "editor.lineHighlightBackground": "#30312A", "editorIndentGuide.background": "#49483E" }
        },
        "kodelith-dracula": {
          base: "vs-dark", inherit: true,
          rules: [{ token: "comment", foreground: "6272A4", fontStyle: "italic" }, { token: "keyword", foreground: "FF79C6" }, { token: "string", foreground: "F1FA8C" }, { token: "number", foreground: "BD93F9" }, { token: "type", foreground: "8BE9FD" }, { token: "function", foreground: "50FA7B" }],
          colors: { "editor.background": "#282A36", "editor.foreground": "#F8F8F2", "editorLineNumber.foreground": "#6272A4", "editorLineNumber.activeForeground": "#F8F8F2", "editorCursor.foreground": "#F8F8F0", "editor.selectionBackground": "#44475A", "editor.lineHighlightBackground": "#303341", "editorIndentGuide.background": "#44475A" }
        },
        "kodelith-github-dark": {
          base: "vs-dark", inherit: true,
          rules: [{ token: "comment", foreground: "8B949E", fontStyle: "italic" }, { token: "keyword", foreground: "FF7B72" }, { token: "string", foreground: "A5D6FF" }, { token: "number", foreground: "79C0FF" }, { token: "type", foreground: "FFA657" }, { token: "function", foreground: "D2A8FF" }],
          colors: { "editor.background": "#0D1117", "editor.foreground": "#E6EDF3", "editorLineNumber.foreground": "#6E7681", "editorLineNumber.activeForeground": "#E6EDF3", "editorCursor.foreground": "#E6EDF3", "editor.selectionBackground": "#264F78", "editor.lineHighlightBackground": "#161B22", "editorIndentGuide.background": "#30363D" }
        },
        "kodelith-solarized-dark": {
          base: "vs-dark", inherit: true,
          rules: [{ token: "comment", foreground: "586E75", fontStyle: "italic" }, { token: "keyword", foreground: "859900" }, { token: "string", foreground: "2AA198" }, { token: "number", foreground: "D33682" }, { token: "type", foreground: "B58900" }, { token: "function", foreground: "268BD2" }],
          colors: { "editor.background": "#002B36", "editor.foreground": "#839496", "editorLineNumber.foreground": "#586E75", "editorLineNumber.activeForeground": "#93A1A1", "editorCursor.foreground": "#93A1A1", "editor.selectionBackground": "#073642", "editor.lineHighlightBackground": "#073642", "editorIndentGuide.background": "#16434D" }
        },
        "kodelith-high-contrast": {
          base: "hc-black", inherit: true,
          rules: [{ token: "comment", foreground: "7CCB7C", fontStyle: "italic" }, { token: "keyword", foreground: "FFFF00" }, { token: "string", foreground: "00FFFF" }, { token: "number", foreground: "FFB000" }],
          colors: { "editor.background": "#000000", "editor.foreground": "#FFFFFF", "editorLineNumber.foreground": "#FFFFFF", "editorLineNumber.activeForeground": "#FFFF00", "editorCursor.foreground": "#FFFFFF", "editor.selectionBackground": "#264F78", "editor.lineHighlightBackground": "#202020", "editorIndentGuide.background": "#666666" }
        }
      };
      Object.entries(themeDefinitions).forEach(([name, definition]) => monaco.editor.defineTheme(name, definition));
      const requestedTheme = (() => {
        try { return localStorage.getItem("kodelith-editor-theme"); } catch { return null; }
      })();
      this.currentTheme = themeDefinitions[requestedTheme] ? requestedTheme : (document.body.classList.contains("dark-theme") ? "kodelith-dark" : "kodelith-light");
      monaco.editor.setTheme(this.currentTheme);

      this.editor = monaco.editor.create(this.host, {
        value: textarea.value || "",
        language: "html",
        theme: this.currentTheme,
        automaticLayout: true,
        minimap: { enabled: false },
        fontFamily: '"Cascadia Code", "SFMono-Regular", Menlo, Consolas, monospace',
        fontSize: 14,
        lineHeight: 22,
        tabSize: 2,
        insertSpaces: true,
        wordWrap: "off",
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        cursorSmoothCaretAnimation: "on",
        cursorBlinking: "smooth",
        renderLineHighlight: "line",
        renderWhitespace: "selection",
        bracketPairColorization: { enabled: true },
        guides: { indentation: true, bracketPairs: true },
        autoClosingBrackets: "always",
        autoClosingQuotes: "always",
        autoClosingOvertype: "always",
        autoIndent: "full",
        formatOnPaste: false,
        suggestOnTriggerCharacters: true,
        quickSuggestions: { other: true, comments: false, strings: true },
        acceptSuggestionOnEnter: "on",
        tabCompletion: "on",
        snippetSuggestions: "top",
        wordBasedSuggestions: "currentDocument",
        suggest: { showWords: true, showSnippets: true, localityBonus: true, shareSuggestSelections: true, filterGraceful: true },
        inlineSuggest: { enabled: true },
        parameterHints: { enabled: true },
        occurrencesHighlight: "singleFile",
        folding: true,
        foldingStrategy: "auto",
        foldingHighlight: true,
        showFoldingControls: "always",
        glyphMargin: true,
        lineNumbers: "on",
        unfoldOnClickAfterEndOfLine: true,
        stickyScroll: { enabled: false },
        padding: { top: 12, bottom: 24 },
        ariaLabel: textarea.getAttribute("aria-label") || "Kodelith code editor"
      });

      if (!completionProvidersRegistered) {
        completionProvidersRegistered = true;
        const snippet = (label, body, detail) => ({
          label, kind: monaco.languages.CompletionItemKind.Snippet, insertText: body,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail, sortText: "0_" + label
        });
        monaco.languages.registerCompletionItemProvider("html", {
          triggerCharacters: ["<", " ", "=", "."],
          provideCompletionItems(model, position) {
            const word = model.getWordUntilPosition(position);
            const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
            return { suggestions: [
              snippet("div", "<div>\n  $0\n</div>", "HTML element"),
              snippet("section", "<section>\n  $0\n</section>", "HTML section"),
              snippet("main", "<main>\n  $0\n</main>", "HTML main landmark"),
              snippet("header", "<header>\n  $0\n</header>", "HTML header"),
              snippet("footer", "<footer>\n  $0\n</footer>", "HTML footer"),
              snippet("button", "<button type=\"button\">$0</button>", "HTML button"),
              snippet("img", "<img src=\"$1\" alt=\"$2\">", "HTML image"),
              snippet("a", "<a href=\"$1\">$0</a>", "HTML link"),
              snippet("ul", "<ul>\n  <li>$0</li>\n</ul>", "HTML list"),
              snippet("form", "<form action=\"$1\" method=\"$2\">\n  $0\n</form>", "HTML form"),
              snippet("html5", "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>$1</title>\n  $2\n</head>\n<body>\n  $0\n</body>\n</html>", "HTML document")
            ].map(item => ({ ...item, range })) };
          }
        });
        monaco.languages.registerCompletionItemProvider("css", {
          triggerCharacters: [":", "-", " "],
          provideCompletionItems(model, position) {
            const word = model.getWordUntilPosition(position);
            const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
            const items = [
              ["flex-center", "display: flex;\n  align-items: center;\n  justify-content: center;", "Center with Flexbox"],
              ["grid-center", "display: grid;\n  place-items: center;", "Center with Grid"],
              ["transition", "transition: all 0.2s ease;", "CSS transition"],
              ["shadow", "box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);", "Soft shadow"],
              ["full-size", "width: 100%;\n  min-height: 100%;", "Full size"]
            ];
            return { suggestions: items.map(([label, insertText, detail]) => ({ label, kind: monaco.languages.CompletionItemKind.Snippet, insertText, insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail, range, sortText: "0_" + label })) };
          }
        });
        monaco.languages.registerCompletionItemProvider("javascript", {
          triggerCharacters: [".", "("],
          provideCompletionItems(model, position) {
            const word = model.getWordUntilPosition(position);
            const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
            const items = [
              snippet("log", "console.log($0);", "Console output"),
              snippet("function", "function ${1:name}(${2:params}) {\n  $0\n}", "Function"),
              snippet("arrow", "const ${1:name} = (${2:params}) => {\n  $0\n};", "Arrow function"),
              snippet("listener", "document.querySelector('${1:selector}').addEventListener('${2:click}', (event) => {\n  $0\n});", "DOM event listener"),
              snippet("timeout", "setTimeout(() => {\n  $0\n}, ${1:1000});", "Timeout")
            ];
            return { suggestions: items.map(item => ({ ...item, range })) };
          }
        });
      }

      this.editor.onKeyDown(event => {
        if (event.keyCode !== monaco.KeyCode.Tab || this.editor.getModel().getLanguageId() !== "html") return;
        const model = this.editor.getModel();
        const selection = this.editor.getSelection();
        const position = this.editor.getPosition();
        const line = model.getLineContent(position.lineNumber);
        const before = line.slice(0, position.column - 1);

        if (selection && selection.isEmpty() && /!\s*$/.test(before)) {
          const bang = before.match(/!\s*$/)[0];
          const startColumn = position.column - bang.length;
          const startOffset = model.getOffsetAt({ lineNumber: position.lineNumber, column: startColumn });
          const boilerplate = [
            "<!doctype html>",
            '<html lang="en">',
            "<head>",
            '  <meta charset="utf-8">',
            '  <meta name="viewport" content="width=device-width, initial-scale=1">',
            "  <title>Document</title>",
            "</head>",
            "<body>",
            "",
            "</body>",
            "</html>"
          ].join("\n");
          this.editor.executeEdits("kodelith-html-template", [{
            range: new monaco.Range(position.lineNumber, startColumn, position.lineNumber, position.column),
            text: boilerplate,
            forceMoveMarkers: true
          }]);
          const bodyCursor = boilerplate.indexOf("<body>") + "<body>".length + 1;
          this.editor.setPosition(model.getPositionAt(startOffset + bodyCursor));
          event.preventDefault();
          event.stopPropagation();
          return;
        }

        if (selection && selection.isEmpty()) {
          const match = before.match(/(?:^|\s)([A-Za-z][\w:-]*)?((?:[.#][\w-]+)*)(?:\*(\d+))?$/);
          if (match && (match[2] || match[3])) {
            const abbreviation = match[0].trim();
            const tag = match[1] || "div";
            const selectors = match[2] || "";
            const count = Math.max(1, Math.min(50, Number(match[3] || 1)));
            const id = (selectors.match(/#([\w-]+)/) || [])[1];
            const classes = [...selectors.matchAll(/\.([\w-]+)/g)].map(item => item[1]);
            const attributes = (id ? ' id="' + id + '"' : "") + (classes.length ? ' class="' + classes.join(" ") + '"' : "");
            const indent = (line.match(/^\s*/) || [""])[0];
            const block = "<" + tag + attributes + ">\n" + indent + "  \n" + indent + "</" + tag + ">";
            const expanded = Array.from({ length: count }, () => block).join("\n" + indent);
            const startColumn = position.column - abbreviation.length;
            const startOffset = model.getOffsetAt({ lineNumber: position.lineNumber, column: startColumn });
            this.editor.executeEdits("kodelith-emmet", [{
              range: new monaco.Range(position.lineNumber, startColumn, position.lineNumber, position.column),
              text: expanded,
              forceMoveMarkers: true
            }]);
            const firstInnerOffset = expanded.indexOf("\n") + 1 + indent.length + 2;
            this.editor.setPosition(model.getPositionAt(startOffset + firstInnerOffset));
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }

        const range = selection || new monaco.Selection(position.lineNumber, position.column, position.lineNumber, position.column);
        this.editor.executeEdits("kodelith-tab-indent", [{ range, text: "  ", forceMoveMarkers: true }]);
        event.preventDefault();
        event.stopPropagation();
      });

      this.editor.onDidChangeModelContent(() => {
        if (!this.suppressChanges) {
          const event = typeof Event === "function" ? new Event("input", { bubbles: true }) : null;
          this.inputListeners.forEach(listener => {
            try { listener(event); } catch (error) { console.error("Kodelith editor input handler failed:", error); }
          });
        }
        this.emit("change", this);
      });
      this.editor.onDidChangeCursorPosition(() => this.emit("cursorActivity", this));
      this.editor.onDidScrollChange(() => this.emit("scroll", this));
      this.editor.onDidFocusEditorText(() => this.emit("focus", this));
      this.host.addEventListener("keydown", event => this.emit("keydown", event));
      this.host.addEventListener("keyup", event => this.emit("keyup", event));
      this.host.addEventListener("click", event => this.emit("click", event));
    }

    emit(name, ...args) {
      const listeners = this.handlers.get(name);
      if (listeners) listeners.forEach(listener => {
        try { listener(this, ...args); } catch (error) { console.error(error); }
      });
    }
    on(name, listener) {
      if (!this.handlers.has(name)) this.handlers.set(name, new Set());
      this.handlers.get(name).add(listener);
    }
    getWrapperElement() { return this.host; }
    get value() { return this.getValue(); }
    set value(value) { this.setValue(value); }
    get selectionStart() { return this.indexFromPos(this.getCursor("from")); }
    get selectionEnd() { return this.indexFromPos(this.getCursor("to")); }
    get scrollTop() { return this.editor.getScrollTop(); }
    set scrollTop(value) { this.editor.setScrollTop(Number(value) || 0); }
    get scrollLeft() { return this.editor.getScrollLeft(); }
    set scrollLeft(value) { this.editor.setScrollLeft(Number(value) || 0); }
    get clientHeight() { return this.host.clientHeight; }
    get hidden() { return this.host.hidden; }
    set hidden(value) { this.host.hidden = Boolean(value); }
    get dataset() { return this.textarea.dataset; }
    closest(selector) { return this.textarea.closest(selector); }
    setSelectionRange(start, end) { this.setSelection(this.posFromIndex(start), this.posFromIndex(end)); }
    setRangeText(text, start, end, selectionMode) {
      this.replaceRange(text, this.posFromIndex(start), this.posFromIndex(end));
      if (selectionMode === "end") {
        const cursor = this.posFromIndex(start + String(text).length);
        this.setCursor(cursor);
      }
    }
    getValue() { return this.editor.getValue(); }
    setValue(value) {
      this.suppressChanges = true;
      this.editor.setValue(String(value ?? ""));
      this.suppressChanges = false;
    }
    getCursor(which) {
      const selection = this.editor.getSelection();
      if (!selection) return this.editor.getPosition();
      const position = which === "from" ? selection.getStartPosition() : which === "to" ? selection.getEndPosition() : this.editor.getPosition();
      return { line: position.lineNumber - 1, ch: position.column - 1 };
    }
    posFromIndex(offset) {
      const position = this.editor.getModel().getPositionAt(Math.max(0, Number(offset) || 0));
      return { line: position.lineNumber - 1, ch: position.column - 1 };
    }
    indexFromPos(position) {
      return this.editor.getModel().getOffsetAt({ lineNumber: position.line + 1, column: position.ch + 1 });
    }
    getScrollInfo() { return { top: this.editor.getScrollTop(), left: this.editor.getScrollLeft() }; }
    scrollTo(left, top) {
      const current = this.getScrollInfo();
      this.editor.setScrollPosition({ scrollLeft: left == null ? current.left : left, scrollTop: top == null ? current.top : top });
    }
    getScrollerElement() { return this.host; }
    focus() { this.editor.focus(); }
    setSelection(anchor, head = anchor) {
      this.editor.setSelection({
        startLineNumber: anchor.line + 1, startColumn: anchor.ch + 1,
        endLineNumber: head.line + 1, endColumn: head.ch + 1
      });
    }
    setCursor(position) { this.setSelection(position, position); }
    setSelections(selections) {
      this.editor.setSelections(selections.map(selection => ({
        selectionStartLineNumber: selection.anchor.line + 1,
        selectionStartColumn: selection.anchor.ch + 1,
        positionLineNumber: selection.head.line + 1,
        positionColumn: selection.head.ch + 1
      })));
    }
    listSelections() {
      return this.editor.getSelections().map(selection => ({
        anchor: { line: selection.selectionStartLineNumber - 1, ch: selection.selectionStartColumn - 1 },
        head: { line: selection.positionLineNumber - 1, ch: selection.positionColumn - 1 }
      }));
    }
    addSelection(anchor, head = anchor) {
      const current = this.listSelections();
      current.push({ anchor, head });
      this.setSelections(current);
    }
    replaceRange(text, from, to) {
      this.editor.executeEdits("kodelith-edit", [{
        range: {
          startLineNumber: from.line + 1, startColumn: from.ch + 1,
          endLineNumber: to.line + 1, endColumn: to.ch + 1
        },
        text: String(text),
        forceMoveMarkers: true
      }]);
    }
    setOption(name, value) {
      if (name === "mode") {
        const languages = { "text/html": "html", "text/css": "css", "text/javascript": "javascript", "text/x-csrc": "cpp", "text/plain": "plaintext" };
        monaco.editor.setModelLanguage(this.editor.getModel(), languages[value] || "plaintext");
      } else if (name === "tabSize") {
        this.editor.getModel().updateOptions({ tabSize: value });
      } else if (name === "lineWrapping") {
        this.editor.updateOptions({ wordWrap: value ? "on" : "off" });
      }
    }
    setTheme(name) {
      const allowed = ["kodelith-light", "kodelith-dark", "kodelith-monokai", "kodelith-dracula", "kodelith-github-dark", "kodelith-solarized-dark", "kodelith-high-contrast"];
      if (!allowed.includes(name)) return false;
      this.currentTheme = name;
      monaco.editor.setTheme(name);
      try { localStorage.setItem("kodelith-editor-theme", name); } catch {}
      return true;
    }
    getTheme() { return this.currentTheme; }
    undo() { this.editor.trigger("kodelith", "undo", null); }
    redo() { this.editor.trigger("kodelith", "redo", null); }
    refresh() { this.editor.layout(); monaco.editor.setTheme(this.currentTheme); }
    coordsChar(coords) {
      const target = this.editor.getTargetAtClientPoint(coords.left, coords.top);
      const position = target && target.position ? target.position : this.editor.getPosition();
      return { line: position.lineNumber - 1, ch: position.column - 1 };
    }
    charCoords(position) {
      const visible = this.editor.getScrolledVisiblePosition({ lineNumber: position.line + 1, column: position.ch + 1 });
      const rect = this.host.getBoundingClientRect();
      if (!visible) return { left: rect.left, right: rect.left, top: rect.top, bottom: rect.top + 22 };
      const top = rect.top + visible.top;
      return { left: rect.left + visible.left + window.scrollX, right: rect.left + visible.left + window.scrollX, top: top + window.scrollY, bottom: top + visible.height + window.scrollY };
    }
    setBookmark(position, options = {}) {
      const widgetElement = options.widget;
      if (!widgetElement) return null;
      const id = "kodelith-color-widget-" + (++nextWidgetId);
      const widget = {
        getId: () => id,
        getDomNode: () => widgetElement,
        getPosition: () => ({
          position: { lineNumber: position.line + 1, column: position.ch + 1 },
          preference: [monaco.editor.ContentWidgetPositionPreference.EXACT]
        })
      };
      this.editor.addContentWidget(widget);
      const marker = {
        clear: () => {
          if (!this.widgets.has(marker)) return;
          this.editor.removeContentWidget(widget);
          this.widgets.delete(marker);
        }
      };
      this.widgets.add(marker);
      return marker;
    }
    addEventListener(type, listener) {
      if (type === "input") this.inputListeners.add(listener);
      else if (type === "scroll") this.on("scroll", listener);
      else this.host.addEventListener(type, listener);
    }
    getValueLength() { return this.getValue().length; }
    dispose() {
      this.widgets.forEach(widget => widget.clear());
      this.editor.dispose();
      this.host.remove();
      this.textarea.hidden = false;
    }
  }

  window.KodelithMonacoAdapter = KodelithMonacoAdapter;
})();
