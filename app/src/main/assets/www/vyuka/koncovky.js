/*
 * Výuka: matové koncovky. Pravidla cvičení, bez vazby na vzhled aplikace.
 *
 * Bílý (hráč) má krále a jednu nebo dvě figury, černý (počítač) jen krále. Bílý má dát mat do 50 tahů,
 * jinak cvičení končí remízou podle pravidla 50 tahů. Neúspěch je i pat a ztráta figury (černý král
 * ji sebere). Výchozí pozice jsou ve vyuka/koncovky.txt i s délkou nejkratšího matu při nejlepší
 * obraně, kterou spočítal tools/koncovky.js. Podle ní se dávají hvězdy, každá nápověda jednu ubere.
 *
 * Tahy a konec hry hlídá chess.js. Pozice: { fen, turn: 'w' | 'b', n: počet tahů bílého,
 * captured: sebraná figura ('q', 'r', 'b', 'n') nebo null }. Pole jsou indexy 0 = a1 až 63 = h8.
 * Pozice se nemění, play() vrací novou.
 * V prohlížeči je dostupné jako window.KONCOVKY, v Node přes require().
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../chess.js').Chess);
  else root.KONCOVKY = factory(root.Chess);
})(typeof self !== 'undefined' ? self : this, function (Chess) {
  'use strict';

  const FILES = 'abcdefgh';
  const MAX_MOVES = 50;
  const idx = sq => FILES.indexOf(sq[0]) + (+sq[1] - 1) * 8;
  const name = i => FILES[i & 7] + ((i >> 3) + 1);

  // Varianty v pořadí od nejlehčí, jak je mají děti procházet. Id odpovídá prvnímu sloupci sbírky.
  // levels: úrovně podle délky nejkratšího matu [od, do] (tahy bílého), poslední jsou nejtěžší pozice.
  // Dítě se tak učí od konce: nejdřív samotný matový obrazec, pak čím dál delší cesta k němu.
  const VARIANTS = [
    { id: 'qr', name: 'Dáma a věž', pieces: 'qr', levels: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 6]], tip: 'Dáma a věž se střídají jako po schodech: jedna hlídá řadu, druhá dává šach o řadu dál. Král pomáhat nemusí.' },
    { id: 'rr', name: 'Dvě věže', pieces: 'rr', levels: [[1, 1], [2, 2], [3, 3], [4, 5], [6, 7]], tip: 'Věže se střídají jako po schodech a zatlačí krále na okraj. Když se král k věži přiblíží, odveď ji na druhý konec řady.' },
    { id: 'q', name: 'Dáma', pieces: 'q', levels: [[1, 1], [2, 2], [3, 4], [5, 6], [7, 8], [9, 10]], tip: 'Dámou zmenšuj prostor krále, třeba tahem o skok jezdce od něj. Pak přiveď svého krále. Pozor na pat!' },
    { id: 'r', name: 'Věž', pieces: 'r', levels: [[1, 1], [2, 3], [4, 6], [7, 9], [10, 12], [13, 14], [15, 16]], tip: 'Věží odřízni krále od zbytku šachovnice a přiveď svého krále naproti němu. Pak věží šachuj.' },
    { id: 'bb', name: 'Dva střelci', pieces: 'bb', levels: [[1, 1], [2, 3], [4, 6], [7, 10], [11, 14], [15, 17], [18, 19]], tip: 'Střelci vedle sebe tvoří zeď, přes kterou král nepřejde. Zatlač ho do rohu, tvůj král musí pomáhat.' },
    { id: 'bn', name: 'Jezdec a střelec', pieces: 'bn', levels: [[1, 1], [2, 3], [4, 6], [7, 10], [11, 13], [14, 16], [17, 20]], tip: 'Nejtěžší mat. Dát ho jde jen v rohu, který má barvu tvého střelce. Nejdřív zatlač krále na okraj.' }
  ];

  // Lekce „Jak na to“: krátká řada pozic s vysvětlením. Krok s úkolem (task) čeká na tah: ok je seznam
  // správných tahů (SAN), 'mate' znamená jakýkoli mat. Tahy jsou ověřené přesnými tabulkami
  // z tools/koncovky.js (vyhrávají a nejsou o víc než tah horší než nejlepší). mark: zvýrazněná pole.
  const LESSONS = {
    qr: [
      { fen: '8/8/8/4k3/R7/8/8/1Q5K w - - 0 1', mark: ['a4', 'b4', 'c4', 'd4', 'e4', 'f4', 'g4', 'h4'],
        text: 'Věž na a4 hlídá celou čtvrtou řadu (zvýrazněná), král přes ni nepřejde. Dej dámou šach na páté řadě.',
        task: { ok: ['Qb5+'], done: 'Král musí ustoupit nahoru, na šestou řadu.' } },
      { fen: '8/8/4k3/1Q6/R7/8/8/7K w - - 0 1', mark: ['a5', 'b5', 'c5', 'd5', 'e5', 'f5', 'g5', 'h5'],
        text: 'Teď hlídá dáma pátou řadu. Šach dá věž o řadu výš.',
        task: { ok: ['Ra6+'], done: 'Figury se střídají jako po schodech a král couvá k okraji.' } },
      { fen: '4k3/1Q6/R7/8/8/8/8/7K w - - 0 1', mark: ['a7', 'b7', 'c7', 'd7', 'e7', 'f7', 'g7', 'h7'],
        text: 'Král je na okraji a dáma hlídá sedmou řadu. Dej mat!',
        task: { ok: 'mate', done: 'Mat! Takhle se mat dvěma figurami dává vždycky: jedna hlídá řadu, druhá dává šach na okraji.' } }
    ],
    rr: [
      { fen: '8/8/8/4k3/R7/8/8/1R5K w - - 0 1', mark: ['a4', 'b4', 'c4', 'd4', 'e4', 'f4', 'g4', 'h4'],
        text: 'Věž na a4 hlídá celou čtvrtou řadu (zvýrazněná), král přes ni nepřejde. Dej druhou věží šach na páté řadě.',
        task: { ok: ['Rb5+'], done: 'Král musí ustoupit nahoru, na šestou řadu.' } },
      { fen: '8/8/4k3/1R6/R7/8/8/7K w - - 0 1', mark: ['a5', 'b5', 'c5', 'd5', 'e5', 'f5', 'g5', 'h5'],
        text: 'Teď hlídá pátou řadu druhá věž. Šach dá věž z a4 o řadu výš.',
        task: { ok: ['Ra6+'], done: 'Věže se střídají jako po schodech a král couvá k okraji.' } },
      { fen: '8/5k2/6R1/7R/8/8/8/K7 w - - 0 1', mark: ['g6'],
        text: 'Pozor! Král útočí na věž na g6. Odveď ji po řadě na druhý konec šachovnice, kam král nedosáhne.',
        task: { ok: ['Ra6', 'Rb6', 'Rc6'], done: 'Věž je v bezpečí a pořád hlídá šestou řadu. Teď může šachovat druhá věž.' } },
      { fen: '3k4/7R/R7/8/8/8/8/K7 w - - 0 1', mark: ['a7', 'b7', 'c7', 'd7', 'e7', 'f7', 'g7', 'h7'],
        text: 'Král je na okraji a věž na h7 hlídá sedmou řadu. Dej mat!',
        task: { ok: 'mate', done: 'Mat! Jedna věž hlídá sedmou řadu, druhá dává šach na osmé.' } }
    ],
    q: [
      { fen: '8/8/8/4k3/8/8/8/K6Q w - - 0 1',
        text: 'Nejdřív dámou zmenši prostor krále. Dobré pole je o skok jezdce od krále: dáma mu zavře cestu ze dvou stran a nedává šach. Najdi takový tah.',
        task: { ok: ['Qf3', 'Qc6'], done: 'Dáma stojí o skok jezdce od krále a jeho prostor se zmenšil.' } },
      { fen: '8/8/8/8/3k4/5Q2/8/K7 w - - 0 1',
        text: 'Král uhnul. Dáma jde za ním a zase si stoupne o skok jezdce od něj.',
        task: { ok: ['Qe2', 'Qf5'], done: 'Prostor krále je zase menší. Takhle ho dáma dotlačí až na okraj.' } },
      { fen: '8/8/8/8/8/3Q4/4K3/k7 w - - 0 1', mark: ['a2', 'b2'],
        text: 'Král je v rohu a má jen dvě volná pole (zvýrazněná). Teď přiveď svého krále, ale pozor na pat: černý král musí mít pořád kam táhnout!',
        task: { ok: ['Kd2', 'Kd1', 'Ke3'], done: 'Správně. Kdyby dáma zavřela poslední volné pole, byl by to pat a remíza.' } },
      { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1',
        text: 'Král je v rohu a tvůj král stojí blízko. Dej mat!',
        task: { ok: 'mate', done: 'Mat! Dáma dala šach a král jí pomohl hlídat pole kolem.' } }
    ],
    r: [
      { fen: '8/8/8/3k4/8/8/1K6/7R w - - 0 1',
        text: 'Nejdřív věží odřízni krále: postav ji tak, aby hlídala celou řadu nebo sloupec mezi oběma králi.',
        task: { ok: ['Rh4', 'Rc1', 'Re1'], done: 'Věž hlídá celou řadu nebo sloupec a král přes ni nepřejde. Teď přiveď svého krále.' } },
      { fen: '8/8/3k4/7R/3K4/8/8/8 w - - 0 1', mark: ['d4', 'd6'],
        text: 'Králové stojí naproti sobě, říká se tomu opozice. Teď šach věží zatlačí krále o řadu dál.',
        task: { ok: ['Rh6+'], done: 'Král musí ustoupit na sedmou řadu. Takhle se postupuje až na okraj.' } },
      { fen: '3k4/8/3K4/8/8/8/8/7R w - - 0 1',
        text: 'Král je na okraji a tvůj král stojí naproti němu. Dej mat!',
        task: { ok: 'mate', done: 'Mat! Věž dala šach na poslední řadě a tvůj král hlídal pole před černým králem.' } }
    ],
    bb: [
      { fen: '8/8/4k3/8/8/2BB4/8/4K3 w - - 0 1', mark: ['c3', 'd3'],
        text: 'Střelci stojí vedle sebe a hlídají dvě sousední úhlopříčky. Přes takovou zeď král neprojde. Postupně ho jimi zatlač do rohu, tvůj král musí pomáhat.' },
      { fen: '7k/8/6K1/8/2BB4/8/8/8 w - - 0 1', mark: ['g8'],
        text: 'Král je v rohu a tvůj král ho drží. Jeden střelec hlídá pole g8, druhý dá šach. Dej mat!',
        task: { ok: 'mate', done: 'Mat! Střelec dal šach po dlouhé úhlopříčce a druhý hlídal poslední volné pole.' } }
    ],
    bn: [
      { fen: '8/8/8/3k4/8/8/8/4KBN1 w - - 0 1', mark: ['a8', 'h1'],
        text: 'Jezdcem a střelcem jde mat dát jen v rohu, který má stejnou barvu jako tvůj střelec. Tady je střelec na bílých polích, takže mat bude v rohu a8 nebo h1 (zvýrazněné).' },
      { fen: '5k2/5N2/5K2/5B2/8/8/8/8 w - - 0 1', mark: ['g8'],
        text: 'Král se schoval do rohu h8, kde mat dát nejde. Musíš ho přehnat do rohu a8. Klíčový tah: střelec mu zavře pole g8.',
        task: { ok: ['Bh7'], done: 'Král teď nemůže zpátky do rohu a musí jít směrem k a8.' } },
      { fen: '4k3/5N1B/5K2/8/8/8/8/8 w - - 0 1', mark: ['e5', 'd7'],
        text: 'Král jde k a8. Jezdec mu přes e5 a d7 zastoupí cestu zpátky. Táhni jezdcem na e5.',
        task: { ok: ['Ne5'], done: 'Jezdec skáče jako po písmenu W a král, střelec i jezdec tlačí černého krále do správného rohu.' } },
      { fen: 'k7/3N4/1K6/8/8/5B2/8/8 w - - 0 1', mark: ['b8'],
        text: 'Král je ve správném rohu. Jezdec hlídá pole b8, tvůj král pole a7 a b7. Dej střelcem mat!',
        task: { ok: 'mate', done: 'Mat! Dokázal jsi nejtěžší ze základních matů.' } }
    ]
  };

  // Sbírka z vyuka/koncovky.txt: { id varianty: [{ fen, dtm }] }
  function parse(txt) {
    const out = {};
    for (const line of String(txt).split('\n')) {
      if (!line || line[0] === '#') continue;
      const [v, fen, dtm] = line.trim().split('|');
      if (!v || !fen || !(+dtm > 0)) continue;
      (out[v] = out[v] || []).push({ fen, dtm: +dtm });
    }
    return out;
  }

  // Úroveň pozice (index do levels) podle délky matu, -1 když do žádné nepatří
  const levelOf = (v, dtm) => (VARIANTS.find(x => x.id === v) || { levels: [] }).levels.findIndex(([a, b]) => dtm >= a && dtm <= b);
  // Popis úrovně: „mat 1 tahem“, „mat za 2 tahy“, „mat za 3 až 4 tahy“
  function levelText(band) {
    const [a, b] = band, unit = n => n === 1 ? 'tahem' : n <= 4 ? 'tahy' : 'tahů';
    if (a === 1 && b === 1) return 'mat 1 tahem';
    return 'mat za ' + (a === b ? a : a + ' až ' + b) + ' ' + unit(b);
  }

  const startPosition = fen => ({ fen, turn: 'w', n: 0, captured: null });

  function legalMoves(pos) {
    const c = new Chess(pos.fen);
    return c.moves({ verbose: true }).map(m => ({
      from: idx(m.from), to: idx(m.to), capture: !!m.captured, captured: m.captured || null,
      color: m.color, piece: m.piece, san: m.san, promotion: m.promotion
    }));
  }
  const findMove = (pos, from, to) => legalMoves(pos).find(m => m.from === from && m.to === to) || null;

  function play(pos, m) {
    const c = new Chess(pos.fen);
    const r = c.move({ from: name(m.from), to: name(m.to), promotion: m.promotion || 'q' });
    if (!r) throw new Error('Neplatný tah ' + name(m.from) + '-' + name(m.to));
    return { fen: c.fen(), turn: c.turn(), n: pos.n + (r.color === 'w' ? 1 : 0), captured: r.captured || pos.captured };
  }

  // Konec cvičení: { winner: 'w' | 'b', reason: 'mate' | 'stalemate' | 'capture' | 'fifty', piece }
  function result(pos) {
    if (pos.captured) return { winner: 'b', reason: 'capture', piece: pos.captured };
    const c = new Chess(pos.fen);
    if (c.in_checkmate()) return { winner: 'w', reason: 'mate' };
    if (c.in_stalemate()) return { winner: 'b', reason: 'stalemate' };
    if (pos.turn === 'b' && pos.n >= MAX_MOVES) return { winner: 'b', reason: 'fifty' };
    return null;
  }

  function pieceAt(pos, i) {
    const p = new Chess(pos.fen).get(name(i));
    return p ? { color: p.color, type: p.type } : null;
  }

  const moveText = m => m.san;
  // Tah ve formátu UCI (e2e4) jako { from, to }
  const fromUci = u => (u && /^[a-h][1-8][a-h][1-8]/.test(u)) ? { from: idx(u.slice(0, 2)), to: idx(u.slice(2, 4)) } : null;

  // Hvězdy: ★★★ nejvýš o 2 tahy víc než nejkratší mat, ★★ nejvýš o polovinu víc (plus 2 tahy),
  // ★ mat do 50 tahů. Každá nápověda ubere hvězdu, za mat je ale vždy aspoň jedna.
  const starLimits = dtm => [dtm + 2, Math.floor(dtm * 1.5) + 2];
  function stars(moves, dtm, hints) {
    const [a, b] = starLimits(dtm);
    const base = moves <= a ? 3 : moves <= b ? 2 : 1;
    return Math.max(1, base - (hints || 0));
  }

  // Náhradní obrana, když Stockfish nejde spustit: černý král sebere nekrytou figuru, vyhne se matu
  // jedním tahem a drží se co nejdál od okraje a od bílého krále.
  function defend(fen) {
    const c = new Chess(fen);
    let best = null, bestScore = -Infinity;
    for (const m of c.moves({ verbose: true })) {
      let score;
      if (m.captured) score = 1e6;
      else {
        c.move(m);
        if (c.in_stalemate()) score = 1e5; // pat nabízí bílý, černému se hodí
        else {
          const mateIn1 = c.moves({ verbose: true }).some(w => { c.move(w); const mate = c.in_checkmate(); c.undo(); return mate; });
          const f = idx(m.to) & 7, r = idx(m.to) >> 3;
          let wk = null;
          c.board().forEach((row, ri) => row.forEach((p, fi) => { if (p && p.type === 'k' && p.color === 'w') wk = [fi, 7 - ri]; }));
          const edge = Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
          const dist = wk ? Math.max(Math.abs(f - wk[0]), Math.abs(r - wk[1])) : 0;
          score = (mateIn1 ? -1e4 : 0) - 10 * edge + dist + c.moves().length * 0.1;
        }
        c.undo();
      }
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best ? { from: idx(best.from), to: idx(best.to) } : null;
  }

  return { FILES, MAX_MOVES, VARIANTS, LESSONS, levelOf, levelText, idx, name, parse, startPosition, legalMoves, findMove, play, result, pieceAt, moveText, fromUci, starLimits, stars, defend };
});
