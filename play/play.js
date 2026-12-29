/* Игра против робота-тренера.

   Три части, и их стоит держать врозь: правила (chess.js, BSD), сила
   (Stockfish, собранный в WebAssembly, GPL — лежит отдельным воркером и
   говорит текстом по UCI), и наша часть — доска, книга ловушек из уроков и
   то, что робот говорит.

   Считает всё телефон зрителя: сервера у нас нет и не нужно, страница лежит
   на GitHub Pages как обычные файлы. Поэтому и движок взят маленький —
   650 КБ вместе с кодом против сорока мегабайт у нынешних сборок с NNUE. */

import { Chess } from "./vendor/chess.js";
import * as Rating from "./rating.js";
import * as Lang from "../lang.js";

const FILES = "abcdefgh";
/* Русская нотация. chess.js отдаёт английскую, а весь канал — от роликов до
   разборов — пишет Кf3 и Сc4; человек не должен гадать, что такое Nf3. */
const RU_PIECE = { K: "Кр", Q: "Ф", R: "Л", B: "С", N: "К" };
/* Русские окончания: «ещё 1 партия», «ещё 3 партии», «ещё 5 партий». */
function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  return b === 1 ? one : many;
}

function san(s) {
  if (LANG !== "ru") return s;
  if (s[0] === "O") return s.replace(/O/g, "0");
  const p = RU_PIECE[s[0]];
  return (p ? p + s.slice(1) : s)
    .replace("x", ":")
    .replace(/=([KQRBN])/, (m, c) => RU_PIECE[c]);
}
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const T = {
  ru: {
    title: "Робот-тренер",
    lead: "Сыграй целую партию. Робот знает все ловушки из наших уроков и поставит их тебе — попадёшься, покажет разбор.",
    boot: "Качаю движок, 650 КБ…",
    levels: ["Новичок", "Любитель", "Клубный", "Сильный", "Без пощады"],
    youWhite: "Ты играешь за белых", youBlack: "Ты играешь за чёрных",
    yourMove: "Твой ход", botMove: "Робот думает", check: "Тебе шах",
    thinking: "думает",
    nw: "Новая партия", flip: "Играть за других", undo: "Ход назад",
    hint: "Подсказка", resign: "Сдаться",
    traps: "Ловушки из уроков", on: "вкл", off: "выкл",
    hintSay: "Лучший ход показан стрелкой.",
    blunder: "Так ты теряешь материал.",
    blunderSub: "Можно вернуть ход и подумать ещё.",
    takeback: "Вернуть ход",
    sprung: "Это ловушка из урока",
    sprungSub: "Ты попался ровно на то, что разбиралось в ролике.",
    seeIt: "Посмотреть разбор",
    youWin: "Ты выиграл", youLose: "Мат. Робот выиграл", draw: "Ничья",
    youWinSub: "Поставь её ещё раз, но уровнем выше.",
    youLoseSub: "Посмотри, где всё поехало — ход назад работает.",
    drawSub: "Материала на мат не хватило.",
    resigned: "Ты сдался", again: "Ещё раз",
    won: "Выиграл", mated: "Мат", gaveUp: "Сдался",
    first: "В начало", last: "Вернуться в партию",
    prevMove: "Ход назад", nextMove: "Ход вперёд",
    playMoves: "Проиграть", pause: "Пауза",
    review: (n, all) => "Смотришь ход " + n + " из " + all + ". ⏭ вернёт в партию.",
    myRating: "Узнать свой рейтинг",
    namePh: "Как тебя звать?", nameGo: "Готово",
    onlyHere: "Только имя — ни почты, ни пароля. Имя и рейтинг хранятся в этом браузере.",
    prov: (n) => "предварительный — ещё " + n + " " + plural(n, "партия", "партии", "партий"),
    rated: "рейтинг",
    score: (w, l, d) => "+" + w + " −" + l + " =" + d,
    notRated: "Партия тренировочная: был ход назад или подсказка — рейтинг не меняется.",
    gained: (d) => (d >= 0 ? "+" : "−") + Math.abs(d) + " к рейтингу",
    forget: "Забыть меня",
    timeOut: "Время вышло", timeWin: "У робота вышло время",
    flagged: "Время",
    stale: "Пат", rep: "Ничья повторением", fifty: "Ничья по правилу 50 ходов",
    mat: "Ничья: матовать нечем",
    toTraps: "Все ловушки по урокам",
    promo: "Во что превращаем пешку?",
    noWasm: "Этот браузер слишком старый: движок запустить не на чем.",
    lic: "Движок, правила и фигуры — чужие. Чьи именно",
  },
  en: {
    title: "The robot coach",
    lead: "Play a full game. The robot knows every trap from our lessons and will set them for you — fall in, and it shows you the breakdown.",
    boot: "Loading the engine, 650 KB…",
    levels: ["Beginner", "Casual", "Club", "Strong", "No mercy"],
    youWhite: "You play White", youBlack: "You play Black",
    yourMove: "Your move", botMove: "The robot is thinking", check: "You are in check",
    thinking: "thinking",
    nw: "New game", flip: "Switch sides", undo: "Take back",
    hint: "Hint", resign: "Resign",
    traps: "Traps from the lessons", on: "on", off: "off",
    hintSay: "The best move is the arrow.",
    blunder: "That drops material.",
    blunderSub: "You can take it back and think again.",
    takeback: "Take it back",
    sprung: "That is the trap from lesson",
    sprungSub: "You walked into exactly what the video covered.",
    seeIt: "See the breakdown",
    youWin: "You win", youLose: "Checkmate. The robot wins", draw: "Draw",
    youWinSub: "Do it again one level up.",
    youLoseSub: "Look at where it went wrong — take back works.",
    drawSub: "Not enough material to mate.",
    resigned: "You resigned", again: "Again",
    won: "Winner", mated: "Checkmated", gaveUp: "Resigned",
    first: "To the start", last: "Back to the game",
    prevMove: "Back one move", nextMove: "Forward one move",
    playMoves: "Play through", pause: "Pause",
    review: (n, all) => "Looking at move " + n + " of " + all + ". ⏭ returns to the game.",
    myRating: "See my rating",
    namePh: "What's your name?", nameGo: "Done",
    onlyHere: "Just a name — no email, no password. Name and rating live in this browser.",
    prov: (n) => "provisional — " + n + " more game" + (n === 1 ? "" : "s"),
    rated: "rating",
    score: (w, l, d) => "+" + w + " −" + l + " =" + d,
    notRated: "Unrated game: a takeback or a hint was used, so the rating stays put.",
    gained: (d) => (d >= 0 ? "+" : "−") + Math.abs(d) + " rating",
    forget: "Forget me",
    timeOut: "Out of time", timeWin: "The robot ran out of time",
    flagged: "Flagged",
    stale: "Stalemate", rep: "Draw by repetition", fifty: "Draw by the 50-move rule",
    mat: "Draw: no mating material",
    toTraps: "All traps, lesson by lesson",
    promo: "Promote the pawn to?",
    noWasm: "This browser is too old to run the engine.",
    lic: "Engine, rules and piece art are other people's work. Credits",
  },
};

