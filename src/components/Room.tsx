import { E, N, S, W, H, WEST, isOpen, type Cell, type View } from "@/game/engine";

const SIDES = [
  { bit: N, k: 0, rot: 0 }, { bit: E, k: 1, rot: 90 }, { bit: S, k: 2, rot: 180 }, { bit: WEST, k: 3, rot: 270 },
];

/** a room tile: art plus one doorway sprite per open side */
export function Room({ room, doors }: { room: string; doors: number }) {
  const turn = room === "corridor" && doors & E && doors & WEST && !(doors & N) && !(doors & S);
  return (
    <>
      <img src={`/art/room-${room}.png`} alt="" draggable={false} className="px absolute inset-0 size-full" style={turn ? { transform: "rotate(90deg)" } : undefined} />
      {SIDES.filter((s) => doors & s.bit).map((s) => (
        <span key={s.bit} className="absolute inset-0" style={{ transform: `rotate(${s.rot}deg)` }}>
          <img src="/art/door.png" alt="" draggable={false} className="px absolute left-1/2 top-0 h-[19%] w-[34%] -translate-x-1/2" />
        </span>
      ))}
    </>
  );
}

/** the doorways to draw for a cell on the board, including ones opened from the other side */
export function shownDoors(cells: View["cells"], i: number, c: Cell) {
  const x = i % W, y = Math.floor(i / W);
  let m = 0;
  for (const s of SIDES) {
    const inside = [y > 0, x < W - 1, y < H - 1, x > 0][s.k];
    if (inside && (c.d & s.bit || isOpen(cells, i, s.k))) m |= s.bit;
  }
  return m;
}
