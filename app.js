"use strict";
/* Lesefuchs – Lese-Lern-App (PWA). Alles läuft offline im Browser. */

const ROUND_LEN = 8;          // Aufgaben pro Runde
const PASS = 6;               // so viele ohne Hilfe richtig = 1 Stern
const STARS_TO_UNLOCK = 3;    // Sterne bis zur nächsten Stufe

// ---------- Speicher (IndexedDB, übersteht Updates) ----------
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("lesefuchs", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  get(k) {
    return new Promise((res) => {
      const t = this.db.transaction("kv").objectStore("kv").get(k);
      t.onsuccess = () => res(t.result); t.onerror = () => res(undefined);
    });
  },
  set(k, v) {
    return new Promise((res) => {
      const tx = this.db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(v, k); tx.oncomplete = res; tx.onerror = res;
    });
  },
};

const DEFAULT_STATE = () => ({
  version: 1,
  unlocked: 1,
  stars: {},        // stufe -> Anzahl Sterne
  stats: {},        // wort -> {seen, ok}
  settings: { syllables: true, rate: 0.8, autoSpeak: true },
});
let S = DEFAULT_STATE();
const save = () => DB.set("state", S);

// ---------- Sprache ----------
let deVoice = null;
function pickVoice() {
  const v = speechSynthesis.getVoices();
  deVoice = v.find(x => x.lang === "de-DE" && x.localService) || v.find(x => x.lang.startsWith("de")) || null;
}
if ("speechSynthesis" in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}
function speak(text, rate) {
  if (!("speechSynthesis" in window)) return Promise.resolve();
  return new Promise((res) => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "de-DE";
    if (deVoice) u.voice = deVoice;
    u.rate = rate || S.settings.rate;
    u.onend = res; u.onerror = res;
    speechSynthesis.speak(u);
    setTimeout(res, 4000);
  });
}
const pause = (ms) => new Promise(r => setTimeout(r, ms));
async function speakSyllables(word) {
  for (const s of word.syl) { await speak(s.toLowerCase(), S.settings.rate * 0.8); await pause(150); }
  if (word.syl.length > 1) await speak(word.w);
}

// ---------- Töne ----------
let actx;
function tone(freqs, dur = 0.12) {
  try {
    actx = actx || new AudioContext();
    freqs.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t = actx.currentTime + i * dur;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur * 1.8);
    });
  } catch (e) {}
}
const yay = () => tone([523, 659, 784, 1047], 0.1);
const nope = () => tone([220, 196], 0.15);

// ---------- Hilfsfunktionen ----------
const $ = (sel) => document.querySelector(sel);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  kids.flat().forEach(k => e.append(k instanceof Node ? k : document.createTextNode(k)));
  return e;
}
function wordsUpTo(stageId) { return STAGES.filter(s => s.id <= stageId).flatMap(s => s.words); }
function stageWords(stageId) { return STAGES.find(s => s.id === stageId).words; }

// Wort mit farbigen Silben + Silbenbögen; Tippen auf eine Silbe liest sie vor
function syllableWord(word, onHelp) {
  const box = el("div", { class: "word" + (S.settings.syllables ? " syl-on" : "") });
  word.syl.forEach((s, i) => {
    box.append(el("span", {
      class: "syl s" + (i % 2),
      onclick: (e) => { e.stopPropagation(); onHelp && onHelp(); speak(s.toLowerCase(), S.settings.rate * 0.8); },
    }, s));
  });
  return box;
}

// ---------- Bildschirme ----------
const app = () => $("#app");
function screen(...kids) { const a = app(); a.innerHTML = ""; a.append(...kids); window.scrollTo(0, 0); }

