#!/usr/bin/env node
// Prüft words.js: Silben, Anlaute und ob jedes Wort nur Laute nutzt,
// die bis zu seiner Stufe schon gelernt wurden.
// Aufruf: node tools/check-words.js   (läuft auch automatisch auf GitHub)
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const file = path.join(__dirname, "..", "words.js");
const { STAGES, ALL_FIRSTS } = vm.runInNewContext(
  fs.readFileSync(file, "utf8") + "\n;({ STAGES, ALL_FIRSTS });", {}, { filename: "words.js" });

const VOWELS = new Set(["a", "e", "i", "o", "u", "ä", "ö", "ü", "ei", "ai", "au", "eu", "äu", "ie"]);
// Laute aus mehreren Buchstaben, längste zuerst. St/Sp zählen nur am Silbenanfang.
const UNITS = ["sch", "ch", "ck", "ng", "pf", "ei", "ai", "au", "eu", "äu", "ie", "qu"];
const START_UNITS = ["st", "sp"];
// Ein Doppelbuchstabe ist kein neuer Laut (Sonne, Ball, Lolli).

function graphemes(syl) {
  const s = syl.toLowerCase();
  const out = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    const u = (i === 0 ? START_UNITS.find(x => rest.startsWith(x)) : null) || UNITS.find(x => rest.startsWith(x));
    if (u) { out.push(u); i += u.length; continue; }
    if (s[i] === s[i - 1] && !VOWELS.has(s[i])) { i++; continue; } // Doppelkonsonant
    out.push(s[i]); i++;
  }
  return out;
}

// Zwei Konsonanten am Silbenanfang (Kr, Bl, Schn …) gelten als eigener Lernschritt.
// Sie sind erlaubt, sobald eine Stufe so eine Verbindung in "letters" einführt.
function startCluster(g) {
  return g.length > 1 && !VOWELS.has(g[0]) && !VOWELS.has(g[1]) ? g[0] + g[1] : null;
}
const isClusterLetter = (l) => { const g = graphemes(l); return g.length === 2 && !!startCluster(g); };

const errors = [], warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const known = new Set();
let clustersKnown = false;
const seenWords = new Map(), seenImgs = new Map();

function checkSounds(where, syls, stage) {
  for (const syl of syls) {
    const g = graphemes(syl.replace(/[.,!?]/g, ""));
    const missing = g.filter(x => !known.has(x));
    if (missing.length) err(where, `Laut ${[...new Set(missing)].map(x => `„${x}“`).join(", ")} in „${syl}“ ist bis Stufe ${stage.id} noch nicht gelernt`);
    const cl = startCluster(g);
    if (cl && !clustersKnown) err(where, `„${syl}“ beginnt mit der Verbindung „${cl}“, die erst später geübt wird`);
  }
}

for (const st of STAGES) {
  for (const l of st.letters) {
    for (const g of graphemes(l)) known.add(g);
    known.add(l.toLowerCase());
    if (isClusterLetter(l)) clustersKnown = true;
  }
  const S = `Stufe ${st.id}`;
  if (!st.sentences && st.words.length < 6) warn(S, `nur ${st.words.length} Wörter (empfohlen: mindestens 6)`);

  for (const w of st.words) {
    const W = `${S}, „${w.w}“`;
    if (seenWords.has(w.w)) err(W, `doppelt (auch in Stufe ${seenWords.get(w.w)})`);
    seenWords.set(w.w, st.id);
    if (seenImgs.has(w.img)) warn(W, `gleiches Bild wie „${seenImgs.get(w.img)}“`);
    seenImgs.set(w.img, w.w);

    if (!Array.isArray(w.syl) || !w.syl.length) { err(W, "keine Silben"); continue; }
    if (w.syl.join("") !== w.w) err(W, `Silben ${w.syl.join("-")} ergeben nicht „${w.w}“`);
    if (w.syl.some(s => !/[aeiouäöüy]/i.test(s))) err(W, `eine Silbe hat keinen Vokal: ${w.syl.join("-")}`);

    if (!ALL_FIRSTS.includes(w.first)) err(W, `Anlaut „${w.first}“ fehlt in ALL_FIRSTS`);
    const g0 = graphemes(w.syl[0])[0];
    if (g0 !== String(w.first).toLowerCase()) err(W, `Anlaut ist „${w.first}“, das Wort beginnt aber mit „${g0}“`);

    checkSounds(W, w.syl, st);
  }

  for (const x of st.sentences || []) {
    const T = `${S}, Satz „${x.s.replace(/\|/g, "")}“`;
    if (!Array.isArray(x.img) || x.img.length !== 2) err(T, "img braucht genau zwei Bilder [wer, was]");
    checkSounds(T, x.s.split(" ").flatMap(w => w.split("|")), st);
  }
}

warnings.forEach(m => console.log("Hinweis  " + m));
errors.forEach(m => console.log("FEHLER   " + m));
const n = STAGES.reduce((a, s) => a + s.words.length + (s.sentences || []).length, 0);
console.log(errors.length ? `\n${errors.length} Fehler in words.js.` : `\nwords.js ist in Ordnung (${STAGES.length} Stufen, ${n} Wörter und Sätze).`);
process.exit(errors.length ? 1 : 0);
