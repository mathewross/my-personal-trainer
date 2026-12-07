// Superset helpers shared by live workouts (LoggedExercise) and plan templates (TemplateItem).
// Items with the same `superset` id form a group and always sit next to each other in the list.

type Item = { superset?: string };

/** Drop superset ids that only one item still has. */
export function tidySupersets<T extends Item>(list: T[]): T[] {
  const count: Record<string, number> = {};
  list.forEach((e) => { if (e.superset) count[e.superset] = (count[e.superset] ?? 0) + 1; });
  return list.map((e) => (e.superset && count[e.superset] < 2 ? { ...e, superset: undefined } : e));
}

/**
 * Put an item into the superset of item `i` (creating one if needed). `from` is the index of an item already
 * in the list, which moves out of its place; otherwise `fresh` is added. The group stays together.
 */
export function addToSuperset<T extends Item>(list: T[], i: number, pick: { from: number } | { fresh: T }) {
  const gid = list[i].superset ?? Math.random().toString(36).slice(2, 8);
  const arr = list.map((e, j) => (j === i ? { ...e, superset: gid } : e));
  const anchor = arr[i];
  let moving: T;
  if ('from' in pick) { moving = { ...arr[pick.from], superset: gid }; arr.splice(pick.from, 1); }
  else moving = { ...pick.fresh, superset: gid };
  let last = -1;
  arr.forEach((e, j) => { if (e.superset === gid) last = j; });
  arr.splice(last + 1, 0, moving);
  return { list: tidySupersets(arr), anchorIndex: arr.indexOf(anchor), movedIndex: arr.indexOf(moving) };
}

/** Take item `i` out of its superset and place it straight after the group. */
export function removeFromSuperset<T extends Item>(list: T[], i: number) {
  const gid = list[i].superset;
  const arr = [...list];
  const [moving] = arr.splice(i, 1);
  let last = -1;
  arr.forEach((e, j) => { if (e.superset === gid) last = j; });
  arr.splice(last + 1, 0, { ...moving, superset: undefined });
  return { list: tidySupersets(arr), index: last + 1 };
}

/** Consecutive runs of items: a lone item, or the members of one superset. */
export function blocks<T extends Item>(list: T[]) {
  const out: { superset?: string; idx: number[] }[] = [];
  list.forEach((e, i) => {
    const prev = out[out.length - 1];
    if (e.superset && prev?.superset === e.superset) prev.idx.push(i);
    else out.push({ superset: e.superset, idx: [i] });
  });
  return out;
}

/** Swap block `b` with its neighbour in direction `d` (-1 up, 1 down). */
export function moveBlock<T extends Item>(list: T[], b: number, d: number): T[] {
  const bl = blocks(list);
  const to = b + d;
  if (to < 0 || to >= bl.length) return list;
  [bl[b], bl[to]] = [bl[to], bl[b]];
  return bl.flatMap((x) => x.idx.map((i) => list[i]));
}

/** Can item `i` move in direction `d`? Superset members move within their group; lone items jump whole groups. */
export function canMove<T extends Item>(list: T[], i: number, d: number) {
  const e = list[i];
  if (e.superset) return list[i + d]?.superset === e.superset;
  const bl = blocks(list);
  const b = bl.findIndex((x) => x.idx.includes(i));
  return b + d >= 0 && b + d < bl.length;
}

export function moveItem<T extends Item>(list: T[], i: number, d: number): T[] {
  if (!canMove(list, i, d)) return list;
  if (list[i].superset) {
    const arr = [...list];
    [arr[i], arr[i + d]] = [arr[i + d], arr[i]];
    return arr;
  }
  return moveBlock(list, blocks(list).findIndex((x) => x.idx.includes(i)), d);
}