function homeScreen() {
  const path = el("div", { class: "path" });
  STAGES.forEach((st, idx) => {
    const locked = st.id > S.unlocked;
    const stars = Math.min(S.stars[st.id] || 0, STARS_TO_UNLOCK);
    const node = el("button", {
      class: "station" + (locked ? " locked" : "") + (st.id === S.unlocked ? " current" : "") + (idx % 2 ? " right" : " left"),
      onclick: () => { if (locked) { nope(); speak("Diese Stufe ist noch zu."); } else roundScreen(st.id); },
    },
      el("div", { class: "st-icon" }, locked ? "🔒" : st.icon),
      el("div", { class: "st-title" }, "Stufe " + st.id),
      el("div", { class: "st-sub" }, st.title),
      el("div", { class: "st-stars" }, "★".repeat(stars) + "☆".repeat(STARS_TO_UNLOCK - stars)),
    );
    path.append(node);
  });
  screen(
    el("header", { class: "top" },
      el("h1", {}, "🦊 Lesefuchs"),
      el("div", { class: "top-btns" },
        el("button", { class: "icon-btn", onclick: kisteScreen, "aria-label": "Lesekiste" }, "📚"),
        parentButton(),
      ),
    ),
    path,
  );
}

// Eltern-Knopf: 2 Sekunden gedrückt halten
function parentButton() {
  let t;
  const b = el("button", { class: "icon-btn parent", "aria-label": "Eltern (gedrückt halten)" }, "⚙️");
  const start = (e) => { e.preventDefault(); b.classList.add("holding"); t = setTimeout(() => { b.classList.remove("holding"); parentScreen(); }, 2000); };
  const stop = () => { clearTimeout(t); b.classList.remove("holding"); };
  b.addEventListener("pointerdown", start);
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, stop));
  b.addEventListener("contextmenu", e => e.preventDefault());
  return b;
}

// Aufgaben auswählen: schwache Wörter häufiger, ein Teil Wiederholung früherer Stufen
function buildRound(stageId) {
  const cur = stageWords(stageId);
  const old = wordsUpTo(stageId - 1);
  const weight = (w) => { const s = S.stats[w.w]; if (!s || !s.seen) return 3; return 1 + 3 * (1 - s.ok / s.seen); };
  const draw = (pool) => {
    const total = pool.reduce((a, w) => a + weight(w), 0);
    let r = Math.random() * total;
    for (const w of pool) { r -= weight(w); if (r <= 0) return w; }
    return pool[pool.length - 1];
  };
  const tasks = [];
  const types = shuffle(["pic", "pic", "pic", "build", "build", "build", "sound", "sound"]);
  let last = null;
  for (let i = 0; i < ROUND_LEN; i++) {
    let type = types[i];
    let w, guard = 0;
    do {
      w = draw(old.length && Math.random() < 0.3 ? old : cur);
      guard++;
    } while ((w === last || (type === "build" && w.syl.length < 2)) && guard < 30);
    if (type === "build" && w.syl.length < 2) type = "pic";
    tasks.push({ type, w }); last = w;
  }
  return tasks;
}

function roundScreen(stageId) {
  const tasks = buildRound(stageId);
  const run = { stageId, i: 0, clean: 0 };
  const next = () => {
    if (run.i >= tasks.length) return resultScreen(run);
    const t = tasks[run.i];
    const done = (cleanOk) => {
      const s = S.stats[t.w.w] || (S.stats[t.w.w] = { seen: 0, ok: 0 });
      s.seen++; if (cleanOk) { s.ok++; run.clean++; }
      save();
      run.i++;
      setTimeout(next, 900);
    };
    // title = angezeigter Text, spoken = was vorgelesen wird (Standard: title)
    const frame = (title, body, spoken) => { const sayTask = () => speak(spoken || title); screen(
      el("header", { class: "top small" },
        el("button", { class: "icon-btn", onclick: () => { speechSynthesis.cancel(); homeScreen(); }, "aria-label": "Zurück" }, "🏠"),
        el("div", { class: "progress" }, ...tasks.map((_, k) => el("span", { class: "dot" + (k < run.i ? " done" : k === run.i ? " now" : "") }))),
      ),
      el("button", { class: "task-title", onclick: sayTask }, "🔊 " + title),
      body,
    ); if (S.settings.autoSpeak) setTimeout(sayTask, 350); };
    if (t.type === "pic") taskPic(t.w, stageId, frame, done);
    else if (t.type === "build") taskBuild(t.w, stageId, frame, done);
    else taskSound(t.w, stageId, frame, done);
  };
  next();
}

