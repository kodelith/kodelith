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
        fontFamily: window.KODELITH_EDITOR_FONT_FAMILY || "'Droid Sans Mono', monospace",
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
        acceptSuggestionOnEnter: "off",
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

        // Restore Kodelith's original contextual autocomplete lists, now rendered
        // in Monaco's native suggestion widget instead of the removed textarea popup.
        const htmlTags = ("a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr svg path g circle rect line polyline polygon defs use symbol text foreignObject").split(" ");
        const globalAttrs = ("accesskey autocapitalize autofocus class contenteditable data- dir draggable enterkeyhint hidden id inert inputmode is itemid itemprop itemref itemscope itemtype lang nonce part popover role slot spellcheck style tabindex title translate virtualkeyboardpolicy writingsuggestions aria-activedescendant aria-atomic aria-autocomplete aria-busy aria-checked aria-colcount aria-colindex aria-colspan aria-controls aria-current aria-describedby aria-details aria-disabled aria-errormessage aria-expanded aria-haspopup aria-hidden aria-invalid aria-keyshortcuts aria-label aria-labelledby aria-level aria-live aria-modal aria-multiline aria-multiselectable aria-orientation aria-owns aria-placeholder aria-posinset aria-pressed aria-readonly aria-relevant aria-required aria-roledescription aria-rowcount aria-rowindex aria-rowspan aria-selected aria-setsize aria-sort aria-valuemax aria-valuemin aria-valuenow aria-valuetext").split(" ");
        const eventAttrs = ("onabort onafterprint onanimationend onanimationiteration onanimationstart onauxclick onbeforeinput onbeforematch onbeforeprint onbeforetoggle onbeforeunload onblur oncanplay oncanplaythrough onchange onclick onclose oncontextmenu oncopy oncuechange oncut ondblclick ondrag ondragend ondragenter ondragleave ondragover ondragstart ondrop ondurationchange onemptied onended onerror onfocus onformdata onhashchange oninput oninvalid onkeydown onkeypress onkeyup onlanguagechange onload onloadeddata onloadedmetadata onloadstart onmessage onmessageerror onmousedown onmouseenter onmouseleave onmousemove onmouseout onmouseover onmouseup onoffline ononline onpagehide onpageshow onpaste onpause onplay onplaying onpopstate onprogress onratechange onreset onresize onscroll onsecuritypolicyviolation onseeked onseeking onselect onslotchange onstalled onstorage onsubmit onsuspend ontimeupdate ontoggle onunhandledrejection onunload onvolumechange onwaiting onwheel onpointerdown onpointermove onpointerup onpointercancel onpointerenter onpointerleave onpointerover onpointerout ontouchstart ontouchmove ontouchend ontouchcancel ontransitionend").split(" ");
        const tagAttrs = {
          a:"href target download ping rel hreflang type referrerpolicy",
          area:"alt coords download href hreflang ping referrerpolicy rel shape target",
          audio:"autoplay controls controlslist crossorigin loop muted preload src",
          base:"href target",
          button:"autofocus disabled form formaction formenctype formmethod formnovalidate formtarget name popovertarget popovertargetaction type value",
          canvas:"height width",
          data:"value",
          del:"cite datetime",
          details:"name open",
          dialog:"open",
          embed:"height src type width",
          fieldset:"disabled form name",
          form:"accept-charset action autocomplete enctype method name novalidate rel target",
          iframe:"allow allowfullscreen height loading name referrerpolicy sandbox src srcdoc width",
          img:"alt crossorigin decoding fetchpriority height ismap loading referrerpolicy sizes src srcset usemap width",
          input:"accept alt autocomplete autofocus capture checked dirname disabled form formaction formenctype formmethod formnovalidate formtarget height list max maxlength min minlength multiple name pattern placeholder readonly required size src step type value width",
          ins:"cite datetime",
          label:"for form",
          li:"value",
          link:"as crossorigin disabled fetchpriority href hreflang imagesizes imagesrcset integrity media referrerpolicy rel sizes type",
          map:"name",
          meta:"charset content http-equiv media name",
          meter:"high low max min optimum value",
          object:"data form height name type usemap width",
          ol:"reversed start type",
          optgroup:"disabled label",
          option:"disabled label selected value",
          output:"for form name",
          param:"name value",
          progress:"max value",
          script:"async blocking crossorigin defer fetchpriority integrity nomodule referrerpolicy src type",
          select:"autocomplete autofocus disabled form multiple name required size",
          source:"height media sizes src srcset type width",
          textarea:"autocomplete autofocus cols dirname disabled form maxlength minlength name placeholder readonly required rows wrap",
          td:"colspan headers rowspan",
          th:"abbr colspan headers rowspan scope",
          time:"datetime",
          track:"default kind label src srclang",
          video:"autoplay controls controlslist crossorigin height loop muted playsinline poster preload src width",
          svg:"height viewBox width xmlns fill stroke role",
          path:"d fill pathLength stroke stroke-width",
          circle:"cx cy r fill stroke stroke-width",
          rect:"height rx ry width x y fill stroke",
          div:"class id role style",
          section:"class id aria-label"
        };
        const cssProps = ("accent-color align-content align-items align-self animation appearance aspect-ratio backdrop-filter background background-color background-image background-position background-repeat background-size border border-bottom border-color border-radius border-style border-width bottom box-shadow box-sizing color column-gap content cursor display fill filter flex flex-basis flex-direction flex-flow flex-grow flex-shrink flex-wrap float font font-family font-size font-style font-weight gap grid grid-area grid-template grid-template-columns grid-template-rows height inset justify-content justify-items left letter-spacing line-height list-style margin margin-bottom margin-left margin-right margin-top max-height max-width min-height min-width object-fit opacity order outline overflow overflow-x overflow-y padding padding-bottom padding-left padding-right padding-top place-items position right row-gap text-align text-decoration text-overflow text-transform top transform transition user-select vertical-align visibility white-space width word-break z-index").split(" ");
        const cssValues = ("auto none normal inherit initial unset revert block inline inline-block flex inline-flex grid inline-grid contents hidden visible relative absolute fixed sticky static center start end space-between space-around space-evenly stretch baseline solid dashed dotted transparent currentColor cover contain repeat no-repeat pointer default not-allowed wrap nowrap column row bold italic uppercase lowercase capitalize border-box content-box").split(" ");
        const jsWords = ("addEventListener alert Array async await Boolean break case catch class clearInterval clearTimeout console const continue Date debugger document DOMException else Error export false fetch File FileReader finally for forEach function history if import Infinity innerHeight innerWidth isNaN JSON let location Map Math NaN navigator new null Number Object parseFloat parseInt Promise querySelector querySelectorAll requestAnimationFrame return Set setInterval setTimeout String switch this throw true try typeof undefined URL URLSearchParams window while createElement getElementById getAttribute setAttribute append appendChild classList contains add remove toggle dataset innerHTML innerText textContent value style preventDefault stopPropagation target currentTarget closest matches map filter reduce find findIndex includes indexOf join split slice substring trim toLowerCase toUpperCase replace replaceAll test match exec push pop shift unshift sort reverse entries keys values from assign stringify parse log info warn error").split(" ");
        const cWords = ("auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while printf scanf malloc calloc realloc free strlen strcmp strcpy memcpy fopen fclose fread fwrite NULL size_t FILE bool true false").split(" ");
        const completionKind = monaco.languages.CompletionItemKind;
        const customProvider = language => ({
          triggerCharacters: language === "html" ? ["<", " ", "=", ..."abcdefghijklmnopqrstuvwxyz"] : language === "css" ? [":", "-", " "] : [".", "("],
          provideCompletionItems(model, position) {
            const line = model.getLineContent(position.lineNumber);
            const before = model.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column });
            const word = model.getWordUntilPosition(position);
            let prefix = word.word.toLowerCase();
            let candidates = [];
            let detail = language.toUpperCase();
            let fromColumn = word.startColumn;
            if (language === "html") {
              const open = before.match(/<([a-z][a-z0-9:-]*)\b([^<>]*)$/i);
              if (open && !before.endsWith("</") && /\s/.test(open[2]) && (open[2].match(/["\']/g)||[]).length % 2 === 0) {
                const attr = open[2].match(/(?:^|\s)([a-z_:][-a-z0-9_:.]*)$/i);
                prefix = attr ? attr[1].toLowerCase() : "";
                if (!attr && !/\s$/.test(open[2])) return { suggestions: [] };
                if (attr) fromColumn = position.column - attr[1].length;
                candidates = [...new Set([...globalAttrs, ...eventAttrs, ...(tagAttrs[open[1].toLowerCase()]||"").split(" ").filter(Boolean)])];
                detail = "HTML attribute";
              } else {
                const tag = before.match(/<([a-z][a-z0-9-]*)?$/i);
                if (tag && !before.endsWith("</")) {
                  prefix = (tag[1]||"").toLowerCase();
                  fromColumn = position.column - prefix.length;
                  candidates = htmlTags;
                  detail = "HTML element";
                } else if (!/<[^>]*$/.test(before)) {
                  // Also offer common HTML elements when the user types a tag
                  // name directly (for example "d" -> "div"), like VS Code.
                  prefix = word.word.toLowerCase();
                  fromColumn = word.startColumn;
                  candidates = htmlTags;
                  detail = "HTML element";
                } else {
                  return { suggestions: [] };
                }
              }
            } else if (language === "css") {
              const colon = before.match(/([a-z-]+)\s*:\s*([a-z-]*)$/i);
              if (colon) {
                prefix = (colon[2]||"").toLowerCase();
                fromColumn = position.column - prefix.length;
                candidates = cssValues;
                detail = "CSS value";
              } else {
                const inBlock = (before.match(/\{/g)||[]).length > (before.match(/\}/g)||[]).length;
                candidates = inBlock ? cssProps : ["*","html","body",":root",":hover",":focus",":active",":before",":after",":first-child",":last-child","@media","@keyframes","@supports","@import","@font-face","div","section","main","header","footer","nav","button","input","a","img","ul","li"];
                detail = inBlock ? "CSS property" : "CSS selector";
              }
            } else if (language === "cpp") {
              candidates = cWords;
              detail = "C / C++";
            } else {
              const member = before.match(/\.([A-Za-z_$][\w$]*)?$/);
              if (member) {
                prefix = (member[1]||"").toLowerCase();
                fromColumn = position.column - prefix.length;
                candidates = jsWords.filter(item => !/^(?:const|let|var|return|if|else|for|while|function|class|new|throw|try|catch|switch|case|break|continue|import|export|await|async)$/.test(item));
                detail = "JavaScript member";
              } else {
                candidates = jsWords;
                detail = "JavaScript";
              }
            }
            const popular = ["div","p","span","a","img","button","h1","h2","h3","section","header","footer","nav","main","ul","li","input","form","label","article","video","table","script","style"];
            const filtered = [...new Set(candidates)].filter(item => item.toLowerCase().startsWith(prefix)).sort((a,b) => {
              const exactA = a.toLowerCase() === prefix, exactB = b.toLowerCase() === prefix;
              if (exactA !== exactB) return exactA ? -1 : 1;
              if (language === "html" && detail === "HTML element") {
                const ai = popular.indexOf(a.toLowerCase()), bi = popular.indexOf(b.toLowerCase());
                if (ai !== bi) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
              }
              return a.localeCompare(b);
            }).slice(0, 45);
            const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: fromColumn, endColumn: position.column };
            const optimized = (() => {
              try { return localStorage.getItem("kodelith-optimized-autocomplete") !== "false"; }
              catch { return true; }
            })();
            const voidTags = new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
            const snippetRule = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
            return { suggestions: filtered.map((label,index) => {
              const isHtmlTag = language === "html" && detail === "HTML element";
              let insertText = label;
              let insertTextRules;
              let kind = detail.includes("attribute") ? completionKind.Property : detail.includes("value") ? completionKind.Value : completionKind.Keyword;
              if (isHtmlTag) {
                kind = completionKind.Snippet;
                insertTextRules = snippetRule;
                const bracketAlreadyTyped = /<[a-z][a-z0-9:-]*$/i.test(before);
                if (label.toLowerCase() === "img") {
                  insertText = bracketAlreadyTyped ? 'img src="$1" alt="$2">' : '<img src="$1" alt="$2">';
                } else if (voidTags.has(label.toLowerCase())) {
                  insertText = bracketAlreadyTyped ? label + ">" : "<" + label + ">";
                } else {
                  const linePrefix = line.slice(0, position.column - 1);
                  const lineSuffix = line.slice(position.column - 1);
                  const abbreviationStart = bracketAlreadyTyped ? fromColumn - 1 : fromColumn;
                  const standalone = /^\s*$/.test(line.slice(0, abbreviationStart - 1)) && /^\s*$/.test(lineSuffix);
                  const indent = (line.match(/^\s*/) || [""])[0];
                  const opening = bracketAlreadyTyped ? label + ">" : "<" + label + ">";
                  // Optimized completion expands a standalone HTML element as a
                  // a three-line block, keeping both tags aligned and the cursor inside.
                  insertText = optimized && standalone
                    ? opening + "\n" + indent + "  $0\n" + indent + "</" + label + ">"
                    : opening + "$0</" + label + ">";
                }
              }
              return {
                label, kind, insertText, insertTextRules, detail, range,
                sortText: String(index).padStart(3,"0") + "_" + label
              };
            }) };
          }
        });
        ["html","css","javascript","cpp"].forEach(language => {
          monaco.languages.registerCompletionItemProvider(language, customProvider(language));
        });
      }

      this.editor.onKeyDown(event => {
        const model = this.editor.getModel();
        if (event.keyCode !== monaco.KeyCode.Tab) return;
        const selection = this.editor.getSelection();
        const position = this.editor.getPosition();
        if (!selection || !selection.isEmpty()) return;
        const line = model.getLineContent(position.lineNumber);
        const before = line.slice(0, position.column - 1);
        const after = line.slice(position.column - 1);
        const languageId = model.getLanguageId();

        // CSS selector expansion: .card + Tab -> a properly indented rule block.
        // Only expand a standalone selector outside an existing declaration block.
        if (languageId === "css") {
          const opens = (model.getValueInRange({startLineNumber:1,startColumn:1,endLineNumber:position.lineNumber,endColumn:position.column}).match(/\{/g)||[]).length;
          const closes = (model.getValueInRange({startLineNumber:1,startColumn:1,endLineNumber:position.lineNumber,endColumn:position.column}).match(/\}/g)||[]).length;
          const selector = before.trim();
          const selectorStart = before.length - selector.length;
          const selectorPart = "(?:[A-Za-z_*][\\w-]*|[.#][\\w-]+|\\*|:[\\w-]+|\\[[^\\]]+\\])(?:[.#][\\w-]+|:[\\w-]+|\\[[^\\]]+\\])*";
          const validSelector = Boolean(selector) && selector.length <= 240 && !/[{};]/.test(selector) &&
            new RegExp("^" + selectorPart + "(?:\\s*(?:[>+~]\\s*|,\\s*|\\s+)" + selectorPart + ")*$", "i").test(selector);
          if (opens === closes && validSelector && /^\s*$/.test(after) && /^\s*$/.test(before.slice(0,selectorStart))) {
            const indent = (line.match(/^\s*/)||[""])[0];
            const block = selector + " {\n" + indent + "  \n" + indent + "}";
            const startColumn = selectorStart + 1;
            this.editor.executeEdits("kodelith-css-selector-tab", [{
              range: new monaco.Range(position.lineNumber,startColumn,position.lineNumber,position.column),
              text: block,
              forceMoveMarkers: true
            }]);
            this.editor.setPosition(new monaco.Position(position.lineNumber+1,indent.length+3));
            event.preventDefault(); event.stopPropagation(); return;
          }
        }
        if (languageId !== "html") return;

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
          const match = before.match(/(?:^|\s)((?:[A-Za-z][\w:-]*)?(?:[.#][\w-]+)+(?:\s+[A-Za-z][\w:-]*)?(?:\*\d+)?)$/);
          if (match) {
            const abbreviation = match[1], abbreviationStart = before.length - abbreviation.length;
            const parts = abbreviation.split(/\s+/);
            const parsed = parts[0].replace(/\*\d+$/,"").match(/^([A-Za-z][\w:-]*)?((?:[.#][\w-]+)+)$/);
            if (parsed) {
              const tag = parts[1] || parsed[1] || "div", selectors = parsed[2];
              const id = (selectors.match(/#([\w-]+)/)||[])[1];
              const classes = [...selectors.matchAll(/\.([\w-]+)/g)].map(item=>item[1]);
              const attributes = (id ? ' id="' + id + '"' : "") + (classes.length ? ' class="' + classes.join(" ") + '"' : "");
              const count = Math.max(1,Math.min(50,Number((abbreviation.match(/\*(\d+)$/)||[])[1]||1)));
              const voidTags = new Set(["area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr"]);
              const indent = (line.match(/^\s*/)||[""])[0], after = line.slice(position.column-1);
              const standalone = /^\s*$/.test(before.slice(0,abbreviationStart)) && /^\s*$/.test(after);
              const optimized = (() => {
                try { return localStorage.getItem("kodelith-optimized-autocomplete") !== "false"; }
                catch { return true; }
              })();
              let block, offset;
              if(tag.toLowerCase()==="img"){block='<img'+attributes+' src="" alt="">';offset=block.indexOf('src="')+5;}
              else if(voidTags.has(tag.toLowerCase())){block="<"+tag+attributes+">";offset=block.length;}
              else if(standalone && optimized){block="<"+tag+attributes+">\n"+indent+"  \n"+indent+"</"+tag+">";offset=block.indexOf("\n")+1+indent.length+2;}
              else{block="<"+tag+attributes+"></"+tag+">";offset=("<"+tag+attributes+">").length;}
              const expanded=Array.from({length:count},()=>block).join("\n"+indent);
              const startColumn=position.column-abbreviation.length;
              const startOffset=model.getOffsetAt({lineNumber:position.lineNumber,column:startColumn});
              this.editor.executeEdits("kodelith-emmet-tab",[{range:new monaco.Range(position.lineNumber,startColumn,position.lineNumber,position.column),text:expanded,forceMoveMarkers:true}]);
              if (block.includes("\n") && standalone) this.editor.setPosition(new monaco.Position(position.lineNumber+1, indent.length+3));
              else this.editor.setPosition(model.getPositionAt(startOffset+offset));
              event.preventDefault();event.stopPropagation();return;
            }
          }
        }

        // Let Monaco handle normal Tab indentation and accept visible suggestions.
      });

      // Open HTML suggestions immediately after typed letters (for example, "d" -> "div").
      // This explicitly requests the native Monaco list instead of relying only on
      // provider trigger-character behavior, which can vary across editor setups.
      this.editor.onDidType(text => {
        const model = this.editor.getModel();
        if (model && model.getLanguageId() === "html" && /^[a-z]$/i.test(text)) {
          this.editor.trigger("kodelith-html-autocomplete", "editor.action.triggerSuggest", {});
        }
      });

      // Tab accepts the highlighted completion only while Monaco suggestions are visible.
      this.editor.addAction({
        id: "kodelith-accept-suggestion-with-tab",
        label: "Accept autocomplete suggestion",
        keybindings: [monaco.KeyCode.Tab],
        precondition: "suggestWidgetVisible",
        run: editor => editor.trigger("kodelith-autocomplete", "acceptSelectedSuggestion", {})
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

    addEventListener(type, listener, options = false) {
      if (typeof listener !== "function") return;
      // Bridge the DOM-style API used by the app shell to Monaco's actual editor host.
      // Capture keydown before Monaco handles Tab so app-level shortcuts remain reliable.
      this.host.addEventListener(type, listener, type === "keydown" ? true : options);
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
