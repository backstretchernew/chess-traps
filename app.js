/* Правила нужны ровно для одного: показать точками, куда фигура может пойти.
   Сама ловушка по-прежнему принимает только свой ход — это тренажёр, а не
   партия; но человек должен видеть то же, что видит на любой доске. */
import { Chess } from "./vendor/chess.js";
import * as Lang from "./lang.js";

/* Тренажёр ловушек. Статическая страница: данные — trainer/traps.json,
   который собирается из самих уроков (node trainer-data.cjs в корне Chess).
   Своего списка партий здесь нет и быть не должно.

   Соперник не думает: он отвечает ровно ходами урока. Это не упрощение
   «на потом» — задача в первую минуту не «сыграй партию», а «повтори руками
   то, что только что видел». Настоящий движок нужен позже, чтобы доигрывать
   позицию, и он отдельная работа. */

const T = {
  ru: {
    lead: "Ловушки из наших уроков. Выбери любую — и поставь её сам, своими руками.",
    yourMove: "Твой ход", think: "Соперник отвечает…",
    wrong: "Не тот ход. Попробуй ещё.",
    hint: "Подсказка", again: "Сначала", list: "Все ловушки",
    hintOn: "Нужный ход начинается с подсвеченного поля.",
    doneW: "Готово — ловушка поставлена.",
    watch: "Посмотреть ролик", lesson: "УРОК",
    prev: "Ход назад", next: "Ход вперёд",
    first: "В начало", last: "В конец",
    playMoves: "Проиграть", pause: "Пауза",
    mated: "Мат", won: "Выиграл",
    from: "Тот самый урок с ролика. Ниже — всё, что в нём было.",
    allTraps: "Все ловушки",
    pick: "Пришёл с ролика? Нажми его номер — он стоит в названии ролика.",
    nextStep: "Дальше —", sameVideo: "Из того же ролика —",
    lastStep: "Это был последний шаг урока.",
    playTtl: "Сыграй партию с роботом-тренером",
    playSub: "Он знает все ловушки из этих уроков и поставит их тебе. Пять уровней — от новичка до «без пощады».",
    play: "Играть с роботом",
    youPlay: (s) => "Ты играешь за " + (s === "w" ? "белых" : "чёрных"),
  },
  en: {
    lead: "Traps from our lessons. Pick one and pull it off yourself.",
    yourMove: "Your move", think: "Opponent replies…",
    wrong: "Not that move. Try again.",
    hint: "Hint", again: "Restart", list: "All traps",
    hintOn: "The move you want starts on the highlighted square.",
    doneW: "Done — you pulled it off.",
    watch: "Watch the video", lesson: "LESSON",
    prev: "Back one move", next: "Forward one move",
    first: "To the start", last: "To the end",
    playMoves: "Play through", pause: "Pause",
    mated: "Checkmated", won: "Winner",
    from: "The lesson from your video. Everything it covered is below.",
    allTraps: "All traps",
    pick: "Came from a video? Tap its number — it is in the video title.",
    nextStep: "Next —", sameVideo: "From the same video —",
    lastStep: "That was the last step of the lesson.",
    playTtl: "Play a full game against the robot coach",
    playSub: "It knows every trap in these lessons and will set them for you. Five levels, from beginner to no mercy.",
    play: "Play the robot",
    youPlay: (s) => "You play " + (s === "w" ? "White" : "Black"),
  },
};

let LANG = Lang.detect();
let TRAPS = [];

/* Снимается на верхнем уровне: позже document.currentScript уже null. */
const VER = (document.currentScript && (document.currentScript.src.split("?v=")[1] || "")) || "";

const FILES = "abcdefgh";
const INITIAL = (() => {
  const back = ["r", "n", "b", "q", "k", "b", "n", "r"], p = {};
  for (let i = 0; i < 8; i++) {
    p[FILES[i] + "1"] = "w" + back[i];
    p[FILES[i] + "2"] = "wp";
    p[FILES[i] + "7"] = "bp";
    p[FILES[i] + "8"] = "b" + back[i];
  }
  return p;
})();