// Aufgabe 1: Wort lesen -> Bild wählen
function taskPic(word, stageId, frame, done) {
  let helped = false, wrong = 0, finished = false;
  const others = shuffle(wordsUpTo(Math.max(stageId, 2)).filter(x => x.img !== word.img && x.w !== word.w)).slice(0, 2);
  const opts = shuffle([word, ...others]);
  const help = () => { helped = true; };
  const grid = el("div", { class: "choices pics" });
  opts.forEach(o => {
    const b = el("button", { class: "choice pic", onclick: () => {
      if (finished) return;
      if (o === word) {
        finished = true; b.classList.add("right"); yay(); speak(word.w);
        done(!helped && wrong === 0);
      } else {
        wrong++; b.classList.add("wrong"); nope();
        setTimeout(() => b.classList.remove("wrong"), 500);
        if (wrong >= 2) { speakSyllables(word); helped = true; }
      }
    } }, o.img);
    grid.append(b);
  });
  frame("Lies das Wort. Welches Bild passt?",
    el("div", { class: "task" },
      syllableWord(word, help),
      el("button", { class: "help-btn", onclick: () => { helped = true; speakSyllables(word); } }, "👂 Vorlesen"),
      grid,
    ));
}

// Aufgabe 2: Silben in die richtige Reihenfolge tippen
function taskBuild(word, stageId, frame, done) {
  let helped = false, wrong = 0, pos = 0;
  const target = el("div", { class: "word build-target" + (S.settings.syllables ? " syl-on" : "") });
  word.syl.forEach((_, i) => target.append(el("span", { class: "syl slot s" + (i % 2) }, "\u00a0")));
  // ab Stufe 3 eine Extra-Silbe zum Ablenken
  const tiles = word.syl.map((s, i) => ({ s, i }));
  if (stageId >= 3) {
    const extra = pick(wordsUpTo(stageId).flatMap(w => w.syl).filter(s => !word.syl.includes(s)));
    if (extra) tiles.push({ s: extra, i: -1 });
  }
  const pool = el("div", { class: "choices tiles" });
  shuffle(tiles).forEach(t => {
    const b = el("button", { class: "choice tile", onclick: () => {
      if (b.disabled) return;
      if (t.s === word.syl[pos]) {
        b.disabled = true; b.classList.add("used");
        const slot = target.children[pos];
        slot.textContent = t.s; slot.classList.add("filled");
        speak(t.s.toLowerCase(), S.settings.rate * 0.8);
        pos++;
        if (pos === word.syl.length) { setTimeout(() => { yay(); speak(word.w); }, 500); done(!helped && wrong === 0); }
      } else {
        wrong++; b.classList.add("wrong"); nope();
        setTimeout(() => b.classList.remove("wrong"), 500);
        if (wrong >= 2) { helped = true; pool.querySelectorAll(".tile").forEach(x => { if (x.textContent === word.syl[pos] && !x.disabled) x.classList.add("hint"); }); }
      }
    } }, t.s);
    pool.append(b);
  });
  const picBtn = el("button", { class: "big-pic", onclick: () => { helped = true; speak(word.w); } }, word.img);
  frame("Baue das Wort aus Silben.", el("div", { class: "task" }, picBtn, el("div", { class: "tap-hint" }, "Tipp aufs Bild zum Anhören"), target, pool));
}