/* Сила робота. Skill Level — родная ручка Stockfish: на нуле он нарочно
   выбирает не лучший ход, и это честная слабость, а не урезанный поиск.
   Глубина добавлена сверху, чтобы на нижних уровнях он ещё и не видел далеко. */
const LEVELS = [
  { skill: 0, depth: 1, movetime: 60 },
  { skill: 3, depth: 3, movetime: 150 },
  { skill: 7, depth: 6, movetime: 300 },
  { skill: 12, depth: 10, movetime: 600 },
  { skill: 20, depth: 0, movetime: 900 },
];
/* Тренерский разбор не зависит от уровня соперника: советует всегда сильный. */
const COACH = { skill: 20, depth: 11, movetime: 500 };
const BLUNDER = 200;   // сотые пешки; меньше — это уже вкусовщина, а не ошибка
/* Сколько робот держит паузу перед ответом. Движок на нижних уровнях думает
   шестьдесят миллисекунд, и ход выскакивает в тот же миг, что и твой, —
   играть с этим неприятно: не успеваешь увидеть собственный ход на доске.
   Поэтому ждём ровно две секунды с момента твоего хода, а если движок думал
   дольше — не ждём ничего сверх. */
const BOT_PAUSE = 2000;

let LANG = Lang.detect();
let TRAPS = [];

/* ——— движок ——————————————————————————————————————————————————————— */

/* Stockfish живёт в отдельном воркере и понимает только строки UCI. Поиск в
   нём один за раз, поэтому все запросы выстроены в цепочку: иначе ответ от
   прошлой позиции прилетел бы к нынешней. */
function makeEngine() {
  const ok = typeof WebAssembly === "object"
    && WebAssembly.validate(Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0));
  const w = new Worker(ok ? "engine/stockfish.wasm.js" : "engine/stockfish.js");
  let pending = null, chain = Promise.resolve(), skill = -1;

  w.onmessage = (e) => {
    const s = String(e.data && e.data.data !== undefined ? e.data.data : e.data);
    if (!pending) return;
    const i = s.match(/^info .*\bscore (cp|mate) (-?\d+)/);
    if (i) { pending.kind = i[1]; pending.score = +i[2]; }
    if (/^uciok/.test(s) && pending.want === "uciok") return done(true);
    if (/^readyok/.test(s) && pending.want === "readyok") return done(true);
    const b = s.match(/^bestmove\s+(\S+)/);
    if (b && pending.want === "bestmove")
      return done({ best: b[1] === "(none)" ? null : b[1], kind: pending.kind, score: pending.score });
    function done(v) { const p = pending; pending = null; p.resolve(v); }
  };

  const wait = (want, cmd) => new Promise((resolve) => {
    pending = { want, resolve };
    if (cmd) w.postMessage(cmd);
  });

  const ready = chain = wait("uciok", "uci").then(() => wait("readyok", "isready"));

  return {
    ready,
    /* Один поиск. `fen` возвращается вместе с ответом, чтобы вызывающий мог
       выбросить ответ, если позиция на доске успела уйти вперёд. */
    search(moves, opt, fen) {
      chain = chain.then(async () => {
        if (opt.skill !== skill) {
          skill = opt.skill;
          w.postMessage("setoption name Skill Level value " + skill);
          await wait("readyok", "isready");
        }
        w.postMessage("position startpos" + (moves.length ? " moves " + moves.join(" ") : ""));
        const go = "go" + (opt.depth ? " depth " + opt.depth : "")
          + (opt.movetime ? " movetime " + opt.movetime : "");
        const r = await wait("bestmove", go);
        return Object.assign({ fen }, r);
      });
      return chain;
    },
    stop() { w.postMessage("stop"); },
    ok,
  };
}

/* ——— книга ловушек ————————————————————————————————————————————————

   Все 44 линии уроков лежат в том же traps.json, что и тренажёр, поэтому
   новый урок попадает в книгу сам, без отдельной сборки. Ключ — путь от
   начальной позиции: «e2e4 e7e5». Пока партия идёт по ключу, робот ведёт
   её к ловушке; шаг в сторону — и дальше думает движок. */
