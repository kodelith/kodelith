(() => {
  "use strict";
  let nextWidgetId = 0;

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

      const initialTheme = document.body.classList.contains("dark-theme") ? "kodelith-dark" : "kodelith-light";
      monaco.editor.defineTheme("kodelith-light", {
        base: "vs", inherit: true, rules: [],
        colors: { "editor.background": "#ffffff", "editor.foreground": "#1f1f1f", "editorLineNumber.foreground": "#858585", "editorLineNumber.activeForeground": "#333333", "editorCursor.foreground": "#7953d2", "editor.selectionBackground": "#add6ff", "editor.lineHighlightBackground": "#f6f8fa", "editorIndentGuide.background": "#e8e8e8" }
      });
      monaco.editor.defineTheme("kodelith-dark", {
        base: "vs-dark", inherit: true, rules: [],
        colors: { "editor.background": "#1e1e1e", "editor.foreground": "#d4d4d4", "editorLineNumber.foreground": "#858585", "editorLineNumber.activeForeground": "#c6c6c6", "editorCursor.foreground": "#aeafad", "editor.selectionBackground": "#264f78", "editor.lineHighlightBackground": "#252526", "editorIndentGuide.background": "#404040" }
      });
      monaco.editor.setTheme(initialTheme);

      this.editor = monaco.editor.create(this.host, {
        value: textarea.value || "",
        language: "html",
        theme: initialTheme,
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
        const languages = { "text/html": "html", "text/css": "css", "text/javascript": "javascript", "text/x-csrc": "c", "text/plain": "plaintext" };
        monaco.editor.setModelLanguage(this.editor.getModel(), languages[value] || "plaintext");
      } else if (name === "tabSize") {
        this.editor.getModel().updateOptions({ tabSize: value });
      } else if (name === "lineWrapping") {
        this.editor.updateOptions({ wordWrap: value ? "on" : "off" });
      }
    }
    undo() { this.editor.trigger("kodelith", "undo", null); }
    redo() { this.editor.trigger("kodelith", "redo", null); }
    refresh() { this.editor.layout(); monaco.editor.setTheme(document.body.classList.contains("dark-theme") ? "kodelith-dark" : "kodelith-light"); }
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
      else this.host.addEventListener(type, listener, type === "keydown");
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