// Aufgabe 3: Wort hören -> Anfangsbuchstaben wählen
// "E" und "Ei" (bzw. A/Au, S/Sch) nie zusammen anbieten – sonst wären beide richtig
const clash = (a, b) => a.startsWith(b) || b.startsWith(a);
function taskSound(word, stageId, frame, done) {
  let wrong = 0, finished = false;
  const letters = shuffle([...new Set(STAGES.filter(s => s.id <= stageId).flatMap(s => s.letters).concat(ALL_FIRSTS.slice(0, 6)))]
    .filter(l => ALL_FIRSTS.includes(l) && l !== word.first && !clash(l, word.first))).slice(0, 2);
  const opts = shuffle([word.first, ...letters]);
  const say = () => speak("Womit fängt " + word.w + " an? " + word.w);
  const intro = "Hör gut hin. Womit fängt " + word.w + " an? " + word.w;
  const grid = el("div", { class: "choices letters" });
  opts.forEach(l => {
    const b = el("button", { class: "choice letter", onclick: () => {
      if (finished) return;
      if (l === word.first) {
        finished = true; b.classList.add("right"); yay();
        speak(word.w + " fängt mit " + l + " an.");
        $(".reveal") && ($(".reveal").textContent = word.w);
        done(wrong === 0);
      } else {
        wrong++; b.classList.add("wrong"); nope(); setTimeout(() => b.classList.remove("wrong"), 500);
        if (wrong >= 2) grid.querySelectorAll(".letter").forEach(x => { if (x.dataset.l === word.first) x.classList.add("hint"); });
        else say();
      }
    } }, l + " " + l.toLowerCase());
    b.dataset.l = l;
    grid.append(b);
  });
  frame("Hör gut hin: Womit fängt es an?",
    el("div", { class: "task" },
      el("button", { class: "big-pic", onclick: say }, word.img),
      el("button", { class: "help-btn", onclick: say }, "🔊 Nochmal hören"),
      el("div", { class: "reveal" }, "\u00a0"),
      grid,
    ), intro);
}

function resultScreen(run) {
  const st = run.stageId;
  const star = run.clean >= PASS;
  let unlockedNow = false;
  if (star) {
    S.stars[st] = (S.stars[st] || 0) + 1;
    if (S.stars[st] >= STARS_TO_UNLOCK && S.unlocked === st && st < STAGES.length) { S.unlocked = st + 1; unlockedNow = true; }
    save();
  }
  const msg = unlockedNow ? "Neue Stufe geschafft!" : star ? "Super! Ein Stern für dich!" : "Gut geübt! Noch eine Runde?";
  speak(msg);
  if (star) yay();
  screen(el("div", { class: "result" },
    el("div", { class: "result-big" + (star ? " pop" : "") }, unlockedNow ? "🏆" : star ? "⭐" : "💪"),
    el("h2", {}, msg),
    el("p", {}, run.clean + " von " + ROUND_LEN + " gleich richtig"),
    el("div", { class: "row" },
      el("button", { class: "btn", onclick: () => roundScreen(st) }, "Nochmal 🔁"),
      el("button", { class: "btn alt", onclick: homeScreen }, "Lernpfad 🗺️"),
    ),
  ));
}

// Lesekiste: alle freigeschalteten Wörter, Tippen = Vorlesen
function kisteScreen() {
  const list = el("div", { class: "kiste" });
  wordsUpTo(S.unlocked).forEach(w => {
    list.append(el("button", { class: "kiste-item", onclick: () => speakSyllables(w) },
      el("span", { class: "kiste-img" }, w.img), syllableWord(w)));
  });
  screen(
    el("header", { class: "top small" },
      el("button", { class: "icon-btn", onclick: homeScreen, "aria-label": "Zurück" }, "🏠"),
      el("h2", {}, "📚 Lesekiste")),
    el("p", { class: "tap-hint" }, "Tippe ein Wort an, dann wird es vorgelesen."),
    list,
  );
}