function buildBook(traps) {
  const book = new Map();
  traps.forEach((t) => {
    const path = [];
    t.moves.forEach((mv, i) => {
      const key = path.join(" ");
      /* Ведём только ту ловушку, в которой выигрывает робот: иначе он сам
         шёл бы в неё и поддавался. Чей ход — говорит чётность. */
      const mover = i % 2 === 0 ? "w" : "b";
      if (mover === t.winner) {
        if (!book.has(key)) book.set(key, []);
        book.get(key).push({ uci: mv.from + mv.to, trap: t, last: i === t.moves.length - 1 });
      }
      path.push(mv.from + mv.to);
    });
  });
  return book;
}

/* ——— страница ————————————————————————————————————————————————————— */

const el = (tag, cls, txt) => {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (txt != null) d.textContent = txt;
  return d;
};
const xy = (sq, flip) => {
  const f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
  return flip ? [7 - f, r] : [f, 7 - r];
};

let engine = null, book = null;
let game, me, level = 1, trapsOn = true;
let coach = null;        // {best, eval} для нынешней позиции человека
let following = null;    // ловушка, которую робот сейчас ведёт
let busy = false, overBox = null, sprungTrap = null;

/* `?s=` — версия, у каждого файла своя: GitHub Pages отдаёт .wav из кеша, и
   без неё старый звук живёт у вернувшегося игрока. Поднимается у того файла,
   чьи числа поменялись в `tools/make-sfx.py`. */
const SFX = {
  move: new Audio("../sfx/move.wav?s=3"),
  capture: new Audio("../sfx/capture.wav?s=3"),
  check: new Audio("../sfx/check.wav?s=4"),
  castle: new Audio("../sfx/castle.wav?s=3"),
  mate: new Audio("../sfx/mate.wav?s=3"),
};
SFX.move.volume = 0.5; SFX.capture.volume = 0.6;
/* Шах слышно раньше всего остального: он меняет не настроение, а то, что
   обязан делать следующий ход. Рокировка — два удара, потому что фигур в ней
   две. Дальше по убыванию: взятие, обычный ход. */
function moveSfx(mv, check) {
  sfx(check ? "check"
    : /[kq]/.test(mv.flags || "") ? "castle"
    : mv.captured ? "capture" : "move");
}

function sfx(kind) {
  const a = SFX[kind] || SFX.move;
  try { a.currentTime = 0; const q = a.play(); if (q) q.catch(() => {}); } catch (e) {}
}

function boot() {
  const t = T[LANG];
  const m = document.getElementById("app");
  m.innerHTML = "";
  const b = el("div", "boot", t.boot);
  const bar = el("div", "bar"); bar.append(el("i"));
  b.append(bar); m.append(b);

  engine = makeEngine();

  Promise.all([
    engine.ready,
    fetch("../traps.json" + location.search).then((r) => r.json()),
  ]).then(([, data]) => {
    TRAPS = data;
    book = buildBook(TRAPS);
    newGame("w");
  }).catch(() => { m.textContent = t.noWasm; });
}

function newGame(colour) {
  stopNav(); viewPly = null; clean = true; endBadges = null;
  clockReset();
  game = new Chess();
  me = colour || me;
  coach = null; following = null; busy = false; overBox = null; sprungTrap = null;
  render();
  step();
}

/* ——— отрисовка ———————————————————————————————————————————————————— */

let board, squares, pieces, svg, turnBox, movesBox, botBox, capTop, capBot, thinkBox;

function render() {
  const t = T[LANG];
  const m = document.getElementById("app");
  m.innerHTML = "";

  const a = el("a", "back", "← " + t.toTraps); a.href = Lang.withLang("../", LANG);
  m.append(a);

  const lv = el("div", "lv");
  t.levels.forEach((name, i) => {
    const b = el("button", null, name);
    b.setAttribute("aria-pressed", String(i === level));
    b.onclick = () => { level = i; render(); if (!busy) step(); };
    lv.append(b);
  });
  m.append(lv);

  const wrap = el("div", "play");
  const left = el("div"), right = el("div", "side");
  wrap.append(left, right); m.append(wrap);

  clkTop = el("span", "clock"); clkBot = el("span", "clock");
  capTop = el("div", "caps"); left.append(capTop);

  const bw = el("div", "boardwrap");
  const ranks = el("div", "ranks"), files = el("div", "files");
  board = el("div", "board");
  bw.append(ranks, board, el("div"), files);
  left.append(bw);
  capBot = el("div", "caps"); left.append(capBot);

  const flip = me === "b";
  for (let i = 0; i < 8; i++) {
    ranks.append(el("div", null, String(flip ? i + 1 : 8 - i)));
    files.append(el("div", null, FILES[flip ? 7 - i : i]));
  }

  squares = {};
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const sq = FILES[flip ? 7 - x : x] + (flip ? y + 1 : 8 - y);
    const d = el("div", "sq");
    d.style.left = x * 12.5 + "%"; d.style.top = y * 12.5 + "%";
    d.style.background = (x + y) % 2 ? "var(--dark)" : "var(--light)";
    d.dataset.sq = sq;
    d.onclick = () => click(sq);
    board.append(d); squares[sq] = d;
  }
  svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "arrows"); svg.setAttribute("viewBox", "0 0 800 800");
  board.append(svg);

  pieces = {};
  rebuild();

  right.append(el("h1", null, t.title));
  right.append(el("p", "who", me === "w" ? t.youWhite : t.youBlack));
  meBox = meCard(); right.append(meBox);
  turnBox = el("div", "turn"); right.append(turnBox);
  movesBox = el("div", "moves"); right.append(movesBox);

  /* Те же пять кнопок, что в тренажёре и на любой доске. Здесь они листают
     сыгранное, не трогая саму партию. */
  const nav = el("div", "nav");
  [["first", "⏮", t.first], ["prev", "◀", t.prevMove], ["play", "▶", t.playMoves],
   ["next", "▶", t.nextMove], ["last", "⏭", t.last]].forEach(([k, sign, lab]) => {
    const b = el("button", k === "play" ? "pl" : null, sign);
    b.title = lab; b.setAttribute("aria-label", lab);
    navBtn[k] = b; nav.append(b);
  });
  navBtn.first.onclick = () => { stopNav(); showAt(0); };
  navBtn.prev.onclick = () => { stopNav(); showAt((viewPly === null ? game.history().length : viewPly) - 1); };
  navBtn.play.onclick = navPlay;
  navBtn.next.onclick = () => { stopNav(); showAt((viewPly === null ? game.history().length : viewPly) + 1); };
  navBtn.last.onclick = toLive;
  right.append(nav);
  thinkBox = el("div", "thinking"); right.append(thinkBox);
  /* Реплика робота стоит сразу под ходами, а не в конце панели: на телефоне
     всё, что ниже кнопок, уходит за край экрана — а это главный момент. */
  botBox = el("div"); right.append(botBox);

  const btns = el("div", "btns");
  const mk = (label, fn) => { const b = el("button", null, label); b.onclick = fn; btns.append(b); return b; };
  mk(t.nw, () => newGame(me));
  mk(t.flip, () => newGame(me === "w" ? "b" : "w"));
  mk(t.undo, takeback);
  mk(t.hint, showHint);
  mk(t.resign, () => finish("resign"));
  right.append(btns);

  const tg = el("div", "btns");
  const tb = el("button", null, t.traps + ": " + (trapsOn ? t.on : t.off));
  tb.onclick = () => { trapsOn = !trapsOn; if (!trapsOn) following = null; render(); };
  tg.append(tb); right.append(tg);

  /* Внизу — кто написал движок и нарисовал фигуры. Этого требуют их лицензии,
     и прятать такое незачем. */
  const f = el("p", "lead");
  f.style.cssText = "margin:34px 0 0;font-size:13px";
  const fa = el("a", null, t.lic + " \u2192"); fa.href = "licenses.html";
  f.append(fa); m.append(f);

  paint();
}

