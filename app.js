"use strict";
/* Lesefuchs – Lese-Lern-App (PWA). Alles läuft offline im Browser. */

const ROUND_LEN = 8;          // Aufgaben pro Runde
const PASS = 6;               // so viele ohne Hilfe richtig = 1 Stern
const HIST = 5;               // die letzten 5 Versuche pro Wort zählen
const MASTER_SHARE = 0.8;     // Wort sitzt: mind. 3 Versuche, davon 80 % gleich richtig
const UNLOCK_SHARE = 0.8;     // nächste Stufe: 80 % der Wörter einer Stufe sitzen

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
      if (!this.db) return res();
      const tx = this.db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(v, k); tx.oncomplete = res; tx.onerror = res;
    });
  },
};

const DEFAULT_SETTINGS = () => ({ syllables: true, rate: 0.85, autoSpeak: true, pauseAfter: 15, pauseLen: 10 });
const DEFAULT_STATE = () => ({
  version: 2,
  unlocked: 1,
  stars: {},          // stufe -> Anzahl Sterne
  stats: {},          // wort/satz -> {seen, ok, hist:[1,0,...]}
  session: { playedMs: 0, pauseUntil: 0, lastPlay: 0 },
  settings: DEFAULT_SETTINGS(),
});
let S = DEFAULT_STATE();
const save = () => DB.set("state", S);

// Alte Spielstände (Version 1) übernehmen
function migrate(saved) {
  const st = Object.assign(DEFAULT_STATE(), saved);
  st.settings = Object.assign(DEFAULT_SETTINGS(), saved.settings || {});
  st.session = Object.assign(DEFAULT_STATE().session, saved.session || {});
  if ((saved.version || 1) < 2) {
    // Verlauf aus den Gesamtzahlen schätzen
    for (const s of Object.values(st.stats)) {
      const n = Math.min(s.seen, HIST);
      const ok = Math.round((s.ok / s.seen) * n);
      s.hist = Array.from({ length: n }, (_, i) => (i < n - ok ? 0 : 1));
    }
    if (st.settings.rate > 1) st.settings.rate = 0.9;
    st.version = 2;
  }
  return st;
}

// ---------- Inhalte ----------
const ITEMS = {}; // schlüssel -> {kind, data, stage}
STAGES.forEach(st => {
  st.words.forEach(w => { ITEMS[w.w] = { kind: "word", data: w, stage: st.id }; });
  (st.sentences || []).forEach(x => { x.text = x.s.replace(/\|/g, ""); ITEMS[x.text] = { kind: "sentence", data: x, stage: st.id }; });
});
const stageItems = (id) => { const st = STAGES.find(s => s.id === id); return [...st.words.map(w => w.w), ...(st.sentences || []).map(x => x.text)]; };
function wordsUpTo(stageId) { return STAGES.filter(s => s.id <= stageId).flatMap(s => s.words); }
function stageWords(stageId) { return STAGES.find(s => s.id === stageId).words; }

function isMastered(key) {
  const s = S.stats[key];
  if (!s || !s.hist || s.hist.length < 3) return false;
  return s.hist.reduce((a, b) => a + b, 0) / s.hist.length >= MASTER_SHARE;
}
function stageMastery(id) {
  const keys = stageItems(id);
  const m = keys.filter(isMastered).length;
  return { m, n: keys.length, done: m >= Math.ceil(keys.length * UNLOCK_SHARE) };
}
function record(key, ok) {
  const s = S.stats[key] || (S.stats[key] = { seen: 0, ok: 0, hist: [] });
  s.hist = s.hist || [];
  s.seen++; if (ok) s.ok++;
  s.hist.push(ok ? 1 : 0); if (s.hist.length > HIST) s.hist.shift();
}

// ---------- Sprache ----------
let deVoice = null;
function pickVoice() {
  const v = speechSynthesis.getVoices();
  deVoice = v.find(x => x.lang === "de-DE" && x.localService) || v.find(x => x.lang.startsWith("de")) || null;
}
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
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
    setTimeout(res, 6000);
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

