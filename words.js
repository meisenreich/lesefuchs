// Lernpfad: jede Stufe bringt neue Buchstaben/Laute und Wörter.
// syl = Silben (für Silbenbögen und "Silben bauen"), first = Anlaut.
// Bilder sind Emojis: offline, ohne Download, auf dem Pixel scharf.
const STAGES = [
  {
    id: 1, title: "M, L, A, O, I", icon: "🦙",
    letters: ["M", "L", "A", "O", "I", "E"],
    words: [
      { w: "Mama", syl: ["Ma", "ma"], img: "👩", first: "M" },
      { w: "Oma", syl: ["O", "ma"], img: "👵", first: "O" },
      { w: "Lama", syl: ["La", "ma"], img: "🦙", first: "L" },
      { w: "Limo", syl: ["Li", "mo"], img: "🥤", first: "L" },
    ],
  },
  {
    id: 2, title: "R, S, N, U", icon: "🌹",
    letters: ["R", "S", "N", "U"],
    words: [
      { w: "Rose", syl: ["Ro", "se"], img: "🌹", first: "R" },
      { w: "Nase", syl: ["Na", "se"], img: "👃", first: "N" },
      { w: "Sonne", syl: ["Son", "ne"], img: "☀️", first: "S" },
      { w: "Nuss", syl: ["Nuss"], img: "🥜", first: "N" },
      { w: "Rosine", syl: ["Ro", "si", "ne"], img: "🍇", first: "R", hint: "getrocknete Traube" },
      { w: "Mais", syl: ["Mais"], img: "🌽", first: "M" },
    ],
  },
  {
    id: 3, title: "H, T, D, F", icon: "🐰",
    letters: ["H", "T", "D", "F"],
    words: [
      { w: "Hose", syl: ["Ho", "se"], img: "👖", first: "H" },
      { w: "Hase", syl: ["Ha", "se"], img: "🐰", first: "H" },
      { w: "Dose", syl: ["Do", "se"], img: "🥫", first: "D" },
      { w: "Tomate", syl: ["To", "ma", "te"], img: "🍅", first: "T" },
      { w: "Sofa", syl: ["So", "fa"], img: "🛋️", first: "S" },
      { w: "Hut", syl: ["Hut"], img: "🎩", first: "H" },
      { w: "Ufo", syl: ["U", "fo"], img: "🛸", first: "U" },
      { w: "Tor", syl: ["Tor"], img: "🥅", first: "T" },
      { w: "Feder", syl: ["Fe", "der"], img: "🪶", first: "F" },
    ],
  },
  {
    id: 4, title: "B, K, P, W, G", icon: "🍌",
    letters: ["B", "K", "P", "W", "G"],
    words: [
      { w: "Banane", syl: ["Ba", "na", "ne"], img: "🍌", first: "B" },
      { w: "Kiwi", syl: ["Ki", "wi"], img: "🥝", first: "K" },
      { w: "Opa", syl: ["O", "pa"], img: "👴", first: "O" },
      { w: "Pilot", syl: ["Pi", "lot"], img: "🧑‍✈️", first: "P" },
      { w: "Wal", syl: ["Wal"], img: "🐳", first: "W" },
      { w: "Dino", syl: ["Di", "no"], img: "🦕", first: "D" },
      { w: "Igel", syl: ["I", "gel"], img: "🦔", first: "I" },
      { w: "Kamel", syl: ["Ka", "mel"], img: "🐫", first: "K" },
      { w: "Rakete", syl: ["Ra", "ke", "te"], img: "🚀", first: "R" },
      { w: "Gabel", syl: ["Ga", "bel"], img: "🍴", first: "G" },
      { w: "Nudel", syl: ["Nu", "del"], img: "🍝", first: "N" },
      { w: "Ball", syl: ["Ball"], img: "⚽", first: "B" },
    ],
  },
  {
    id: 5, title: "Ei, Au, Eu, Sch, Ch", icon: "🐭",
    letters: ["Ei", "Au", "Eu", "Sch", "Ch"],
    words: [
      { w: "Eis", syl: ["Eis"], img: "🍦", first: "Ei" },
      { w: "Ei", syl: ["Ei"], img: "🥚", first: "Ei" },
      { w: "Maus", syl: ["Maus"], img: "🐭", first: "M" },
      { w: "Auto", syl: ["Au", "to"], img: "🚗", first: "Au" },
      { w: "Haus", syl: ["Haus"], img: "🏠", first: "H" },
      { w: "Fisch", syl: ["Fisch"], img: "🐟", first: "F" },
      { w: "Schaf", syl: ["Schaf"], img: "🐑", first: "Sch" },
      { w: "Kuchen", syl: ["Ku", "chen"], img: "🍰", first: "K" },
      { w: "Eule", syl: ["Eu", "le"], img: "🦉", first: "Eu" },
      { w: "Schuh", syl: ["Schuh"], img: "👟", first: "Sch" },
      { w: "Feuer", syl: ["Feu", "er"], img: "🔥", first: "F" },
      { w: "Baum", syl: ["Baum"], img: "🌳", first: "B" },
      { w: "Schule", syl: ["Schu", "le"], img: "🏫", first: "Sch" },
    ],
  },
  {
    id: 6, title: "Ä, Ö, Ü, Z und mehr", icon: "🦁",
    letters: ["Ä", "Ö", "Ü", "Z", "E"],
    words: [
      { w: "Bär", syl: ["Bär"], img: "🐻", first: "B" },
      { w: "Löwe", syl: ["Lö", "we"], img: "🦁", first: "L" },
      { w: "Käse", syl: ["Kä", "se"], img: "🧀", first: "K" },
      { w: "Tür", syl: ["Tür"], img: "🚪", first: "T" },
      { w: "Katze", syl: ["Kat", "ze"], img: "🐱", first: "K" },
      { w: "Apfel", syl: ["Ap", "fel"], img: "🍎", first: "A" },
      { w: "Ente", syl: ["En", "te"], img: "🦆", first: "E" },
      { w: "Lolli", syl: ["Lol", "li"], img: "🍭", first: "L" },
      { w: "Hund", syl: ["Hund"], img: "🐶", first: "H" },
      { w: "Mond", syl: ["Mond"], img: "🌙", first: "M" },
      { w: "Zebra", syl: ["Ze", "bra"], img: "🦓", first: "Z" },
      { w: "Zug", syl: ["Zug"], img: "🚂", first: "Z" },
      { w: "Giraffe", syl: ["Gi", "raf", "fe"], img: "🦒", first: "G" },
      { w: "Pinguin", syl: ["Pin", "gu", "in"], img: "🐧", first: "P" },
      { w: "Schildkröte", syl: ["Schild", "krö", "te"], img: "🐢", first: "Sch" },
    ],
  },
];

// Buchstaben, die als falsche Antworten beim Anlaut vorkommen dürfen
const ALL_FIRSTS = ["M","L","A","O","I","E","R","S","N","U","H","T","D","F","B","K","P","W","G","Ei","Au","Eu","Sch","Z"];
