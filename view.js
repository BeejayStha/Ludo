import {
  names,
  square,
  safe,
  legal,
  score,
} from "./supabase/functions/_shared/game.js";
export const $ = (id) => document.getElementById(id);
const board = $("board");
const colors = ["#2479bd", "#ffbe12", "#128248", "#e53532"];
const rotate = ([x, y], n) => {
  while (n--) [x, y] = [14 - y, x];
  return [x, y];
};
const quarter = [
  [1, 6],
  [2, 6],
  [3, 6],
  [4, 6],
  [5, 6],
  [6, 5],
  [6, 4],
  [6, 3],
  [6, 2],
  [6, 1],
  [6, 0],
  [7, 0],
  [8, 0],
];
const track = names.flatMap((_, p) => quarter.map((pt) => rotate(pt, p)));
function position(p, i, s) {
  return s < 0
    ? rotate([2 + (i % 2), 2 + Math.floor(i / 2)], p)
    : s <= 50
      ? track[square(p, s)]
      : rotate([s - 50, 7], p);
}
export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
const poses = [
  [0, 0],
  [0, -90],
  [-90, 0],
  [90, 0],
  [0, 90],
  [0, 180],
];
const cube = el("span", "cube");
cube.setAttribute("aria-hidden", "true");
$("roll").prepend(cube);
[
  [5],
  [1, 9],
  [1, 5, 9],
  [1, 3, 7, 9],
  [1, 3, 5, 7, 9],
  [1, 3, 4, 6, 7, 9],
].forEach((spots, n) => {
  const f = el("span", "face"),
    [x, y] = poses[n];
  f.style.transform =
    "rotateY(" +
    -y +
    "deg) rotateX(" +
    -x +
    "deg) translateZ(calc(var(--edge) / 2))";
  for (const k of spots) {
    const pip = el("i", "pip");
    pip.style.gridArea =
      1 + Math.floor((k - 1) / 3) + " / " + (1 + ((k - 1) % 3));
    f.append(pip);
  }
  cube.append(f);
});
const rotation = (x, y, z = 0) =>
  "rotateZ(" + z + "deg) rotateX(" + x + "deg) rotateY(" + y + "deg)";