/* Доска следует повороту ролика: выигравшая сторона внизу. */
function xy(sq, flip) {
  const f = FILES.indexOf(sq[0]), r = +sq[1];
  return flip ? [7 - f, r - 1] : [f, 8 - r];
}
const el = (t, c, h) => {
  const n = document.createElement(t);
  if (c) n.className = c;
  if (h != null) n.innerHTML = h;
  return n;
};

/* Стрелки на клавиатуре делают то же, что кнопки. Обработчик один на всю
   страницу, а на какую ловушку он смотрит — говорит NAV: вешать новый на
   каждую перерисовку значило бы копить обработчики. */
let NAV = null;
window.addEventListener("keydown", (e) => {
  if (!NAV) return;
  const inField = e.target && e.target.closest && e.target.closest("input, textarea");
  if (inField) return;
  if (e.key === "ArrowLeft") { e.preventDefault(); NAV.back(); }
  if (e.key === "ArrowRight") { e.preventDefault(); NAV.fwd(); }
});

/* ---------- список ---------- */
/* `from` — номер урока, с ролика которого человек пришёл: тогда и показываем
   этот урок, а не все сорок четыре ловушки. Узнать номер самим неоткуда —
   TikTok не передаёт сайту ни ссылающуюся страницу, ни что-либо ещё, — зато он
   стоит в названии ролика, и адрес короткий: .../chess-traps/#18 (длинный
   #/l/18 тоже работает). Пришёл по голому адресу из биографии — над списком
   стоит ряд номеров, чтобы он нажал свой. */
function renderList(from) {
  NAV = null;
  const t = T[LANG];
  const m = document.getElementById("app");
  m.innerHTML = "";

  const mine = from ? TRAPS.filter((x) => x.lesson === from) : [];
  /* В коротком уроке ловушка одна — список из одной карточки показывать
     незачем, человек и так пришёл именно за ней. */
  if (mine.length === 1) return location.replace("#/t/" + mine[0].id);

  if (mine.length) {
    const b = el("a", "back", "← " + t.allTraps); b.href = "#/";
    m.append(b);
    m.append(el("div", "no", t.lesson + " " + from));
    m.append(el("h1", "only", mine[0].title[LANG] || mine[0].title.ru));
    m.append(el("p", "lead", t.from));
    m.append(grid(mine));
    m.append(playCard());
    return;
  }

  m.append(el("p", "lead", t.lead));
  const pick = el("div", "pick");
  pick.append(el("div", "pl", t.pick));
  [...new Set(TRAPS.map((x) => x.lesson))].sort((a, b) => b - a).forEach((n) => {
    const a = el("a", "ln", String(n)); a.href = "#" + n; pick.append(a);
  });
  m.append(pick);
  m.append(playCard());
  /* Свежие уроки первыми: человек приходит по ссылке из профиля, а в ленте
     у него сейчас именно последний ролик. */
  m.append(grid(TRAPS.slice().sort((a, b) => b.lesson - a.lesson)));
}

/* Блок про игру. Он один и тот же на общем списке и на странице урока —
   разный только порядок: пришедшему с ролика сначала нужен его урок. */
function playCard() {
  const t = T[LANG];
  const d = el("div", "pl-card");
  d.append(el("div", "t", t.playTtl));
  d.append(el("div", "s", t.playSub));
  const a = el("a", "go", t.play + "\u00a0\u2192"); a.href = Lang.withLang("play/", LANG);
  d.append(a);
  return d;
}

function grid(list) {
  const g = el("div", "grid");
  list.forEach((t) => {
    const a = el("a", "card");
    a.href = "#/t/" + t.id;
    const st = t.step && (t.step[LANG] || t.step.ru);
    a.append(el("div", "no", T[LANG].lesson + " " + t.lesson + (st ? " · " + st : "")));
    a.append(el("div", "ttl", t.title[LANG] || t.title.ru));
    a.append(el("div", "hk", t.hook[LANG] || t.hook.ru));
    g.append(a);
  });
  return g;
}

