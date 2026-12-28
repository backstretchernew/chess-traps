/* Рейтинг по системе Глико — той самой, по которой считает chess.com для
   быстрых партий. Не Эло: Эло не знает, насколько рейтингу можно верить, и
   первые партии двигали бы его так же вяло, как сотые. У Глико рядом с числом
   живёт RD — мера неуверенности; пока партий мало, она большая, и рейтинг
   прыгает широко, а потом успокаивается. Поэтому после пяти-десяти партий
   число уже что-то значит.

   Всё лежит в этом браузере. Сервера у сайта нет, заводить логины негде и
   незачем — имя здесь только затем, чтобы было чьё. Так и написано на карточке:
   человек не должен думать, что у него появился аккаунт.  */

const KEY = "chess-traps:player";
const Q = Math.LN10 / 400;

/* Рейтинги уровней робота. Это оценка на глаз по силе Stockfish с такими
   настройками, а не измеренная величина: «Без пощады» — полный движок на
   девятьсот миллисекунд, «Новичок» — первый же ход, какой пришёл в голову. */
export const BOT = [600, 1000, 1400, 1800, 2400];
const BOT_RD = 50;

const START = { r: 1200, rd: 350 };
export const SETTLED = 5;        // столько партий — и рейтинг уже не предварительный
const RD_MIN = 45, RD_MAX = 350;

export function load() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY));
    if (p && typeof p.name === "string" && typeof p.r === "number") return p;
  } catch (e) { /* испорченная запись — всё равно что её нет */ }
  return null;
}

function save(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {}
  return p;
}

export function register(name) {
  const n = String(name || "").trim().slice(0, 24);
  if (!n) return null;
  return save({ name: n, r: START.r, rd: START.rd, w: 0, l: 0, d: 0 });
}

export function forget() {
  try { localStorage.removeItem(KEY); } catch (e) {}
}

export function games(p) { return p ? p.w + p.l + p.d : 0; }

/* Одна партия по Глико-1. score: 1 — выиграл, 0 — проиграл, 0.5 — ничья. */
export function record(level, score) {
  const p = load();
  if (!p) return null;
  const before = Math.round(p.r);
  const ri = BOT[level] != null ? BOT[level] : 1200;

  const g = 1 / Math.sqrt(1 + (3 * Q * Q * BOT_RD * BOT_RD) / (Math.PI * Math.PI));
  const e = 1 / (1 + Math.pow(10, (-g * (p.r - ri)) / 400));
  const d2 = 1 / (Q * Q * g * g * e * (1 - e));

  const rd = Math.min(RD_MAX, p.rd);
  const denom = 1 / (rd * rd) + 1 / d2;
  p.r = p.r + (Q / denom) * g * (score - e);
  p.rd = Math.max(RD_MIN, Math.sqrt(1 / denom));

  if (score === 1) p.w++; else if (score === 0) p.l++; else p.d++;
  save(p);
  return { before, after: Math.round(p.r), delta: Math.round(p.r) - before, player: p };
}