export const signedCoins = (n) => (n > 0 ? `+${n}` : String(n));
export function draw(g, allow, choose) {
  const balances = score(g).rows;
  board.replaceChildren();
  const cells = Array.from({ length: 225 }, () => {
    const c = el("div", "cell");
    board.append(c);
    return c;
  });
  const at = ([x, y]) => cells[y * 15 + x];
  names.forEach((_, p) => {
    const base = el("div", "base base" + p);
    base.style.background = colors[p];
    board.append(base);
    for (let x = 1; x <= 5; x++) {
      const c = at(rotate([x, 7], p));
      c.style.setProperty("--fill", colors[p]);
      c.classList.add("track");
    }
    const gate = at(rotate([0, 7], p));
    gate.textContent = ["›", "⌄", "‹", "⌃"][p];
    gate.style.color = colors[p];
    at(track[p * 13]).style.setProperty("--fill", colors[p]);
    const seat = document.querySelector(".s" + p);
    seat.hidden = !g.players[p];
    seat.classList.toggle("active", g.player === p);
    if (g.players[p]) {
      const label = seat.children[1],
        n = balances[p].coins;
      const name = el(
        "span",
        "seat-name",
        g.players[p].name + " · " + names[p],
      );
      const balance = el(
        "small",
        "coin-balance " +
          (n < 0 ? "coin-negative" : n > 0 ? "coin-positive" : "coin-zero"),
        signedCoins(n) + " coins",
      );
      label.replaceChildren(name, balance);
    }
  });
  board.append(el("div", "goal"));
  track.forEach((pt, i) => {
    const c = at(pt);
    c.classList.add("track");
    if (safe(i)) {
      c.textContent = i % 13 === 0 ? "✧" : "✦";
      c.style.color = "white";
      if (i % 13) c.style.setProperty("--fill", "#a6afba");
    }
  });
  const groups = new Map(),
    options = legal(g);
  g.pieces.forEach((team, p) => {
    if (g.players[p])
      team.forEach((s, i) => {
        const cell = at(position(p, i, s));
        if (!groups.has(cell)) groups.set(cell, []);
        groups.get(cell).push([p, i]);
      });
  });
  for (const [cell, members] of groups) {
    const pile = el("div", "pile");
    pile.style.setProperty("--cols", Math.ceil(Math.sqrt(members.length)));
    cell.append(pile);
    for (const [p, i] of members) {
      const b = el("button", "piece");
      b.dataset.pawn = p + "-" + i;
      b.style.setProperty("--ink", colors[p]);
      b.disabled = !allow || g.player !== p || !options.includes(i);
      b.setAttribute("aria-label", names[p] + " pawn " + (i + 1));
      b.onclick = () => choose(i);
      pile.append(b);
    }
  }
  cube.style.transform = g.lastRoll
    ? rotation(...poses[g.lastRoll.value - 1])
    : rotation(29, 34, 13);
}
export function description(g) {
  const e = g.last;
  if (!e) return "Roll a six to enter.";
  if (e.type === "roll") {
    if (e.penalty === "three-sixes")
      return (
        names[e.actor] + " rolled three consecutive sixes. Turn forfeited."
      );
    if (e.pass)
      return e.value === 6
        ? "No legal move. Roll again."
        : "No legal move. Turn passed.";
    return e.auto
      ? "Timer expired · automatic roll."
      : "Choose a highlighted pawn.";
  }
  let message = e.captures.length
    ? names[e.actor] +
      " captured " +
      e.captures
        .map((c) => g.players[c.victim].name + "’s pawn " + (c.pawnLost + 1))
        .join(", ") +
      " · " +
      signedCoins(g.rate * e.captures.length) +
      " coins to " +
      names[e.actor] +
      ", " +
      signedCoins(-g.rate) +
      " per captured player"
    : names[e.actor] +
      " pawn " +
      (e.pawn + 1) +
      (e.to === 56 ? " reached home!" : " moved.");
  if (e.auto) message += " · Automatic move after timeout.";
  else if (g.winner === null && g.player === e.actor) {
    if (e.captures.length) message += " · Bonus roll after capture!";
    else if (e.to === 56) message += " · Bonus roll after reaching home!";
    else if (g.lastRoll?.value === 6) message += " · Roll again!";
  }
  return message;
}
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
async function animate(node, frames, ms) {
  if (reduced() || !node.animate) return;
  const motion = node.animate(frames, {
    duration: ms,
    easing: "ease-out",
    fill: "forwards",
  });
  try {
    await motion.finished;
  } catch {
  } finally {
    motion.cancel();
  }
}
function sprite(p, pt) {
  const n = el("span", "piece traveling");
  n.style.setProperty("--ink", colors[p]);
  n.style.left = (pt[0] * 100) / 15 + "%";
  n.style.top = (pt[1] * 100) / 15 + "%";
  board.append(n);
  return n;
}
export async function playback(before, g, hooks) {
  const e = g.last;
  if (e.type === "roll") {
    hooks.sound("roll");
    $("status").textContent = names[e.actor] + " is rolling…";
    const [x, y] = poses[e.value - 1];
    await animate(
      cube,
      [
        { transform: cube.style.transform },
        {
          transform: "translateY(-12px) " + rotation(196, 210, 16),
          offset: 0.45,
        },
        { transform: rotation(360 + x, 360 + y) },
      ],
      680,
    );
    return;
  }
  const start = position(e.actor, e.pawn, e.from),
    pawn = sprite(e.actor, start);
  const original = board.querySelector(
    '[data-pawn="' + e.actor + "-" + e.pawn + '"]',
  );
  if (original) original.style.visibility = "hidden";
  // A separate animation per hop lets the contact sound follow the actual
  // landing, including after a paused animation resumes.
  if (reduced()) {
    if (original && board.contains(original)) hooks.sound("move");
  } else
    for (let s = e.from + 1; s <= e.to; s++) {
      if (!original || !board.contains(original)) {
        pawn.remove();
        return;
      }
      const a = position(e.actor, e.pawn, s - 1),
        b = position(e.actor, e.pawn, s);
      const translate = (pt) =>
        "translate(" +
        (pt[0] - start[0]) * 100 +
        "%," +
        (pt[1] - start[1]) * 100 +
        "%)";
      const landing = translate(b);
      await animate(
        pawn,
        [
          { transform: translate(a) },
          {
            transform:
              "translate(" +
              (a[0] + b[0] - 2 * start[0]) * 50 +
              "%," +
              ((a[1] + b[1] - 2 * start[1]) * 50 - 32) +
              "%) scale(1.08)",
          },
          { transform: landing },
        ],
        145,
      );
      if (!board.contains(original)) {
        pawn.remove();
        return;
      }
      pawn.style.transform = landing;
      hooks.sound("move");
    }
  pawn.remove();
  if (!board.contains(original)) return;
  draw(g, false, () => {});
  if (e.captures.length) {
    hooks.sound("capture");
    const hit = position(e.actor, e.pawn, e.to),
      flash = el("span", "capture-burst");
    flash.style.cssText =
      "left:" +
      (hit[0] * 100) / 15 +
      "%;top:" +
      (hit[1] * 100) / 15 +
      "%;z-index:8;--ink:" +
      colors[e.actor];
    board.append(flash);
    await Promise.all([
      animate(
        flash,
        [{ transform: "scale(.5)" }, { transform: "scale(2)", opacity: 0 }],
        340,
      ),
      ...e.captures.map(async (c) => {
        const n = sprite(c.victim, hit),
          to = position(c.victim, c.pawnLost, -1);
        board.querySelector(
          '[data-pawn="' + c.victim + "-" + c.pawnLost + '"]',
        ).style.visibility = "hidden";
        await animate(
          n,
          [
            { transform: "scale(.85)" },
            {
              transform:
                "translate(" +
                (to[0] - hit[0]) * 50 +
                "%," +
                ((to[1] - hit[1]) * 50 - 90) +
                "%) rotate(-20deg)",
            },
            {
              transform:
                "translate(" +
                (to[0] - hit[0]) * 100 +
                "%," +
                (to[1] - hit[1]) * 100 +
                "%)",
            },
          ],
          520,
        );
        n.remove();
      }),
    ]);
    flash.remove();
  }
  if (e.to === 56) {
    hooks.sound(g.winner === null ? "home" : "win");
    const layer = el("div", "home-party");
    layer.append(
      el(
        "strong",
        "",
        g.winner === null
          ? names[e.actor] + " pawn " + (e.pawn + 1) + " is home!"
          : names[e.actor] + " wins!",
      ),
    );
    if (!reduced())
      for (let i = 0; i < (g.winner === null ? 16 : 32); i++) {
        const spark = el("i"),
          angle = i * 2.4;
        spark.style.setProperty("--dx", Math.cos(angle) * 26 + "cqw");
        spark.style.setProperty("--dy", Math.sin(angle) * 26 + "cqw");
        spark.style.background = [colors[e.actor], "#ffdf86", "#fff"][i % 3];
        layer.append(spark);
      }
    board.append(layer);
    await new Promise((r) => setTimeout(r, reduced() ? 180 : 900));
    layer.remove();
  }
}
