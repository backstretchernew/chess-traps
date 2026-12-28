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
    youPlay: (s) => "You play " + (s === "w" ? "White" : "Black"),
  },
};

let LANG = localStorage.getItem("lang")
  || (navigator.language || "").slice(0, 2).toLowerCase();
if (LANG !== "en") LANG = "ru";
let TRAPS = [];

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

/* ---------- список ---------- */
function renderList() {
  const m = document.getElementById("app");
  m.innerHTML = "";
  m.append(el("p", "lead", T[LANG].lead));
  const g = el("div", "grid");
  /* Свежие уроки первыми: человек приходит по ссылке из профиля, а в ленте
     у него сейчас именно последний ролик. */
  TRAPS.slice().sort((a, b) => b.lesson - a.lesson).forEach((t) => {
    const a = el("a", "card");
    a.href = "#/t/" + t.id;
    const st = t.step && (t.step[LANG] || t.step.ru);
    a.append(el("div", "no", T[LANG].lesson + " " + t.lesson + (st ? " · " + st : "")));
    a.append(el("div", "ttl", t.title[LANG] || t.title.ru));
    a.append(el("div", "hk", t.hook[LANG] || t.hook.ru));
    g.append(a);
  });
  m.append(g);
}

/* ---------- одна ловушка ---------- */
function renderTrap(trap) {
  const m = document.getElementById("app");
  m.innerHTML = "";
  const t = T[LANG];
  const human = trap.winner;                 // играет тот, кто выигрывает
  const pos = Object.assign({}, INITIAL);
  let ply = 0, sel = null, wrong = 0, hinting = false;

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
  Object.keys(pos).forEach((sq) => place(sq, pos[sq]));

  const turn = el("div", "turn");
  const moves = el("div", "moves");
  right.append(el("h1", null, trap.title[LANG] || trap.title.ru));
  right.append(el("p", "hook", trap.hook[LANG] || trap.hook.ru));
  right.append(turn, moves);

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
  right.append(btns);
  wrap.append(left, right); m.append(wrap);

  function paint() {
    Object.values(squares).forEach((s) => s.classList.remove("hl"));
    if (sel) squares[sel].classList.add("hl");
    if (hinting && ply < trap.moves.length) squares[trap.moves[ply].from].classList.add("hl");
    const mine = ply < trap.moves.length && (ply % 2 === 0 ? "w" : "b") === human;
    turn.className = "turn" + (wrong ? " no" : "");
    turn.textContent = ply >= trap.moves.length ? t.doneW
      : wrong ? t.wrong : mine ? t.yourMove : t.think;
    moves.innerHTML = trap.moves.slice(0, ply).map((x) => "<b>" + x.t + "</b>").join("  ");
    if (hinting && ply < trap.moves.length) moves.innerHTML += "<br>" + t.hintOn;
  }

  function apply(mv) {
    if (mv.cap && pieces[mv.cap]) { pieces[mv.cap].remove(); delete pieces[mv.cap]; }
    const img = pieces[mv.from];
    delete pieces[mv.from]; pieces[mv.to] = img;
    const [x, y] = xy(mv.to, trap.flip);
    img.style.left = x * 12.5 + "%"; img.style.top = y * 12.5 + "%";
    ply++; sel = null; wrong = 0; hinting = false;
    paint();
    if (ply >= trap.moves.length) return setTimeout(finish, 350);
    if ((ply % 2 === 0 ? "w" : "b") !== human) setTimeout(() => apply(trap.moves[ply]), 480);
  }

  function click(sq) {
    if (ply >= trap.moves.length) return;
    if ((ply % 2 === 0 ? "w" : "b") !== human) return;
    if (!sel) { if (pieces[sq]) { sel = sq; wrong = 0; paint(); } return; }
    const want = trap.moves[ply];
    if (sel === want.from && sq === want.to) return apply(want);
    if (pieces[sq] && sq !== sel) { sel = sq; wrong = 0; paint(); return; }
    wrong++; sel = null; paint();
    board.classList.add("shake");
    setTimeout(() => board.classList.remove("shake"), 320);
  }

  function finish() {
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
    right.append(d);
  }

  right.insertBefore(el("p", "hook", T[LANG].youPlay(human)), turn);
  paint();
  if ((ply % 2 === 0 ? "w" : "b") !== human) setTimeout(() => apply(trap.moves[0]), 650);
}

/* ---------- маршрут ---------- */
function route() {
  const h = location.hash || "#/";
  const m = h.match(/^#\/t\/(.+)$/);
  const trap = m && TRAPS.find((t) => t.id === decodeURIComponent(m[1]));
  document.documentElement.lang = LANG;
  if (trap) renderTrap(trap); else renderList();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".lang button").forEach((b) => {
  b.onclick = () => {
    LANG = b.dataset.lang; localStorage.setItem("lang", LANG);
    document.querySelectorAll(".lang button").forEach((x) =>
      x.setAttribute("aria-pressed", String(x.dataset.lang === LANG)));
    route();
  };
  b.setAttribute("aria-pressed", String(b.dataset.lang === LANG));
});
window.addEventListener("hashchange", route);

fetch("traps.json").then((r) => r.json()).then((d) => { TRAPS = d; route(); })
  .catch(() => { document.getElementById("app").textContent = "traps.json не загрузился"; });