// Wort mit farbigen Silben + Silbenbögen; Tippen auf eine Silbe liest sie vor
function syllableWord(syls, onHelp, cls = "word") {
  const box = el("div", { class: cls + (S.settings.syllables ? " syl-on" : "") });
  syls.forEach((s, i) => {
    box.append(el("span", {
      class: "syl s" + (i % 2),
      onclick: (e) => { e.stopPropagation(); onHelp && onHelp(); speak(s.replace(/[.,!?]/g, "").toLowerCase(), S.settings.rate * 0.8); },
    }, s));
  });
  return box;
}
// Satz: jedes Wort mit eigenen Silbenfarben
function sentenceView(sen, onHelp) {
  const box = el("div", { class: "sentence" });
  sen.s.split(" ").forEach(w => box.append(syllableWord(w.split("|"), onHelp, "sword")));
  return box;
}

// ---------- Pause ----------
function inPause() { return Date.now() < S.session.pauseUntil; }
// wird nach jeder gelösten Aufgabe aufgerufen, damit Abbrechen per 🏠 nicht an der Pause vorbeiführt
function addPlayTime(ms) {
  if (!S.settings.pauseAfter) return false;
  // nach 30 min ohne Spielen beginnt die Zählung neu
  if (Date.now() - S.session.lastPlay > 30 * 60000) S.session.playedMs = 0;
  // höchstens 2 min pro Aufgabe, falls das Handy unbeachtet liegen bleibt
  S.session.playedMs += Math.min(ms, 2 * 60000);
  S.session.lastPlay = Date.now();
  if (S.session.playedMs >= S.settings.pauseAfter * 60000) {
    S.session.playedMs = 0;
    S.session.pauseUntil = Date.now() + S.settings.pauseLen * 60000;
    return true;
  }
  return false;
}

// ---------- Bildschirme ----------
const app = () => $("#app");
let timer = null;
function screen(...kids) { clearInterval(timer); const a = app(); a.innerHTML = ""; a.append(...kids); window.scrollTo(0, 0); }