/* ---------- одна ловушка ---------- */
function renderTrap(trap) {
  const m = document.getElementById("app");
  m.innerHTML = "";
  const t = T[LANG];
  const human = trap.winner;                 // играет тот, кто выигрывает
  let ply = 0, sel = null, wrong = 0, hinting = false;
  let timer = null, doneBox = null, auto = null;

  /* Шаги одного урока, в порядке файла — он же порядок сцен в ролике.
     У уроков 2 и 4-13 это настоящая последовательность («ШАГ 2 ИЗ 3»
     продолжает первый), у 1 и 3 — три разные ловушки из одного ролика.
     Играть дальше есть что и там и там, разница только в подписи. */
  const steps = TRAPS.filter((x) => x.lesson === trap.lesson);
  const nextTrap = steps[steps.findIndex((x) => x.id === trap.id) + 1] || null;

  const back = el("a", "back", "← " + t.list); back.href = "#/";
  m.append(back);

  const wrap = el("div", "play");
  const left = el("div"); const right = el("div", "side");

  const bw = el("div", "boardwrap");
  const ranks = el("div", "ranks"), files = el("div", "files");
  const board = el("div", "board");
  bw.append(ranks, board, el("div"), files);
  left.append(bw);

  for (let i = 0; i < 8; i++) {
    const r = trap.flip ? i + 1 : 8 - i;
    ranks.append(el("div", null, String(r)));
    files.append(el("div", null, FILES[trap.flip ? 7 - i : i]));
  }

  const squares = {};
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const f = FILES[trap.flip ? 7 - x : x], r = trap.flip ? y + 1 : 8 - y;
    const sq = f + r;
    const d = el("div", "sq");
    d.style.left = x * 12.5 + "%"; d.style.top = y * 12.5 + "%";
    d.style.background = (x + y) % 2 ? "var(--dark)" : "var(--light)";
    d.dataset.sq = sq;              // чтобы поле можно было найти снаружи
    d.onclick = () => click(sq);
    board.append(d); squares[sq] = d;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "arrows"); svg.setAttribute("viewBox", "0 0 800 800");
  board.append(svg);

  const pieces = {};
  function place(sq, code) {
    const img = el("img", "pc");
    img.src = "pieces/" + code + ".svg"; img.alt = "";
    const [x, y] = xy(sq, trap.flip);
    img.style.left = x * 12.5 + "%"; img.style.top = y * 12.5 + "%";
    board.append(img); pieces[sq] = img;
  }

  /* Позиция после n полуходов, посчитанная от начальной. Ход назад можно было
     бы отменять по месту, но тогда пришлось бы помнить ещё и всех съеденных;
     доска маленькая, дешевле пересчитать — и разойтись с ней уже нельзя. */
  function posAt(n) {
    const p = Object.assign({}, INITIAL);
    for (let i = 0; i < n; i++) {
      const mv = trap.moves[i];
      p[mv.to] = p[mv.from];        // съеденная на `to` затирается сама
      delete p[mv.from];
    }
    return p;
  }
  /* Та же позиция, но глазами правил: нужна только ради точек. Считается
     заново при смене полухода и запоминается — иначе chess.js переигрывал бы
     партию на каждую перерисовку. */
  let rulesPly = -1, rulesGame = null;
  function rulesAt(n) {
    if (rulesPly === n) return rulesGame;
    const g = new Chess();
    for (let i = 0; i < n; i++) {
      const m = trap.moves[i];
      try { g.move({ from: m.from, to: m.to, promotion: "q" }); }
      catch (e) { rulesPly = n; return (rulesGame = null); }
    }
    rulesPly = n; return (rulesGame = g);
  }

  function rebuild(n) {
    Object.values(pieces).forEach((i) => i.remove());
    Object.keys(pieces).forEach((k) => delete pieces[k]);
    const p = posAt(n);
    Object.keys(p).forEach((sq) => place(sq, p[sq]));
  }
  rebuild(0);
  NAV = { back: goBack, fwd: goFwd };

  /* Все звуки доски считает `tools/make-sfx.py` — 29.12.2026 их опустили:
     сперва взятие, шах и мат подтянули к тембру хода (шах звенел на 1437 Гц
     при 183 Гц у хода), потом опустили и сам ход, до 166 Гц. Звуки роликов
     это не трогает, там свои файлы. Браузер даёт играть звук только после
     первого действия человека, поэтому первый ход, который делается сам,
     может пройти молча — так и задумано браузером.

     `?s=` — версия, у каждого файла своя: GitHub Pages отдаёт .wav из кеша,
     и без неё старый звук живёт у вернувшегося зрителя. Поднимается у того
     файла, чьи числа поменялись в make-sfx.py. */
  const SFX = {
    move: new Audio("sfx/move.wav?s=3"),
    capture: new Audio("sfx/capture.wav?s=3"),
    check: new Audio("sfx/check.wav?s=4"),
    mate: new Audio("sfx/mate.wav?s=3"),
  };
  SFX.move.volume = 0.5; SFX.capture.volume = 0.6;
  SFX.check.volume = 0.5; SFX.mate.volume = 0.5;
  /* Шах слышно прямо из записи хода: «Фе4+» — шах, «Фg6#» — мат. Взятие
     берётся не из записи, а с доски: в `apply()` видно, стояла ли на поле
     чужая фигура. Рокировки в ловушках нет — verify.cjs её не пропускает,
     так что и звука для неё здесь не нужно. */
  function sfx(cap) {
    const a = typeof cap === "string" ? (SFX[cap] || SFX.move)
      : cap ? SFX.capture : SFX.move;
    try { a.currentTime = 0; const q = a.play(); if (q) q.catch(() => {}); } catch (e) {}
  }

  const turn = el("div", "turn");
  const moves = el("div", "moves");
  right.append(el("h1", null, trap.title[LANG] || trap.title.ru));
  right.append(el("p", "hook", trap.hook[LANG] || trap.hook.ru));
  if (steps.length > 1) {
    const bar = el("div", "steps");
    steps.forEach((x, i) => {
      const here = x.id === trap.id;
      const b = el(here ? "span" : "a", "st" + (here ? " on" : ""), String(i + 1));
      if (!here) b.href = "#/t/" + x.id;
      b.title = x.hook[LANG] || x.hook.ru;
      bar.append(b);
    });
    right.append(bar);
  }
  right.append(turn, moves);

  /* Пять кнопок, как на любой шахматной доске: в начало, шаг назад,
     проиграть, шаг вперёд, в конец. Средняя — и пуск, и пауза. */
  const nav = el("div", "nav");
  const bFirst = el("button", null, "⏮"), bPrev = el("button", null, "◀");
  const bPlay = el("button", "pl", "▶");
  const bNext = el("button", null, "▶"), bLast = el("button", null, "⏭");
  [[bFirst, t.first], [bPrev, t.prev], [bPlay, t.playMoves],
   [bNext, t.next], [bLast, t.last]].forEach(([b, lab]) => {
    b.title = lab; b.setAttribute("aria-label", lab);
  });
  bFirst.onclick = toStart; bPrev.onclick = goBack;
  bPlay.onclick = playPause;
  bNext.onclick = goFwd; bLast.onclick = toEnd;
  nav.append(bFirst, bPrev, bPlay, bNext, bLast);
  right.append(nav);

  const btns = el("div", "btns");
  const bHint = el("button", null, t.hint);
  const bAgain = el("button", null, t.again);
  bHint.onclick = () => { hinting = true; paint(); };
  bAgain.onclick = () => renderTrap(trap);
  btns.append(bHint, bAgain);
  const vid = trap.video[LANG] || trap.video.ru || trap.video.en;
  if (vid) {
    const a = el("a", null, t.watch); a.href = vid; a.target = "_blank";
    a.rel = "noopener noreferrer"; btns.append(a);
  }
  /* Доиграл ловушку — следующий шаг уже не ловушка, а партия. */
  const pl = el("a", "hot", t.play); pl.href = Lang.withLang("play/", LANG);
  btns.append(pl);
  right.append(btns);
  wrap.append(left, right); m.append(wrap);

  function paint() {
    Object.values(squares).forEach((s) => s.classList.remove("hl", "mv", "cap"));
    if (sel) {
      squares[sel].classList.add("hl");
      /* Точки — куда эта фигура может пойти по правилам, как на любой доске.
         Приняв, ловушка всё равно примет только свой ход: точки показывают
         возможности, а не ответ. */
      const g = rulesAt(ply);
      if (g) g.moves({ square: sel, verbose: true }).forEach((m) => {
        const d = squares[m.to];
        if (!d) return;
        d.classList.add("mv");
        if (m.captured) d.classList.add("cap");
      });
    }
    if (hinting && ply < trap.moves.length) squares[trap.moves[ply].from].classList.add("hl");
    const mine = ply < trap.moves.length && (ply % 2 === 0 ? "w" : "b") === human;
    turn.className = "turn" + (wrong ? " no" : "");
    turn.textContent = ply >= trap.moves.length ? t.doneW
      : wrong ? t.wrong : mine ? t.yourMove : t.think;
    moves.innerHTML = trap.moves.slice(0, ply).map((x) => "<b>" + x.t + "</b>").join("  ");
    if (hinting && ply < trap.moves.length) moves.innerHTML += "<br>" + t.hintOn;
    bFirst.disabled = bPrev.disabled = ply === 0;
    bNext.disabled = bLast.disabled = ply >= trap.moves.length;
    bPlay.textContent = auto ? "⏸" : "▶";
    bPlay.title = auto ? t.pause : t.playMoves;
    bPlay.setAttribute("aria-label", bPlay.title);
  }

  /* `chain` — продолжать ли за соперника самому. У стрелок он выключен,
     иначе шаг вперёд тут же доигрывал бы ответ и шаг назад воевал бы с ним. */
  function apply(mv, chain) {
    clearTimeout(timer);
    /* Поле `cap` из verify.cjs — ДОМАШНЕЕ поле съеденной фигуры: ролику оно
       нужно, чтобы положить верную иконку в счётчик побитых. Съедена же она
       на `to`. Поэтому убираем то, что стоит на `to`, а не на `cap`: иначе
       пешка, успевшая походить, остаётся лежать под фигурой, и доска
       показывает чужой цвет. Взятия на проходе в уроках нет. */
    const img = pieces[mv.from];
    const taken = pieces[mv.to];
    if (taken && taken !== img) taken.remove();
    delete pieces[mv.from]; pieces[mv.to] = img;
    const [x, y] = xy(mv.to, trap.flip);
    img.style.left = x * 12.5 + "%"; img.style.top = y * 12.5 + "%";
    sfx((mv.t || "").indexOf("+") >= 0 ? "check" : !!taken);
    ply++; sel = null; wrong = 0; hinting = false;
    paint();
    if (ply >= trap.moves.length) { timer = setTimeout(finish, 350); return; }
    if (chain && (ply % 2 === 0 ? "w" : "b") !== human)
      timer = setTimeout(() => apply(trap.moves[ply], true), 480);
  }

  function goBack() {
    stopAuto();
    if (!ply) return;
    clearTimeout(timer);
    ply--; sel = null; wrong = 0; hinting = false;
    rebuild(ply); clearFinish(); paint();
    sfx(false);
  }
  function goFwd() {
    if (ply >= trap.moves.length) return;
    apply(trap.moves[ply], false);
  }
  function toStart() {
    stopAuto();
    if (!ply) return;
    ply = 0; sel = null; wrong = 0; hinting = false;
    rebuild(0); clearFinish(); paint();
  }
  function toEnd() {
    stopAuto();
    if (ply >= trap.moves.length) return;
    ply = trap.moves.length; sel = null; wrong = 0; hinting = false;
    rebuild(ply); paint(); sfx(false); finish();
  }
  /* Проигрывание: тот же шаг вперёд, только сам. Любое действие руками его
     обрывает, иначе доска уезжала бы из-под человека. */
  function playPause() {
    if (auto) return stopAuto();
    if (ply >= trap.moves.length) toStart();
    auto = setInterval(() => {
      if (ply >= trap.moves.length) return stopAuto();
      goFwd();
    }, 900);
    paint();
  }
  function stopAuto() {
    if (auto) { clearInterval(auto); auto = null; paint(); }
  }
  function clearFinish() {
    svg.innerHTML = "";
    board.querySelectorAll(".badge").forEach((b) => b.remove());
    if (doneBox) { doneBox.remove(); doneBox = null; }
  }

  /* Значки над королями, как на любой доске после мата: кто поставил —
     корона, кому поставили — крест. Ставятся только когда партия правда
     кончилась матом: это говорит поле `ends`, которое проверил движок. */
  function crowns() {
    if (trap.ends !== "mate") return;
    /* Мат слышно, а не только видно; с отступом от звука самого хода. */
    setTimeout(() => sfx("mate"), 190);
    const pos = posAt(trap.moves.length);
    const king = {};
    Object.keys(pos).forEach((sq) => { if (pos[sq][1] === "k") king[pos[sq][0]] = sq; });
    const loser = trap.winner === "w" ? "b" : "w";
    if (king[trap.winner]) badge(king[trap.winner], "win", t.won);
    if (king[loser]) badge(king[loser], "lose", t.mated);
  }
  function badge(sq, kind, label) {
    const b = el("div", "badge " + kind);
    const [x, y] = xy(sq, trap.flip);
    b.style.left = x * 12.5 + "%"; b.style.top = y * 12.5 + "%";
    b.title = label;
    const i = el("i");
    i.innerHTML = kind === "win"
      ? '<svg viewBox="0 0 24 24"><path d="M2 7l5 4.5L12 3l5 8.5L22 7v12H2V7z"/></svg>'
      : '<svg viewBox="0 0 24 24" class="x"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    b.append(i); board.append(b);
  }

  function click(sq) {
    stopAuto();
    if (ply >= trap.moves.length) return;
    if ((ply % 2 === 0 ? "w" : "b") !== human) return;
    if (!sel) { if (pieces[sq]) { sel = sq; wrong = 0; paint(); } return; }
    /* Та же фигура второй раз — передумал. Это не ошибка: доске незачем
       вздрагивать и писать «не тот ход» на том, что человек просто отменил. */
    if (sel === sq) { sel = null; paint(); return; }
    const want = trap.moves[ply];
    if (sel === want.from && sq === want.to) return apply(want, true);
    if (pieces[sq] && sq !== sel) { sel = sq; wrong = 0; paint(); return; }
    wrong++; sel = null; paint();
    board.classList.add("shake");
    setTimeout(() => board.classList.remove("shake"), 320);
  }

  function finish() {
    if (doneBox) return;
    /* Те же красные стрелки, что в ролике: они и есть объяснение.
       Наконечник рисуется руками, а не маркером: маркер наследует толщину
       линии и на разной ширине доски выглядит по-разному. */
    (trap.arrows || []).forEach(([from, to]) => {
      const [x1, y1] = xy(from, trap.flip), [x2, y2] = xy(to, trap.flip);
      const ax = x1 * 100 + 50, ay = y1 * 100 + 50;
      const bx = x2 * 100 + 50, by = y2 * 100 + 50;
      const a = Math.atan2(by - ay, bx - ax), HEAD = 34;
      const tipx = bx - Math.cos(a) * 10, tipy = by - Math.sin(a) * 10;
      const g = document.createElementNS(svg.namespaceURI, "g");
      const l = document.createElementNS(svg.namespaceURI, "line");
      l.setAttribute("x1", ax); l.setAttribute("y1", ay);
      l.setAttribute("x2", tipx - Math.cos(a) * HEAD * 0.7);
      l.setAttribute("y2", tipy - Math.sin(a) * HEAD * 0.7);
      l.setAttribute("stroke", "#e8503f"); l.setAttribute("stroke-width", "11");
      l.setAttribute("stroke-linecap", "round");
      const head = document.createElementNS(svg.namespaceURI, "polygon");
      const p = (ang, len) => (tipx - Math.cos(a + ang) * len) + ","
                            + (tipy - Math.sin(a + ang) * len);
      head.setAttribute("points", tipx + "," + tipy + " "
        + p(0.42, HEAD) + " " + p(-0.42, HEAD));
      head.setAttribute("fill", "#e8503f");
      g.setAttribute("opacity", "0.92");
      g.append(l, head); svg.append(g);
    });
    const d = el("div", "done");
    d.append(el("h2", null, trap.verdict[LANG] || trap.verdict.ru || t.doneW));
    const ex = trap.explain[LANG] || trap.explain.ru;
    if (ex) d.append(el("p", null, ex));
    /* Доиграл шаг — а в уроке есть ещё. Без этой ссылки человек о нём не
       узнает: список он уже закрыл, и урок обрывается на половине. */
    if (nextTrap) {
      const a = el("a", "go");
      a.href = "#/t/" + nextTrap.id;
      const seq = trap.step && (trap.step[LANG] || trap.step.ru);
      a.textContent = (seq ? t.nextStep : t.sameVideo) + " "
        + (nextTrap.hook[LANG] || nextTrap.hook.ru) + " →";
      d.append(a);
    } else if (steps.length > 1) {
      d.append(el("p", "last", t.lastStep));
      const a = el("a", "go");
      a.href = "#" + trap.lesson;
      a.textContent = t.lesson + " " + trap.lesson + " →";
      d.append(a);
    }
    doneBox = d; right.append(d);
    crowns();
  }

  right.insertBefore(el("p", "hook", T[LANG].youPlay(human)), turn);
  paint();
  if ((ply % 2 === 0 ? "w" : "b") !== human)
    timer = setTimeout(() => apply(trap.moves[0], true), 650);
}