function rebuild() {
  Object.values(pieces).forEach((i) => i.remove());
  pieces = {};
  game.board().forEach((row) => row.forEach((p) => {
    if (p) put(p.square, p.color + p.type);
  }));
}
function put(sq, code) {
  const img = el("img", "pc");
  img.src = "../pieces/" + code + ".svg"; img.alt = "";
  at(img, sq);
  board.append(img); pieces[sq] = img;
  return img;
}
function at(img, sq) {
  const [x, y] = xy(sq, me === "b");
  img.style.left = x * 12.5 + "%"; img.style.top = y * 12.5 + "%";
}

/* Переставить картинки по сделанному ходу. Считать позицию заново было бы
   проще, но тогда фигура не едет, а прыгает; а рокировка, взятие на проходе
   и превращение — ровно те случаи, где «просто переставить» не работает. */
function visual(mv) {
  const img = pieces[mv.from];
  if (!img) { rebuild(); return; }
  if (mv.flags.includes("e")) {
    const sq = mv.to[0] + (mv.color === "w" ? "5" : "4");
    if (pieces[sq]) { pieces[sq].remove(); delete pieces[sq]; }
  }
  if (pieces[mv.to] && pieces[mv.to] !== img) pieces[mv.to].remove();
  delete pieces[mv.from]; pieces[mv.to] = img;
  at(img, mv.to);
  if (mv.promotion) img.src = "../pieces/" + mv.color + mv.promotion + ".svg";
  if (mv.flags.includes("k") || mv.flags.includes("q")) {
    const r = mv.color === "w" ? "1" : "8";
    const from = (mv.flags.includes("k") ? "h" : "a") + r;
    const to = (mv.flags.includes("k") ? "f" : "d") + r;
    const ri = pieces[from];
    if (ri) { delete pieces[from]; pieces[to] = ri; at(ri, to); }
  }
  moveSfx(mv, game.isCheck() && !game.isCheckmate());
  clockSwitch();
}

function paint() {
  const t = T[LANG];
  Object.values(squares).forEach((d) => d.classList.remove("hl", "mv", "cap"));
  if (sel) {
    squares[sel].classList.add("hl");
    /* Точка на пустом поле, кольцо на занятом — как на любой доске. */
    game.moves({ square: sel, verbose: true }).forEach((m) => {
      const d = squares[m.to];
      if (!d) return;
      d.classList.add("mv");
      if (m.captured) d.classList.add("cap");
    });
  }
  const hist = game.history({ verbose: true });
  const live = hist.length;
  const at = viewPly === null ? live : viewPly;
  const last = at ? hist[at - 1] : null;
  if (last && !sel) { squares[last.from].classList.add("hl"); squares[last.to].classList.add("hl"); }

  if (navBtn.first) {
    navBtn.first.disabled = navBtn.prev.disabled = at === 0;
    navBtn.next.disabled = navBtn.last.disabled = at >= live;
    navBtn.play.disabled = !live;
    navBtn.play.textContent = navAuto ? "⏸" : "▶";
    navBtn.play.title = navAuto ? t.pause : t.playMoves;
    navBtn.play.setAttribute("aria-label", navBtn.play.title);
  }

  turnBox.className = "turn";
  if (viewPly !== null) turnBox.textContent = t.review(at, live);
  else if (overBox) turnBox.textContent = overBox;
  else if (game.turn() === me) {
    turnBox.textContent = game.isCheck() ? t.check : t.yourMove;
    if (game.isCheck()) turnBox.classList.add("no");
  } else turnBox.textContent = t.botMove;

  const h = game.history();
  movesBox.innerHTML = "";
  for (let i = 0; i < h.length; i += 2) {
    const s = el("span", null, (i / 2 + 1) + ". " + san(h[i]) + (h[i + 1] ? " " + san(h[i + 1]) : "") + "  ");
    movesBox.append(s);
  }
  captures();
}