function homeScreen() {
  if (inPause()) return pauseScreen();
  const path = el("div", { class: "path" });
  // aktuelle Stufe = erste freigeschaltete, die noch nicht sitzt
  const current = (STAGES.find(st => st.id <= S.unlocked && !stageMastery(st.id).done) || STAGES.find(st => st.id === S.unlocked)).id;
  STAGES.forEach((st, idx) => {
    const locked = st.id > S.unlocked;
    const ms = stageMastery(st.id);
    const node = el("button", {
      class: "station" + (locked ? " locked" : "") + (st.id === current ? " current" : "") + (ms.done ? " mastered" : "") + (idx % 2 ? " right" : " left"),
      onclick: () => { if (locked) { nope(); speak("Diese Stufe ist noch zu."); } else roundScreen(st.id); },
    },
      el("div", { class: "st-icon" }, locked ? "🔒" : st.icon),
      el("div", { class: "st-title" }, "Stufe " + st.id + (ms.done ? " ✅" : "")),
      el("div", { class: "st-sub" }, st.title),
      locked ? "" : el("div", { class: "bar" }, el("div", { class: "bar-in", style: "width:" + Math.round(ms.m / ms.n * 100) + "%" })),
      locked ? "" : el("div", { class: "st-stars" }, "⭐ " + (S.stars[st.id] || 0)),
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

function pauseScreen() {
  const left = el("p", { class: "countdown" });
  const tick = () => {
    const ms = S.session.pauseUntil - Date.now();
    if (ms <= 0) { speak("Der Fuchs ist wieder wach!"); return homeScreen(); }
    const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
    left.textContent = "Noch " + m + ":" + String(s).padStart(2, "0") + " Minuten";
  };
  screen(
    el("header", { class: "top" }, el("h1", {}, "🦊 Lesefuchs"), el("div", { class: "top-btns" }, parentButton())),
    el("div", { class: "result" },
      el("div", { class: "result-big sleep" }, "🦊💤"),
      el("h2", {}, "Der Fuchs macht Pause."),
      el("p", {}, "Du hast toll gelesen! Mach auch eine Pause und spiel etwas anderes."),
      left,
    ),
  );
  tick(); timer = setInterval(tick, 1000);
}

// Eltern-Knopf: 2 Sekunden gedrückt halten, dann Rechenaufgabe
function parentButton() {
  let t;
  const b = el("button", { class: "icon-btn parent", "aria-label": "Eltern (gedrückt halten)" }, "⚙️");
  const start = (e) => { e.preventDefault(); b.classList.add("holding"); t = setTimeout(() => { b.classList.remove("holding"); parentGate(); }, 2000); };
  const stop = () => { clearTimeout(t); b.classList.remove("holding"); };
  b.addEventListener("pointerdown", start);
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, stop));
  b.addEventListener("contextmenu", e => e.preventDefault());
  return b;
}
function parentGate() {
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
  const ans = prompt("Elternbereich: Wie viel ist " + a + " × " + b + "?");
  if (ans !== null && parseInt(ans, 10) === a * b) parentScreen();
}

// Aufgaben auswählen: unsichere Wörter häufiger, ein Teil Wiederholung früherer Stufen
function buildRound(stageId) {
  const st = STAGES.find(s => s.id === stageId);
  const old = wordsUpTo(stageId - 1);
  const weight = (key) => isMastered(key) ? 1 : (S.stats[key] ? 4 : 3);
  const draw = (pool, keyOf) => {
    const total = pool.reduce((a, x) => a + weight(keyOf(x)), 0);
    let r = Math.random() * total;
    for (const x of pool) { r -= weight(keyOf(x)); if (r <= 0) return x; }
    return pool[pool.length - 1];
  };
  const tasks = [];
  if (st.sentences) {
    // Satz-Stufe: 6 Sätze + 2 Wörter zur Wiederholung
    const used = new Set();
    for (let i = 0; i < 6; i++) {
      let x, g = 0;
      do { x = draw(st.sentences, y => y.text); g++; } while (used.has(x) && g < 30);
      used.add(x); tasks.push({ type: "sentence", x, key: x.text });
    }
    for (let i = 0; i < 2; i++) { const w = draw(old, y => y.w); tasks.push({ type: "pic", w, key: w.w }); }
    return shuffle(tasks);
  }
  const cur = st.words;
  const types = shuffle(["pic", "pic", "pic", "build", "build", "build", "sound", "sound"]);
  let last = null;
  for (let i = 0; i < ROUND_LEN; i++) {
    let type = types[i];
    let w, guard = 0;
    do {
      w = draw(old.length && Math.random() < 0.3 ? old : cur, y => y.w);
      guard++;
    } while ((w === last || (type === "build" && w.syl.length < 2) || (type === "sound" && w.noSound)) && guard < 30);
    if (type === "build" && w.syl.length < 2) type = "pic";
    if (type === "sound" && w.noSound) type = "pic";
    tasks.push({ type, w, key: w.w }); last = w;
  }
  return tasks;
}

function roundScreen(stageId) {
  if (inPause()) return pauseScreen();
  const tasks = buildRound(stageId);
  const run = { stageId, i: 0, clean: 0, last: Date.now(), pauseDue: false };
  const next = () => {
    if (run.i >= tasks.length) return resultScreen(run);
    const t = tasks[run.i];
    const done = (cleanOk) => {
      record(t.key, cleanOk); if (cleanOk) run.clean++;
      const now = Date.now();
      // Pause wird sofort fällig (🏠 führt dann zum Pausenbildschirm), die Runde darf aber zu Ende gespielt werden
      if (addPlayTime(now - run.last)) run.pauseDue = true;
      run.last = now;
      save();
      run.i++;
      setTimeout(next, 1100);
    };
    // title = angezeigter Text, spoken = was vorgelesen wird (Standard: title)
    const frame = (title, body, spoken) => {
      const sayTask = () => speak(spoken || title);
      screen(
        el("header", { class: "top small" },
          el("button", { class: "icon-btn", onclick: () => { speechSynthesis.cancel(); homeScreen(); }, "aria-label": "Zurück" }, "🏠"),
          el("div", { class: "progress" }, ...tasks.map((_, k) => el("span", { class: "dot" + (k < run.i ? " done" : k === run.i ? " now" : "") }))),
        ),
        el("button", { class: "task-title", onclick: sayTask }, "🔊 " + title),
        body,
      );
      if (S.settings.autoSpeak) setTimeout(sayTask, 350);
    };
    if (t.type === "pic") taskPic(t.w, stageId, frame, done);
    else if (t.type === "build") taskBuild(t.w, stageId, frame, done);
    else if (t.type === "sound") taskSound(t.w, stageId, frame, done);
    else taskSentence(t.x, stageId, frame, done);
  };
  next();
}

// Aufgabe 1: Wort lesen -> Bild wählen
function taskPic(word, stageId, frame, done) {
  let helped = false, wrong = 0, finished = false;
  const others = shuffle(wordsUpTo(Math.max(Math.min(stageId, 8), 2)).filter(x => x.img !== word.img && x.w !== word.w)).slice(0, 2);
  const opts = shuffle([word, ...others]);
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
      syllableWord(word.syl, () => { helped = true; }),
      el("button", { class: "help-btn", onclick: () => { helped = true; speakSyllables(word); } }, "👂 Wort vorlesen"),
      grid,
    ));
}

