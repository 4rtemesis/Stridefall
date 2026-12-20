export const colors = ['crimson', 'azure', 'violet', 'verdant', 'golden'] as const;
export type Color = typeof colors[number];
export type Dust = Record<Color, number>;
export const emptyDust = (): Dust => ({ crimson: 0, azure: 0, violet: 0, verdant: 0, golden: 0 });
export const runeStyles = {
  crimson: ['◆', '#9d2b39'], azure: ['●', '#2563a4'], violet: ['✦', '#694092'],
  verdant: ['▲', '#26684d'], golden: ['☀', '#86600f'],
} as const;
export const stepsPerAttempt = 2000;
export const hoursPerPassiveAttempt = 4;
export const msPerRuneUnit = hoursPerPassiveAttempt * 3_600_000 / stepsPerAttempt;
export const puzzleMoves = 15;
export const recipes = {
  berserking: { name: 'Berserking', description: '+12% manual attack damage', cost: { crimson: 20 } },
  fury: { name: 'Arcane Fury', description: '+12% direct ability damage', cost: { crimson: 10, azure: 15 } },
  chorus: { name: 'Spirit Chorus', description: '+15% familiar damage', cost: { crimson: 10, violet: 15 } },
  stride: { name: 'Longstride', description: '+25% ultimate damage', cost: { verdant: 20 } },
  harvest: { name: 'Essence Steal', description: '+5% Essence generation per rank', cost: { violet: 10, golden: 15 } },
  harmony: { name: 'Harmony', description: '+1 to each of the six attributes per rank', cost: { crimson: 10, azure: 10, violet: 10, verdant: 10, golden: 10 } },
  flurry: { name: 'Flurry', description: '+1% manual tap damage per stack per rank (max 30, resets after 1s)', cost: { crimson: 15, azure: 15 } },
  titan: { name: 'Titan Slayer', description: '+12% final boss damage', cost: { crimson: 25, verdant: 15 } },
} as const;
export type Recipe = keyof typeof recipes;
export type Puzzle = { id: number; board: Color[]; moves: number; earned: Dust };
const size = 6;
function matches(board: Color[]) {
  const groups: Set<number>[] = [];
  for (const step of [1, size]) for (let i = 0; i < 36; i++) {
    const before = i - step;
    if ((step === size || i % size !== 0) && board[before] === board[i]) continue;
    const cells = new Set([i]);
    for (let j = i + step; j < 36 && (step === size || j % size !== 0) && board[j] === board[i]; j += step) cells.add(j);
    if (cells.size < 3) continue;
    for (let n = groups.length - 1; n >= 0; n--) {
      if ([...groups[n]].some(cell => cells.has(cell))) {
        for (const cell of groups[n]) cells.add(cell);
        groups.splice(n, 1);
      }
    }
    groups.push(cells);
  }
  return groups;
}
export function swapRunes(board: Color[], a: number, b: number) {
  if (![a, b].every(i => Number.isInteger(i) && i >= 0 && i < 36)) return;
  if (Math.abs(a % size - b % size) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) !== 1) return;
  const next = [...board];
  [next[a], next[b]] = [next[b], next[a]];
  return matches(next).length ? next : undefined;
}
export function playable(board: Color[]) {
  return board.some((_, i) => swapRunes(board, i, i + 1) || swapRunes(board, i, i + size));
}
export function newBoard(random = Math.random): Color[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const board: Color[] = [];
    for (let i = 0; i < 36; i++) {
      const options = colors.filter(c => !(i % 6 >= 2 && board[i-1] === c && board[i-2] === c)
        && !(i >= 12 && board[i-6] === c && board[i-12] === c));
      board.push(options[Math.floor(random() * options.length)]);
    }
    if (playable(board)) return board;
  }
  const fallback = Array.from({ length: 36 }, (_, i) => colors[(i % 6 + Math.floor(i / 6)) % 5]);
  fallback[2] = fallback[0];
  fallback[7] = fallback[0];
  return fallback;
}
export function puzzleMove(puzzle: Puzzle, a: number, b: number, random = Math.random): Puzzle {
  let board = swapRunes(puzzle.board, a, b);
  if (!board || !puzzle.moves) return puzzle;
  const earned = { ...puzzle.earned };
  let cascade = 0;
  for (;;) {
    const groups = matches(board);
    if (!groups.length) break;
    const removed = new Set<number>();
    for (const group of groups) {
      const cells = [...group];
      const n = Math.min(6, cells.length);
      const reward = n * (n - 1) / 2 + 5 * (cells.length - n);
      earned[board[cells[0]]] += Math.round(reward * (cascade ? 1.5 : 1));
      cells.forEach(i => removed.add(i));
    }
    for (let x = 0; x < 6; x++) {
      const column = board.filter((_, i) => i % 6 === x && !removed.has(i));
      for (let y = 5; y >= 0; y--) board[y * 6 + x] = column.pop() ?? colors[Math.floor(random() * 5)];
    }
    if (++cascade === 100) { board = newBoard(random); break; }
  }
  return { ...puzzle, board: playable(board) ? board : newBoard(random), earned, moves: puzzle.moves - 1 };
}