/* Полоса побитых фигур — та же, что в роликах: верхняя принадлежит стороне,
   стоящей сверху, нижняя — нижней, и «+N» показывается только у ведущей. */
function captures() {
  const lost = { w: [], b: [] };
  game.history({ verbose: true }).forEach((m) => {
    if (m.captured) lost[m.color === "w" ? "b" : "w"].push(m.captured);
  });
  const pts = (a) => a.reduce((s, p) => s + VAL[p], 0);
  const adv = pts(lost.b) - pts(lost.w);          // плюс — впереди белые
  const draw = (box, side, clk) => {
    box.innerHTML = "";
    const col = side === "w" ? "b" : "w";
    lost[col].forEach((p) => {
      /* Класс нужен ради обводки: чёрная фигура на тёмной полосе сливается
         с фоном, и без светлого контура не видно, сколько их съедено. */
      const i = el("img", "p" + col);
      i.src = "../pieces/" + col + p + ".svg"; box.append(i);
    });
    const d = side === "w" ? adv : -adv;
    if (d > 0) box.append(el("span", "adv", "+" + d));
    if (clk) box.append(clk);
  };
  draw(capTop, me === "w" ? "b" : "w", clkTop);
  draw(capBot, me, clkBot);
  paintClock();
}

function kingBadge(sq, kind, label) {
  const b = el("div", "badge " + kind);
  const [x, y] = xy(sq, me === "b");
  b.style.left = x * 12.5 + "%"; b.style.top = y * 12.5 + "%";
  b.title = label;
  const i = el("i");
  i.innerHTML = kind === "win"
    ? '<svg viewBox="0 0 24 24"><path d="M2 7l5 4.5L12 3l5 8.5L22 7v12H2V7z"/></svg>'
    : '<svg viewBox="0 0 24 24" class="x"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  b.append(i); board.append(b);
}