// Aufgabe 2: Silben in die richtige Reihenfolge tippen
function taskBuild(word, stageId, frame, done) {
  let helped = false, wrong = 0, pos = 0;
  const target = el("div", { class: "word build-target" + (S.settings.syllables ? " syl-on" : "") });
  word.syl.forEach((_, i) => target.append(el("span", { class: "syl slot s" + (i % 2) }, "\u00a0")));
  const tiles = word.syl.map(s => ({ s }));
  if (stageId >= 3) {
    // Extra-Silbe zum Ablenken – nie eine, die gleich klingt (Na/na)
    const own = word.syl.map(s => s.toLowerCase());
    const extra = pick([...new Set(wordsUpTo(stageId).flatMap(w => w.syl))].filter(s => !own.includes(s.toLowerCase())));
    if (extra) tiles.push({ s: extra });
  }
  const pool = el("div", { class: "choices tiles" });
  shuffle(tiles).forEach(t => {
    const b = el("button", { class: "choice tile", onclick: () => {
      if (b.disabled) return;
      if (t.s.toLowerCase() === word.syl[pos].toLowerCase()) {
        b.disabled = true; b.classList.add("used");
        const slot = target.children[pos];
        slot.textContent = word.syl[pos]; slot.classList.add("filled");
        speak(t.s.toLowerCase(), S.settings.rate * 0.8);
        pos++;
        if (pos === word.syl.length) { setTimeout(() => { yay(); speak(word.w); }, 500); done(!helped && wrong === 0); }
      } else {
        wrong++; b.classList.add("wrong"); nope();
        setTimeout(() => b.classList.remove("wrong"), 500);
        if (wrong >= 2) { helped = true; pool.querySelectorAll(".tile").forEach(x => { if (x.textContent.toLowerCase() === word.syl[pos].toLowerCase() && !x.disabled) x.classList.add("hint"); }); }
      }
    } }, t.s);
    pool.append(b);
  });
  const picBtn = el("button", { class: "big-pic", onclick: () => { helped = true; speak(word.w); } }, word.img);
  frame("Baue das Wort aus Silben.", el("div", { class: "task" }, picBtn, el("div", { class: "tap-hint" }, "Tipp aufs Bild zum Anhören"), target, pool));
}

