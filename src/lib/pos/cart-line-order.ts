export function upsertPosCartLine<T>(
  lines: readonly T[],
  matches: (line: T) => boolean,
  create: () => T,
  increment: (line: T) => T,
): T[] {
  const existingIndex = lines.findIndex(matches);
  if (existingIndex < 0) return [create(), ...lines];
  const updated = increment(lines[existingIndex]);
  return [updated, ...lines.slice(0, existingIndex), ...lines.slice(existingIndex + 1)];
}

/** Moves line `fromKey` to the place line `toKey` holds now. Returns the same array when nothing moves. */
export function movePosCartLine<T extends { key: string }>(lines: T[], fromKey: string, toKey: string): T[] {
  const from = lines.findIndex((line) => line.key === fromKey);
  const to = lines.findIndex((line) => line.key === toKey);
  if (from < 0 || to < 0 || from === to) return lines;
  const next = [...lines];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Where a row dragged by `offset` pixels would land. A neighbour gives way once
 * the dragged row's leading edge passes its middle, so rows of different
 * heights swap without jumping back and forth.
 */
export function dragTargetIndex(rows: readonly { top: number; height: number }[], from: number, offset: number): number {
  const top = rows[from].top + offset;
  const bottom = top + rows[from].height;
  let target = from;
  for (let index = from + 1; index < rows.length; index += 1) {
    if (bottom > rows[index].top + rows[index].height / 2) target = index;
  }
  for (let index = from - 1; index >= 0; index -= 1) {
    if (top < rows[index].top + rows[index].height / 2) target = index;
  }
  return target;
}

/** Puts a removed line back where it was. Returns the same array when it is already there. */
export function restorePosCartLine<T extends { key: string }>(lines: T[], removed: T, index: number): T[] {
  if (lines.some((line) => line.key === removed.key)) return lines;
  return [...lines.slice(0, index), removed, ...lines.slice(index)];
}