function say(html, kind) {
  botBox.innerHTML = "";
  if (!html) return;
  const d = el("div", "bot" + (kind ? " " + kind : ""));
  d.append(el("span", "face", "🤖"));
  const s = el("div", "say"); s.append(html); d.append(s);
  botBox.append(d);
  if (kind) d.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/* ——— часы ————————————————————————————————————————————————————————— */

/* Десять минут каждому — рапид, как на chess.com. Часы пускаются с первым
   ходом, а не с открытия страницы: партию здесь начинают, когда сели, а не
   когда вкладку открыли, и терять время на загрузку движка нечестно.
   Время считается от настоящих часов, а не сложением тиков: вкладка в фоне
   тикает реже, и счёт бы отстал. */
const CLOCK = 600;
let clk = { w: CLOCK, b: CLOCK };
let clkTimer = null, clkSince = 0;
let clkTop = null, clkBot = null;

function clockText(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  if (s < 20) return m + ":" + String(Math.floor(s % 60)).padStart(2, "0")
    + "." + Math.floor((s * 10) % 10);
  return m + ":" + String(Math.floor(s % 60)).padStart(2, "0");
}

function clockNow() {
  const side = game.turn();
  const left = Object.assign({}, clk);
  if (clkTimer) left[side] = clk[side] - (Date.now() - clkSince) / 1000;
  return left;
}

function paintClock() {
  if (!clkTop) return;
  const left = clockNow();
  const mine = me, his = me === "w" ? "b" : "w";
  const set = (box, side) => {
    box.textContent = clockText(left[side]);
    box.className = "clock"
      + (clkTimer && game.turn() === side ? " on" : "")
      + (left[side] <= 30 ? " low" : "");
  };
  set(clkBot, mine); set(clkTop, his);
}

function clockStart() {
  if (clkTimer || overBox) return;
  clkSince = Date.now();
  clkTimer = setInterval(() => {
    const side = game.turn();
    if (clk[side] - (Date.now() - clkSince) / 1000 <= 0) {
      clk[side] = 0; clockStop(); paintClock();
      return finish("time");
    }
    paintClock();
  }, 100);
  paintClock();
}

/* Снять с часов то, что натикало за ход, и переключить их на другого. */
function clockSwitch() {
  if (!clkTimer) return clockStart();
  const prev = game.turn() === "w" ? "b" : "w";   // ходил тот, чья очередь прошла
  clk[prev] = Math.max(0, clk[prev] - (Date.now() - clkSince) / 1000);
  clkSince = Date.now();
  paintClock();
}

function clockStop() {
  if (!clkTimer) return;
  const side = game.turn();
  clk[side] = Math.max(0, clk[side] - (Date.now() - clkSince) / 1000);
  clearInterval(clkTimer); clkTimer = null;
  paintClock();
}

function clockReset() {
  if (clkTimer) { clearInterval(clkTimer); clkTimer = null; }
  clk = { w: CLOCK, b: CLOCK };
}

/* ——— кто играет ——————————————————————————————————————————————————— */

/* Партия считается в рейтинг, только если в ней не брали ход назад и не
   просили подсказку. Иначе число перестало бы что-либо значить: выиграть
   с откатами можно у кого угодно. На chess.com рейтинговые партии ровно
   поэтому и идут без возврата хода. */
let clean = true;
let meBox = null;

function meCard() {
  const t = T[LANG];
  const d = el("div", "me");
  const p = Rating.load();

  if (!p) {
    const b = el("button", "go", t.myRating);
    b.onclick = () => {
      d.innerHTML = "";
      const row = el("div", "row");
      const inp = el("input");
      inp.type = "text"; inp.placeholder = t.namePh; inp.maxLength = 24;
      const ok = el("button", "go", t.nameGo);
      const done = () => { if (Rating.register(inp.value)) refreshMe(); };
      ok.onclick = done;
      inp.onkeydown = (e) => { if (e.key === "Enter") done(); };
      row.append(inp, ok); d.append(row);
      d.append(el("p", "note", t.onlyHere));
      inp.focus();
    };
    d.append(b);
    return d;
  }

  const n = Rating.games(p);
  const head = el("div", "row");
  head.append(el("b", null, p.name));
  head.append(el("span", "r", String(Math.round(p.r))));
  d.append(head);
  const left = Rating.SETTLED - n;
  d.append(el("p", "note", left > 0 ? t.prov(left) : t.score(p.w, p.l, p.d)));
  const f = el("button", "link", t.forget);
  f.onclick = () => { Rating.forget(); refreshMe(); };
  d.append(f);
  return d;
}

function refreshMe() {
  if (!meBox) return;
  const fresh = meCard();
  meBox.replaceWith(fresh);
  meBox = fresh;
}

/* ——— просмотр сыгранного ————————————————————————————————————————— */

/* viewPly — какой полуход сейчас на доске; null значит живую позицию. Пока
   смотришь прошлое, ходить нельзя: партия идёт своим чередом, а доска просто
   показывает, как к ней пришли. Любой клик по доске возвращает в партию. */
let viewPly = null, navAuto = null;
const navBtn = {};
/* Кто выиграл и кому поставили мат — чтобы значки можно было снять на время
   просмотра и вернуть, когда доска вернётся в законченную партию. Висеть над
   королём посреди сыгранного им незачем: там ещё ничего не кончилось. */
let endBadges = null;

/* Позиция после n полуходов. Считается заново из ходов: держать рядом второй
   экземпляр партии — значит однажды забыть его обновить. */
function posAt(n) {
  const g = new Chess();
  game.history().slice(0, n).forEach((x) => g.move(x));
  return g;
}

function showAt(n) {
  const live = game.history().length;
  const was = viewPly === null ? live : viewPly;
  viewPly = n >= live ? null : Math.max(0, n);
  const now = viewPly === null ? live : viewPly;
  sel = null; svg.innerHTML = "";
  const g = viewPly === null ? game : posAt(viewPly);
  Object.values(pieces).forEach((i) => i.remove());
  pieces = {};
  g.board().forEach((row) => row.forEach((p) => { if (p) put(p.square, p.color + p.type); }));
  drawBadges();
  /* Шаг вперёд звучит так же, как если бы ход делали сейчас: партию листают,
     чтобы её пережить заново, а не чтобы посмотреть немое кино. Прыжок через
     всю партию молчит — иначе на «в конец» разом сыграли бы восемьдесят. */
  if (now === was + 1) {
    const mv = game.history({ verbose: true })[now - 1];
    if (mv) moveSfx(mv, g.isCheck() && !g.isCheckmate());
    if (g.isCheckmate()) setTimeout(() => sfx("mate"), 190);
  }
  paint();
}

function drawBadges() {
  board.querySelectorAll(".badge").forEach((x) => x.remove());
  if (viewPly !== null || !endBadges) return;
  endBadges.forEach(([sq, kind, label]) => kingBadge(sq, kind, label));
}

function toLive() {
  stopNav();
  if (viewPly !== null) showAt(game.history().length);
}

function navPlay() {
  if (navAuto) return stopNav();
  const live = game.history().length;
  if (!live) return;
  if (viewPly === null) showAt(0);
  navAuto = setInterval(() => {
    const now = game.history().length;
    const at = viewPly === null ? now : viewPly;
    if (at >= now) return stopNav();
    showAt(at + 1);
  }, 900);
  paint();
}

function stopNav() {
  if (navAuto) { clearInterval(navAuto); navAuto = null; paint(); }
}

/* ——— ход человека ————————————————————————————————————————————————— */

let sel = null;

function click(sq) {
  /* Смотришь прошлое — клик по доске просто возвращает в партию. */
  if (viewPly !== null) return toLive();
  if (busy || overBox || game.turn() !== me) return;
  /* Нажал ту же фигуру второй раз — передумал: снять выбор и точки под ним. */
  if (sel === sq) { sel = null; paint(); return; }
  const p = game.get(sq);
  if (sel && sel !== sq) {
    const legal = game.moves({ square: sel, verbose: true }).find((m) => m.to === sq);
    if (legal) return legal.promotion ? askPromo(sel, sq) : human(sel, sq);
  }
  if (p && p.color === me) { sel = sq; paint(); return; }
  sel = null; paint();
}

function askPromo(from, to) {
  const t = T[LANG];
  const ov = el("div", "promo");
  const box = el("div", "box");
  box.append(el("p", null, t.promo));
  const row = el("div", "row");
  ["q", "r", "b", "n"].forEach((p) => {
    const b = el("button");
    const i = el("img"); i.src = "../pieces/" + me + p + ".svg"; b.append(i);
    b.onclick = () => { ov.remove(); human(from, to, p); };
    row.append(b);
  });
  box.append(row); ov.append(box); document.body.append(ov);
}

function human(from, to, promotion) {
  let mv;
  try { mv = game.move({ from, to, promotion: promotion || "q" }); }
  catch (e) { board.classList.add("shake"); setTimeout(() => board.classList.remove("shake"), 320); return; }
  sel = null; svg.innerHTML = "";
  visual(mv); paint(); say(null);
  /* Совет считался заранее, пока человек думал, — поэтому сравнение бесплатно. */
  const advice = coach; coach = null;
  /* Пока робот ведёт ловушку, тренер молчит. Иначе он предупредит ровно на
     том ходе, ради которого ловушка и ставилась, и урок пропадёт: сначала
     человек должен попасться, и только потом услышать, во что. */
  const inTrap = following && book && book.has(
    uciHistory().map((u) => u.slice(0, 4)).join(" "));
  if (!inTrap && advice && advice.best && advice.best.slice(0, 4) !== from + to)
    blunderCheck(advice, mv);
  step();
}

/* Плохой ход виден по тому, насколько просела оценка позиции. Оба числа —
   от лица человека, оба посчитаны одним и тем же сильным поиском, так что
   уровень соперника на подсказку не влияет. */
function blunderCheck(advice, mv) {
  const fen = game.fen();
  engine.search(uciHistory(), COACH, fen).then((r) => {
    if (r.fen !== fen || r.score == null || advice.score == null) return;
    const now = r.kind === "mate" ? (r.score > 0 ? 3000 : -3000) : r.score;   // от лица робота
    const was = advice.kind === "mate" ? (advice.score > 0 ? 3000 : -3000) : advice.score;
    if (was - (-now) < BLUNDER) return;      // -now — та же оценка от лица человека
    const t = T[LANG];
    const d = document.createDocumentFragment();
    d.append(el("p", null, t.blunder));
    const u = el("button", "undo", t.takeback);
    u.onclick = () => { takeback(); say(null); };
    d.append(u);
    d.append(el("p", "sub", t.blunderSub));
    say(d, "warn");
  });
}

function takeback() {
  clean = false;
  if (busy || !game.history().length) return;
  /* Снять последний полуход, а если он оказался робота — снять и свой: вернуть
     нужно к той позиции, где человек снова ходит. */
  game.undo();
  if (game.turn() !== me && game.history().length) game.undo();
  sel = null; coach = null; following = null; overBox = null; sprungTrap = null;
  stopNav(); viewPly = null; endBadges = null;
  /* Взял ход назад — часам вернулось бы несправедливо много или мало; такая
     партия всё равно уже не в зачёт, поэтому просто заводим их заново. */
  clockReset();
  svg.innerHTML = "";
  board.querySelectorAll(".badge").forEach((x) => x.remove());
  rebuild(); paint(); say(null);
  step();
}

function showHint() {
  clean = false;
  if (overBox || game.turn() !== me) return;
  const t = T[LANG];
  if (coach && coach.best) { arrow(coach.best); say(el("p", null, t.hintSay)); return; }
  const fen = game.fen();
  engine.search(uciHistory(), COACH, fen).then((r) => {
    if (r.fen !== fen || !r.best) return;
    coach = r; arrow(r.best); say(el("p", null, t.hintSay));
  });
}

function arrow(uci) {
  svg.innerHTML = "";
  const flip = me === "b";
  const c = (sq) => { const [x, y] = xy(sq, flip); return [x * 100 + 50, y * 100 + 50]; };
  const [ax, ay] = c(uci.slice(0, 2)), [bx, by] = c(uci.slice(2, 4));
  const a = Math.atan2(by - ay, bx - ax), HEAD = 34;
  const g = document.createElementNS(svg.namespaceURI, "g");
  const l = document.createElementNS(svg.namespaceURI, "line");
  l.setAttribute("x1", ax); l.setAttribute("y1", ay);
  l.setAttribute("x2", bx - Math.cos(a) * HEAD * 0.7);
  l.setAttribute("y2", by - Math.sin(a) * HEAD * 0.7);
  l.setAttribute("stroke", "#51b45a"); l.setAttribute("stroke-width", 11);
  l.setAttribute("stroke-linecap", "round");
  const p = (k, d) => (bx - Math.cos(a) * d + Math.cos(a + Math.PI / 2) * HEAD * k) + ","
    + (by - Math.sin(a) * d + Math.sin(a + Math.PI / 2) * HEAD * k);
  const head = document.createElementNS(svg.namespaceURI, "polygon");
  head.setAttribute("points", p(0, 0) + " " + p(0.42, HEAD) + " " + p(-0.42, HEAD));
  head.setAttribute("fill", "#51b45a");
  g.append(l, head); svg.append(g);
}

/* ——— ход робота ——————————————————————————————————————————————————— */

function uciHistory() {
  return game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ""));
}