/* ---------- маршрут ---------- */
function route() {
  const h = location.hash || "#/";
  const m = h.match(/^#\/t\/(.+)$/);
  const n = h.match(/^#\/?(?:l\/)?(\d+)\/?$/);   // #18 и #/l/18 — одно и то же
  const trap = m && TRAPS.find((t) => t.id === decodeURIComponent(m[1]));
  document.documentElement.lang = LANG;
  window.scrollTo(0, 0);
  if (trap) renderTrap(trap); else renderList(n ? +n[1] : null);
}
document.querySelectorAll(".lang button").forEach((b) => {
  b.onclick = () => {
    LANG = b.dataset.lang; Lang.remember(LANG);
    document.querySelectorAll(".lang button").forEach((x) =>
      x.setAttribute("aria-pressed", String(x.dataset.lang === LANG)));
    route();
  };
  b.setAttribute("aria-pressed", String(b.dataset.lang === LANG));
});
window.addEventListener("hashchange", route);

/* Метку версии в адрес app.js ставит publish-trainer.cjs, и ею же метим
   каталог: без этого браузер ещё минут десять после выкладки показывает
   старый traps.json, уже разъехавшийся с новым кодом. */
fetch("traps.json" + (VER ? "?v=" + VER : "")).then((r) => r.json()).then((d) => { TRAPS = d; route(); })
  .catch(() => { document.getElementById("app").textContent = "traps.json не загрузился"; });