// Aufgabe 3: Wort hören -> Anfangsbuchstaben wählen
// Diese Paare nie zusammen anbieten – sie klingen am Wortanfang gleich oder beginnen gleich
const SOUND_ALIKE = [["St", "Sch"], ["Sp", "Sch"]];
const clash = (a, b) => a.startsWith(b) || b.startsWith(a) || SOUND_ALIKE.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
function taskSound(word, stageId, frame, done) {
  let wrong = 0, finished = false;
  const letters = shuffle([...new Set(STAGES.filter(s => s.id <= stageId).flatMap(s => s.letters).concat(ALL_FIRSTS.slice(0, 6)))]
    .filter(l => ALL_FIRSTS.includes(l) && l !== word.first && !clash(l, word.first))).slice(0, 2);
  const opts = shuffle([word.first, ...letters]);
  const say = () => speak("Womit fängt " + word.w + " an? " + word.w);
  const grid = el("div", { class: "choices letters" });
  const reveal = el("div", { class: "reveal" }, "\u00a0");
  opts.forEach(l => {
    const b = el("button", { class: "choice letter", onclick: () => {
      if (finished) return;
      if (l === word.first) {
        finished = true; b.classList.add("right"); yay();
        speak(word.w + " fängt mit " + l + " an.");
        reveal.textContent = word.w;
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
      reveal, grid,
    ), "Hör gut hin. Womit fängt " + word.w + " an? " + word.w);
}

// Aufgabe 4: Satz lesen -> Bild wählen (falsche Bilder tauschen genau einen Teil)
function taskSentence(sen, stageId, frame, done) {
  let helped = false, wrong = 0, finished = false;
  const all = STAGES.find(s => s.id === stageId).sentences;
  const [a, b] = sen.img;
  const otherA = shuffle(all.map(x => x.img[0]).filter(x => x !== a))[0];
  const otherB = shuffle(all.map(x => x.img[1]).filter(x => x !== b))[0];
  const opts = shuffle([[a, b, true], [otherA, b, false], [a, otherB, false]]);
  const grid = el("div", { class: "choices pics" });
  opts.forEach(([x, y, ok]) => {
    const btn = el("button", { class: "choice pic duo", onclick: () => {
      if (finished) return;
      if (ok) { finished = true; btn.classList.add("right"); yay(); speak(sen.text); done(!helped && wrong === 0); }
      else {
        wrong++; btn.classList.add("wrong"); nope(); setTimeout(() => btn.classList.remove("wrong"), 500);
        if (wrong >= 2) { helped = true; speak(sen.text, S.settings.rate * 0.8); }
      }
    } }, x + y);
    grid.append(btn);
  });
  frame("Lies den Satz. Welches Bild passt?",
    el("div", { class: "task" },
      sentenceView(sen, () => { helped = true; }),
      el("button", { class: "help-btn", onclick: () => { helped = true; speak(sen.text, S.settings.rate * 0.8); } }, "👂 Satz vorlesen"),
      grid,
    ));
}

function resultScreen(run) {
  const st = run.stageId;
  const star = run.clean >= PASS;
  let unlockedNow = false;
  if (star) S.stars[st] = (S.stars[st] || 0) + 1;
  if (S.unlocked === st && st < STAGES.length && stageMastery(st).done) { S.unlocked = st + 1; unlockedNow = true; }
  const pauseNow = run.pauseDue;
  // die Pause beginnt erst mit dem Rundenende, nicht schon mitten in der Runde
  if (pauseNow) S.session.pauseUntil = Date.now() + S.settings.pauseLen * 60000;
  save();
  const ms = stageMastery(st);
  const msg = unlockedNow ? "Neue Stufe geschafft!" : star ? "Super! Ein Stern für dich!" : "Gut geübt! Noch eine Runde?";
  speak(msg + (pauseNow ? " Jetzt macht der Fuchs eine Pause." : ""));
  if (star) yay();
  const buttons = pauseNow
    ? el("div", { class: "row" }, el("button", { class: "btn", onclick: pauseScreen }, "Pause 💤"))
    : el("div", { class: "row" },
        el("button", { class: "btn", onclick: () => roundScreen(st) }, "Nochmal 🔁"),
        el("button", { class: "btn alt", onclick: homeScreen }, "Lernpfad 🗺️"));
  screen(el("div", { class: "result" },
    el("div", { class: "result-big" + (star ? " pop" : "") }, unlockedNow ? "🏆" : star ? "⭐" : "💪"),
    el("h2", {}, msg),
    el("p", {}, run.clean + " von " + ROUND_LEN + " gleich richtig"),
    el("div", { class: "bar big" }, el("div", { class: "bar-in", style: "width:" + Math.round(ms.m / ms.n * 100) + "%" })),
    el("p", { class: "small-kid" }, ms.done ? "Diese Stufe kannst du! ✅" : "Der Balken wird voll, wenn du die Wörter sicher kannst."),
    buttons,
  ));
}

// Lesekiste: alle freigeschalteten Wörter und Sätze, Tippen = Vorlesen
function kisteScreen() {
  const list = el("div", { class: "kiste" });
  wordsUpTo(S.unlocked).forEach(w => {
    list.append(el("button", { class: "kiste-item", onclick: () => speakSyllables(w) },
      el("span", { class: "kiste-img" }, w.img), syllableWord(w.syl)));
  });
  STAGES.filter(s => s.id <= S.unlocked && s.sentences).forEach(s => s.sentences.forEach(x => {
    list.append(el("button", { class: "kiste-item", onclick: () => speak(x.text, S.settings.rate * 0.85) },
      el("span", { class: "kiste-img" }, x.img.join("")), sentenceView(x)));
  }));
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
  const weak = Object.entries(S.stats).filter(([k, s]) => s.seen >= 2 && ITEMS[k] && !isMastered(k))
    .sort((a, b) => a[1].ok / a[1].seen - b[1].ok / b[1].seen).slice(0, 10);
  const toggle = (key, label) => {
    const c = el("input", { type: "checkbox" }); c.checked = S.settings[key];
    c.onchange = () => { S.settings[key] = c.checked; save(); };
    return el("label", { class: "opt" }, c, " " + label);
  };
  const select = (key, label, values, fmt) => {
    const s = el("select", {}, ...values.map(v => { const o = el("option", { value: String(v) }, fmt(v)); if (S.settings[key] === v) o.selected = true; return o; }));
    s.onchange = () => { S.settings[key] = Number(s.value); save(); };
    return el("label", { class: "opt" }, label + " ", s);
  };
  const rate = el("input", { type: "range", min: "0.5", max: "1.1", step: "0.05" }); rate.value = S.settings.rate;
  const rateVal = el("span", {}, S.settings.rate.toFixed(2));
  rate.oninput = () => { S.settings.rate = parseFloat(rate.value); rateVal.textContent = S.settings.rate.toFixed(2); save(); };
  const voiceInfo = deVoice ? deVoice.name + (deVoice.localService ? " (offline)" : " (online)") : "keine deutsche Stimme gefunden";
  const file = el("input", { type: "file", accept: "application/json", style: "display:none" });
  file.onchange = async () => {
    try {
      const data = JSON.parse(await file.files[0].text());
      if (!data || typeof data.unlocked !== "number") throw new Error();
      S = migrate(data); await save(); alert("Fortschritt geladen."); parentScreen();
    } catch { alert("Diese Datei passt nicht."); }
  };
  const table = el("div", { class: "stage-table" }, ...STAGES.map(s => {
    const m = stageMastery(s.id);
    return el("div", {}, "Stufe " + s.id + " (" + s.title + "): " + m.m + "/" + m.n + " sicher" + (s.id > S.unlocked ? " · zu" : m.done ? " ✅" : ""));
  }));
  screen(
    el("header", { class: "top small" },
      el("button", { class: "icon-btn", onclick: homeScreen, "aria-label": "Zurück" }, "🏠"),
      el("h2", {}, "Elternbereich")),
    el("section", { class: "parent-box" },
      el("h3", {}, "Fortschritt"),
      el("p", { class: "small" }, "Ein Wort gilt als sicher, wenn von den letzten (bis zu 5) Versuchen mindestens 3 gemacht und 80 % gleich richtig waren. Die nächste Stufe öffnet sich, wenn 80 % der Wörter einer Stufe sicher sind."),
      table,
      weak.length ? el("p", {}, "Noch üben: " + weak.map(([w, s]) => w + " (" + s.ok + "/" + s.seen + ")").join(", ")) : el("p", {}, "Noch keine unsicheren Wörter."),
      inPause() ? el("button", { class: "btn alt", onclick: () => { S.session.pauseUntil = 0; save(); homeScreen(); } }, "Pause jetzt beenden") : "",
      el("h3", {}, "Einstellungen"),
      toggle("syllables", "Silben farbig mit Bögen zeigen"),
      toggle("autoSpeak", "Aufgaben automatisch vorlesen"),
      el("label", { class: "opt col" }, el("span", {}, "Sprechtempo ", rateVal, " (empfohlen 0,8–0,9)"), rate),
      select("pauseAfter", "Pause nach", [0, 10, 15, 20, 30], v => v ? v + " Minuten" : "aus"),
      select("pauseLen", "Pausenlänge", [5, 10, 20, 30, 60], v => v + " Minuten"),
      el("p", { class: "small" }, "Stimme: " + voiceInfo),
      el("button", { class: "btn alt", onclick: () => speak("Hallo! Ich bin der Lesefuchs. Ba na ne.") }, "Stimme testen"),
      el("h3", {}, "Stufen"),
      el("div", { class: "row" },
        el("button", { class: "btn alt", onclick: () => { if (S.unlocked < STAGES.length) { S.unlocked++; save(); parentScreen(); } } }, "Nächste Stufe öffnen"),
        el("button", { class: "btn alt", onclick: () => { if (S.unlocked > 1) { S.unlocked--; save(); parentScreen(); } } }, "Eine Stufe schließen"),
      ),
      el("h3", {}, "Sicherung"),
      el("div", { class: "row" },
        el("button", { class: "btn alt", onclick: exportData }, "Exportieren"),
        el("button", { class: "btn alt", onclick: () => file.click() }, "Importieren"), file,
      ),
      el("button", { class: "btn danger", onclick: async () => { if (confirm("Wirklich den ganzen Fortschritt löschen? Das lässt sich nicht rückgängig machen.")) { S = DEFAULT_STATE(); await save(); homeScreen(); } } }, "Alles zurücksetzen"),
      versionLine(),
    ),
  );
}

// Die Versionsnummer steht nur in sw.js und steckt im Cache-Namen „lesefuchs-vX.Y.Z“.
function versionLine() {
  const p = el("p", { class: "small" }, "Version …");
  if (window.caches) caches.keys().then((keys) => {
    const k = keys.find((k) => k.startsWith("lesefuchs-v"));
    p.textContent = k ? "Version " + k.slice("lesefuchs-v".length) : "Version unbekannt (noch nicht offline gespeichert)";
  }).catch(() => {});
  return p;
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "lesefuchs-fortschritt-" + new Date().toISOString().slice(0, 10) + ".json" });
  document.body.append(a); a.click(); a.remove();
}

// ---------- Start ----------
(async function init() {
  try {
    await DB.open();
    const saved = await DB.get("state");
    if (saved) { S = migrate(saved); await save(); }
  } catch (e) { console.warn("Speicher nicht verfügbar", e); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  homeScreen();
})();