function step() {
  if (overBox) return;
  if (game.isGameOver()) return finish();
  if (game.turn() === me) {
    /* Пока человек думает, движок уже считает за него — тогда «Подсказка»
       отвечает мгновенно, а плохой ход ловится без второй паузы. */
    const fen = game.fen();
    engine.search(uciHistory(), COACH, fen).then((r) => { if (r.fen === fen) coach = r; });
    thinkBox.textContent = "";
    return;
  }
  busy = true;
  const t = T[LANG];
  thinkBox.innerHTML = "";
  thinkBox.append(document.createTextNode(t.thinking + " "), el("span", "dot", "●"));

  const bk = trapsOn ? pickBook() : null;
  const t0 = Date.now();
  const go = bk
    ? Promise.resolve({ best: bk.uci })
    : engine.search(uciHistory(), LEVELS[level], game.fen());

  go.then((r) => new Promise((res) => {
    setTimeout(() => res(r), Math.max(0, BOT_PAUSE - (Date.now() - t0)));
  })).then((r) => {
    busy = false; thinkBox.textContent = "";
    if (!r.best || overBox) return;
    /* Робот ходит и когда человек листает сыгранное: доску надо вернуть в
       партию до хода, иначе фигура поедет из позиции, которой уже нет. */
    toLive();
    let mv;
    try { mv = game.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] || "q" }); }
    catch (e) { following = null; return step(); }
    visual(mv); paint();
    if (bk && bk.last) sprung(bk.trap);
    step();
  });
}

/* Какую ловушку вести. Если уже ведём — продолжаем её, иначе берём любую из
   тех, что начинаются отсюда: так партии не повторяются одна в одну. */
