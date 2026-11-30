// Matové koncovky: přesná délka matu (DTM) pro bílého s králem a figurami proti samotnému černému
// králi a výběr výchozích pozic pro výuku do app/src/main/assets/www/vyuka/koncovky.txt.
//
// Spuštění:  node tools/koncovky.js            (spočítá všech šest variant a zapíše sbírku pozic)
//
// Výpočet je zpětná analýza (retrográdní): začne od všech matů a po tazích zpět hledá pozice, odkud
// bílý vynutí mat. Délka matu je počet tahů bílého při nejlepší obraně černého.
// Podle pravidel cvičení je ztráta figury neúspěch: pozice, kde černý král může sebrat figuru,
// se nepočítá jako vyhraná (černý tím unikne). Pat je remíza.
// Výběr pozic: u jezdce se střelcem mat nejvýš do 20 tahů, u ostatních nejtěžší nebo skoro nejtěžší
// pozice (40 pro každou variantu, poslední úroveň). Pro nižší úrovně (mat 1 tahem, za 2 tahy…, rozsahy
// jsou ve vyuka/koncovky.js) se vybere po 10 pozicích a zapíšou se za nejtěžší, takže čísla pozic
// z dřívějších verzí platí dál. Bílý je na tahu, černý král není v šachu a žádná bílá figura nestojí vedle něj.
// Pozice se vybírají náhodně s pevným semínkem, takže každé spuštění dá stejnou sbírku.
// Samotný výpočet je ve vyuka/koncovky-tabulky.js, používá ho i aplikace. Jako modul (require)
// nabízí solve() pro zkoušky.
const fs = require('fs');
const path = require('path');

const { ADJ, solve, fen, name } = require('../app/src/main/assets/www/vyuka/koncovky-tabulky.js');

// Varianty cvičení v pořadí sbírky: materiál bílého a úrovně (rozsahy délky matu) z vyuka/koncovky.js
const LEVELS = {};
require('../app/src/main/assets/www/vyuka/koncovky.js').VARIANTS.forEach(v => { LEVELS[v.id] = v.levels; });
const VARIANTS = [
  { id: 'q', name: 'Dáma', pieces: ['q'] },
  { id: 'r', name: 'Věž', pieces: ['r'] },
  { id: 'rr', name: 'Dvě věže', pieces: ['r', 'r'] },
  { id: 'qr', name: 'Dáma a věž', pieces: ['q', 'r'] },
  { id: 'bb', name: 'Dva střelci', pieces: ['b', 'b'] },
  { id: 'bn', name: 'Jezdec a střelec', pieces: ['b', 'n'] }
].map(v => Object.assign(v, { levels: LEVELS[v.id] }));
const PER_VARIANT = 40, PER_LEVEL = 10;
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Náhodný výběr count pozic s délkou matu lo až hi
function pick(v, res, rnd, lo, hi, count) {
  const n = v.pieces.length;
  const cand = [];
  for (let idx = 0; idx < res.size; idx++) {
    const d = res.wtm[idx];
    if (d < lo || d > hi) continue;
    const bk = (idx >> 6) & 63, ps = [];
    for (let k = 0; k < n; k++) ps.push((idx >> (12 + 6 * k)) & 63);
    if (ps.some(s => ADJ[s * 64 + bk])) continue; // žádná figura vedle černého krále
    if (n === 2 && v.pieces[0] === v.pieces[1] && ps[0] > ps[1]) continue; // stejné figury jen jednou
    cand.push(idx);
  }
  // náhodný výběr s pevným semínkem (Fisher–Yates na začátku pole)
  const out = [];
  for (let k = 0; k < Math.min(count, cand.length); k++) {
    const j = k + Math.floor(rnd() * (cand.length - k));
    [cand[k], cand[j]] = [cand[j], cand[k]];
    out.push({ fen: fen(cand[k], v.pieces), dtm: res.wtm[cand[k]] });
  }
  return { lo, hi, candidates: cand.length, positions: out.sort((a, b) => b.dtm - a.dtm || (a.fen < b.fen ? -1 : 1)) };
}

if (require.main === module) {
  const rnd = seeded(20261123); // nejtěžší pozice; nižší úrovně mají vlastní semínko pro každou variantu
  const lines = [
    '# Matové koncovky: výchozí pozice pro výuku. Vytváří tools/koncovky.js, ručně neupravovat.',
    '# Řádek: varianta|FEN|nejkratší mat při nejlepší obraně (tahy bílého)',
    '# Ztráta figury se počítá jako neúspěch, pozice s možností sebrat figuru proto nejsou vyhrané.'
  ];
  const body = [];
  for (const v of VARIANTS) {
    const t = Date.now();
    const res = solve(v.pieces);
    let won = 0;
    for (let i = 0; i < res.size; i++) if (res.wtm[i]) won++;
    const top = v.levels[v.levels.length - 1];
    const sel = pick(v, res, rnd, top[0], top[1], PER_VARIANT);
    lines.push('# ' + v.id + ': ' + v.name + ', nejdelší mat ' + res.max + ', vybráno ' + sel.positions.length + ' z ' + sel.candidates + ' pozic s matem za ' + sel.lo + (sel.hi > sel.lo ? ' až ' + sel.hi : '') + ' tahů');
    sel.positions.forEach(p => body.push(v.id + '|' + p.fen + '|' + p.dtm));
    const lrnd = seeded(20261130 + VARIANTS.indexOf(v)), counts = [];
    for (const [lo, hi] of v.levels.slice(0, -1)) {
      const l = pick(v, res, lrnd, lo, hi, PER_LEVEL);
      l.positions.sort((a, b) => a.dtm - b.dtm || (a.fen < b.fen ? -1 : 1)).forEach(p => body.push(v.id + '|' + p.fen + '|' + p.dtm));
      counts.push(lo + (hi > lo ? '-' + hi : '') + ': ' + l.positions.length + ' z ' + l.candidates);
    }
    lines.push('#   nižší úrovně (mat za tahů: vybráno z kandidátů) ' + counts.join(', '));
    process.stderr.write(v.id + ': nejdelší mat ' + res.max + ', vyhraných pozic ' + won + ', ' + ((Date.now() - t) / 1000).toFixed(1) + ' s\n');
  }
  const out = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'vyuka', 'koncovky.txt');
  fs.writeFileSync(out, lines.concat(body).join('\n') + '\n');
  process.stderr.write('zapsáno ' + body.length + ' pozic do ' + path.relative(process.cwd(), out) + '\n');
}

module.exports = { solve, fen, VARIANTS, name, pick };