// Elternbereich
function parentScreen() {
  const weak = Object.entries(S.stats).filter(([, s]) => s.seen >= 2).sort((a, b) => a[1].ok / a[1].seen - b[1].ok / b[1].seen).slice(0, 8);
  const toggle = (key, label) => {
    const c = el("input", { type: "checkbox" }); c.checked = S.settings[key];
    c.onchange = () => { S.settings[key] = c.checked; save(); };
    return el("label", { class: "opt" }, c, " " + label);
  };
  const rate = el("input", { type: "range", min: "0.5", max: "1.2", step: "0.05" }); rate.value = S.settings.rate;
  rate.oninput = () => { S.settings.rate = parseFloat(rate.value); save(); };
  const voiceInfo = deVoice ? deVoice.name + (deVoice.localService ? " (offline)" : " (online)") : "keine deutsche Stimme gefunden";
  const file = el("input", { type: "file", accept: "application/json", style: "display:none" });
  file.onchange = async () => {
    try {
      const data = JSON.parse(await file.files[0].text());
      if (!data || typeof data.unlocked !== "number") throw new Error();
      S = Object.assign(DEFAULT_STATE(), data); await save(); alert("Fortschritt geladen."); parentScreen();
    } catch { alert("Diese Datei passt nicht."); }
  };
  screen(
    el("header", { class: "top small" },
      el("button", { class: "icon-btn", onclick: homeScreen, "aria-label": "Zurück" }, "🏠"),
      el("h2", {}, "Elternbereich")),
    el("section", { class: "parent-box" },
      el("h3", {}, "Fortschritt"),
      el("p", {}, "Freigeschaltet bis Stufe " + S.unlocked + " von " + STAGES.length + "."),
      el("p", {}, "Sterne: " + STAGES.map(s => "Stufe " + s.id + ": " + (S.stars[s.id] || 0)).join(" · ")),
      weak.length ? el("p", {}, "Übt er noch: " + weak.map(([w, s]) => w + " (" + s.ok + "/" + s.seen + ")").join(", ")) : el("p", {}, "Noch zu wenig Daten für eine Auswertung."),
      el("h3", {}, "Einstellungen"),
      toggle("syllables", "Silben farbig mit Bögen zeigen"),
      toggle("autoSpeak", "Aufgaben automatisch vorlesen"),
      el("label", { class: "opt col" }, "Sprechtempo", rate),
      el("p", { class: "small" }, "Stimme: " + voiceInfo),
      el("button", { class: "btn alt", onclick: () => speak("Hallo! Ich bin der Lesefuchs. Ba na ne.") }, "Stimme testen"),
      el("h3", {}, "Stufen"),
      el("div", { class: "row" },
        el("button", { class: "btn alt", onclick: () => { if (S.unlocked < STAGES.length) { S.unlocked++; save(); parentScreen(); } } }, "Nächste Stufe freischalten"),
        el("button", { class: "btn alt", onclick: () => { if (S.unlocked > 1) { S.unlocked--; save(); parentScreen(); } } }, "Eine Stufe zurück"),
      ),
      el("h3", {}, "Sicherung"),
      el("div", { class: "row" },
        el("button", { class: "btn alt", onclick: exportData }, "Exportieren"),
        el("button", { class: "btn alt", onclick: () => file.click() }, "Importieren"), file,
      ),
      el("button", { class: "btn danger", onclick: async () => { if (confirm("Wirklich den ganzen Fortschritt löschen? Das lässt sich nicht rückgängig machen.")) { S = DEFAULT_STATE(); await save(); homeScreen(); } } }, "Alles zurücksetzen"),
      el("p", { class: "small" }, "Version " + APP_VERSION),
    ),
  );
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "lesefuchs-fortschritt-" + new Date().toISOString().slice(0, 10) + ".json" });
  document.body.append(a); a.click(); a.remove();
}

// ---------- Start ----------
const APP_VERSION = "1.1.0";
(async function init() {
  try {
    await DB.open();
    const saved = await DB.get("state");
    if (saved) S = Object.assign(DEFAULT_STATE(), saved, { settings: Object.assign(DEFAULT_STATE().settings, saved.settings) });
  } catch (e) { console.warn("Speicher nicht verfügbar", e); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  homeScreen();
})();