function pickBook() {
  if (!book) return null;
  const key = uciHistory().map((u) => u.slice(0, 4)).join(" ");
  const list = book.get(key);
  if (!list || !list.length) { following = null; return null; }
  const mine = following ? list.filter((x) => x.trap.id === following) : list;
  const pick = (mine.length ? mine : list)[Math.floor(Math.random() * (mine.length ? mine.length : list.length))];
  following = pick.trap.id;
  return pick;
}

function sprung(trap) {
  sprungTrap = trap;
  say(trapSay(trap), "good");
}

/* Та же врезка нужна и внутри карточки «конец партии»: почти все наши ловушки
   кончаются матом, и без этого разбор затирался бы ровно в тот миг, ради
   которого ловушка и ставилась. */
function trapSay(trap) {
  const t = T[LANG];
  const d = document.createDocumentFragment();
  d.append(el("p", null, t.sprung + " " + trap.lesson + ": " + (trap.title[LANG] || trap.title.ru)));
  const a = el("a", "go"); a.href = "../#/t/" + trap.id; a.textContent = t.seeIt + " \u00a0→";
  d.append(a);
  d.append(el("p", "sub", t.sprungSub));
  return d;
}

/* ——— конец партии ————————————————————————————————————————————————— */

function finish(how) {
  if (overBox) return;          // партия кончается один раз
  clockStop();
  const t = T[LANG];
  /* Мат слышно, а не только видно. С задержкой — иначе он сливается со
     звуком самого хода, которым мат и поставлен. */
  /* Партия кончилась — это слышно, чем бы она ни кончилась: матом, сдачей,
     флагом или ничьей. Молчать на сдаче незачем, конец есть конец. */
  setTimeout(() => sfx("mate"), 190);
  let title, sub, cls;
  if (how === "resign") { title = t.resigned; sub = t.youLoseSub; cls = "lose"; }
  else if (how === "time") {
    /* Время вышло у того, чья была очередь ходить. */
    const lost = game.turn() === me;
    title = lost ? t.timeOut : t.timeWin;
    sub = lost ? t.youLoseSub : t.youWinSub;
    cls = lost ? "lose" : "win";
  }
  else if (game.isCheckmate()) {
    const lost = game.turn() === me;
    title = lost ? t.youLose : t.youWin;
    sub = lost ? t.youLoseSub : t.youWinSub;
    cls = lost ? "lose" : "win";
  } else {
    title = game.isStalemate() ? t.stale
      : game.isThreefoldRepetition() ? t.rep
      : game.isInsufficientMaterial() ? t.mat : t.fifty;
    sub = t.drawSub; cls = "";
  }
  overBox = title;
  sel = null;            // партия кончилась — снять выбор и точки под ним
  paint();
  /* Корона победителю, крест проигравшему — то же, что в тренажёре. При
     ничьей никто ничего не получает: вешать корону обоим было бы враньём. */
  if (cls) {
    const lost = how === "resign" ? me : game.turn();
    const won = lost === "w" ? "b" : "w";
    const king = {};
    game.board().forEach((row) => row.forEach((p) => {
      if (p && p.type === "k") king[p.color] = p.square;
    }));
    endBadges = [];
    if (king[won]) endBadges.push([king[won], "win", t.won]);
    const why = how === "resign" ? t.gaveUp : how === "time" ? t.flagged : t.mated;
    if (king[lost]) endBadges.push([king[lost], "lose", why]);
    drawBadges();
  }
  /* Рейтинг считается здесь же: результат уже известен, уровень робота тоже,
     а ничья — это пол-очка, как в любой таблице. */
  let rate = null;
  const player = Rating.load();
  if (player) {
    /* Просроченное время — такое же поражение, как мат: партия сыграна. */
    const sc = how === "resign" ? 0
      : how === "time" ? (game.turn() === me ? 0 : 1)
      : game.isCheckmate() ? (game.turn() === me ? 0 : 1) : 0.5;
    if (clean) { rate = Rating.record(level, sc); refreshMe(); }
  }

  const box = el("div", "over" + (cls ? " " + cls : ""));
  box.append(el("h2", null, title), el("p", null, sub));
  if (rate) {
    const r = el("p", "rate");
    r.append(el("b", null, t.gained(rate.delta)));
    r.append(el("span", null, "  " + rate.before + " → " + rate.after));
    box.append(r);
  } else if (player) {
    box.append(el("p", "rate dim", t.notRated));
  }
  if (sprungTrap) { const w = el("div", "trapline"); w.append(trapSay(sprungTrap)); box.append(w); }
  const b = el("button", null, t.again);
  b.className = "";
  const row = el("div", "btns"); row.append(b); box.append(row);
  b.onclick = () => newGame(me);
  botBox.innerHTML = ""; botBox.append(box);
}

/* ——— язык ————————————————————————————————————————————————————————— */

document.querySelectorAll(".lang button").forEach((b) => {
  b.onclick = () => {
    LANG = b.dataset.lang; Lang.remember(LANG);
    document.querySelectorAll(".lang button").forEach((x) =>
      x.setAttribute("aria-pressed", String(x.dataset.lang === LANG)));
    document.documentElement.lang = LANG;
    if (game) render();
  };
  b.setAttribute("aria-pressed", String(b.dataset.lang === LANG));
});
document.documentElement.lang = LANG;

/* Окошко наружу — только чтение, ничего не меняет. Нужно, чтобы партию можно
   было проверить скриптом: без него не видно, какую ловушку робот ведёт. */
window.__state = () => ({
  fen: game && game.fen(),
  moves: game ? uciHistory() : [],
  following,
  level,
  me,
  best: coach && coach.best,
  over: overBox,
});

boot();
