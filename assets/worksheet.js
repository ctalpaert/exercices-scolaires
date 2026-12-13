/* Shared script of every worksheet (see CLAUDE.md): actions menu, answer key button, Enter key, saved work
   (answers and questions drawn stay in this browser; index.html lists them) and helpers.
   Loaded at the end of <body>, before the worksheet's own <script>, which uses window.Worksheet:
   - it makes the fields it needs with Worksheet.answerInput(label, extra);
   - then calls Worksheet.start() (fixed questions), or, for a random worksheet,
     Worksheet.start({ drawVersion, generate, render, isValidDraw }) (see exercices-phrases-mots.html).
     Optional, for work kept in the draw and not in a field (stamps of petits-problemes.html): hasWork() says
     whether there is some; clearWork() empties it on screen and in the draw, without saving (it is also called
     in a read-only preview, when the saved work is deleted elsewhere). */
window.Worksheet = (() => {
  // ---- Actions menu: below 1200px, the toolbar is a sidebar opened and closed by the ☰ button ----
  const toggle = document.querySelector(".menu-toggle");
  const menu = toggle && document.getElementById(toggle.getAttribute("aria-controls"));
  if (menu) {
    const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
    const setOpen = open => {
      if (!open && menu.contains(document.activeElement)) toggle.focus();   // the focus would be lost in the hidden menu
      toggle.setAttribute("aria-expanded", open);
    };
    toggle.addEventListener("click", () => setOpen(!isOpen()));
    // A chosen action closes the menu, to show its effect; so do Escape, a press (mouse, finger) or the focus
    // beside the menu. pointerdown, not click: Safari on iPhone and iPad may send no click for a tap on plain text
    menu.addEventListener("click", e => { if (isOpen() && e.target.closest("a, button")) setOpen(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && isOpen()) setOpen(false); });
    document.addEventListener("pointerdown", e => {
      if (isOpen() && !menu.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    menu.addEventListener("focusout", e => {
      const to = e.relatedTarget;
      if (isOpen() && to && to !== toggle && !menu.contains(to)) setOpen(false);
    });
    // Back to a wide window: the toolbar is shown as usual
    matchMedia("(max-width: 1199.98px)").addEventListener?.("change", () => setOpen(false));

    // The button and the menu stay at the right edge of what the screen shows. On a phone the sheet is wider
    // than the screen: once the pupil zooms out or scrolls sideways, a fixed element stays where it is on the
    // sheet, not on the screen. The visual viewport says which part of the fixed elements' area is visible and
    // at which zoom: worksheet.css places both with these variables (html.viewport-tracked), at a constant size
    const view = window.visualViewport;
    if (view) {
      const root = document.documentElement;
      const track = () => {
        if (!(view.width > 0 && view.height > 0 && view.scale > 0)) return;   // not laid out (hidden frame)
        root.style.setProperty("--view-right", view.offsetLeft + view.width + "px");
        root.style.setProperty("--view-top", view.offsetTop + "px");
        root.style.setProperty("--view-unzoom", String(1 / view.scale));
        root.style.setProperty("--view-screen-width", view.width * view.scale + "px");
        root.style.setProperty("--view-screen-height", view.height * view.scale + "px");
        root.classList.add("viewport-tracked");
      };
      view.addEventListener("resize", track);
      view.addEventListener("scroll", track);
      addEventListener("resize", track);
      addEventListener("pageshow", track);
      // Safari on iPhone and iPad may tell late, or not at all, that the keyboard has opened or closed:
      // read again when the focus moves, once the keyboard has slid, and when the page scrolls.
      // During a pinch the browser moves the page by itself: the button catches up when the events come
      const later = () => { track(); setTimeout(track, 350); };
      document.addEventListener("focusin", later);
      document.addEventListener("focusout", later);
      addEventListener("scroll", track, { passive: true });
      addEventListener("orientationchange", later);
      track();
    }
  }

  // ---- Answer key and keyboard ----
  document.getElementById("btn-answers")?.addEventListener("click", e => {
    const on = document.body.classList.toggle("show-answers");
    e.currentTarget.setAttribute("aria-pressed", on);
    e.currentTarget.textContent = on ? "Masquer le corrigé" : "Afficher le corrigé";
  });
  // Enter moves to the next input field, like Tab
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.classList.contains("answer-input")) return;
    e.preventDefault();
    const fields = [...document.querySelectorAll(".answer-input")];
    fields[fields.indexOf(e.target) + 1]?.focus();
  });

  // ---- Helpers for the worksheet's script ----
  // Imported work is untrusted: every drawn string is escaped before going into the HTML
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isText = (s, max) => typeof s === "string" && s.length > 0 && s.length <= max;
  const isList = (a, n, ok) => Array.isArray(a) && a.length === n && a.every(ok);

  // Transparent keyboard input field, laid over the area where the pupil writes
  // (label escaped: it may contain a drawn word)
  const answerInput = (label, extra = "") => `<input class="answer-input" type="text" aria-label="${esc(label)}"${extra}`
    + ` autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">`;

  const rand = n => Math.floor(Math.random() * n);
  const shuffle = list => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const sample = (list, k) => shuffle(list).slice(0, k);

  // ---- Saved work: answers (and drawn questions) stay in this browser; index.html lists them ----
  // Key: path of the worksheet from the site root, as in catalog.js ("arbres.html", "Arbres/x.html"),
  // found from the back link: same key on GitHub Pages (even without ".html"), on a local server or from disk
  const storageKey = (() => {
    try {
      const root = decodeURIComponent(new URL(".", document.querySelector(".back-link").href).pathname);
      let path = decodeURIComponent(location.pathname);
      path = path.startsWith(root) ? path.slice(root.length) : path.slice(path.lastIndexOf("/") + 1);
      return `exercices-scolaires:${path.endsWith(".html") ? path : `${path}.html`}`;
    } catch (e) { return null; }
  })();
  const storage = (() => { try { return storageKey ? window.localStorage : null; } catch (e) { return null; } })();
  // Preview in index.html (#preview, or any same-origin frame): show the saved work, never change it
  const readOnly = location.hash === "#preview" || !!window.frameElement;
  let lastJson = null;   // last value read or written here, to notice changes made elsewhere

  function readWork() {
    if (!storage) return null;
    try {
      lastJson = storage.getItem(storageKey);
      const work = JSON.parse(lastJson);
      return work && work.v === 1 && Array.isArray(work.fields) ? work : null;
    } catch (e) { return null; }   // storage blocked, or not JSON
  }

  function writeWork(work) {
    if (readOnly || !storage) return;
    try {
      const json = work ? JSON.stringify({ v: 1, updated: new Date().toISOString(), ...work }) : null;
      if (json) storage.setItem(storageKey, json);
      else storage.removeItem(storageKey);
      lastJson = json;
    } catch (e) { /* storage full or blocked: the worksheet works as before */ }
  }

  const answerFields = () => [...document.querySelectorAll(".answer-input")];
  // Work kept outside the fields (stamps of petits-problemes.html) counts as an answer: options.hasWork()
  const hasAnswers = () => answerFields().some(f => f.value.trim()) || !!(options && options.hasWork && options.hasWork());
  const answerList = () => answerFields().map(f => [f.getAttribute("aria-label"), f.value]);

  // Each field takes back the first unused saved answer with the same aria-label,
  // so the answers survive a field added or removed elsewhere in the worksheet
  function restoreAnswers(work) {
    const saved = (work ? work.fields : []).filter(a => Array.isArray(a) && typeof a[0] === "string" && typeof a[1] === "string");
    answerFields().forEach(f => {
      const k = saved.findIndex(([label]) => label === f.getAttribute("aria-label"));
      f.value = k < 0 ? "" : saved.splice(k, 1)[0][1];
    });
  }

  let options = null;   // what Worksheet.start() received; random worksheet: drawVersion, generate, render, isValidDraw
  let draw = null;      // random worksheet: the questions on screen, as plain data (see generate())

  // Fixed questions: nothing is kept once every field is empty. Random worksheet: the questions drawn
  // are saved with the answers (drawVersion: change it when the shape or meaning of the draw changes,
  // older saves then get new questions)
  function saveWork() {
    // work: true when the draw holds work of the pupil (stamps), so that index.html counts it as an answer
    if (options.generate) writeWork({
      fields: answerList(), draw, drawVersion: options.drawVersion,
      ...(options.hasWork && options.hasWork() ? { work: true } : {}),
    });
    else writeWork(hasAnswers() ? { fields: answerList() } : null);
  }

  // Saved questions and answers come back; without usable saved questions, new ones are drawn and saved at once
  function loadWork() {
    const work = readWork();
    if (!options.generate) return restoreAnswers(work);
    const saved = work && work.drawVersion === options.drawVersion && options.isValidDraw(work.draw) ? work.draw : null;
    if (saved && JSON.stringify(saved) !== JSON.stringify(draw)) {
      try { options.render(saved); draw = saved; } catch (e) { draw = null; }
    }
    if (!draw) {
      options.render(draw = options.generate());
      saveWork();
    } else {
      // Deleted elsewhere: same questions, empty answers; the work kept in the draw goes too (nothing is written)
      if (!saved && options.clearWork) options.clearWork();
      restoreAnswers(saved && work);
    }
  }

  // Called once by the worksheet, after it has made its fields: never save before restoring
  function start(settings = {}) {
    if (options) return;
    options = settings;

    if (options.generate) document.getElementById("btn-new")?.addEventListener("click", () => {
      if (hasAnswers() && !confirm("Tes réponses seront effacées. Tirer de nouveaux exercices ?")) return;
      options.render(draw = options.generate());
      saveWork();
    });
    document.addEventListener("input", e => { if (e.target.classList.contains("answer-input")) saveWork(); });
    document.getElementById("btn-clear")?.addEventListener("click", () => {
      if (hasAnswers() && !confirm("Effacer toutes tes réponses ?")) return;
      answerFields().forEach(f => { f.value = ""; });
      if (options.clearWork) options.clearWork();   // the worksheet empties what it keeps outside the fields
      saveWork();
    });
    // Saved work changed in another tab, or in the dialog of index.html
    window.addEventListener("storage", e => {
      if (storage && e.storageArea === storage && (e.key === storageKey || e.key === null)) loadWork();
    });
    // Back on this page from the back/forward cache: take the changes made in the meantime
    window.addEventListener("pageshow", e => {
      if (!e.persisted || !storage) return;
      try { if (storage.getItem(storageKey) !== lastJson) loadWork(); } catch (err) { /* storage blocked */ }
    });

    loadWork();
  }

  return {
    esc, isText, isList, answerInput, rand, shuffle, sample, start,
    save: () => { if (options) saveWork(); },   // random worksheet: after changing the draw on screen
    get draw() { return draw; },
  };
})();
