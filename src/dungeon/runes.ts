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
export const comboLimit = 30;
export const comboWindow = 1000;
export const stillnessDelay = 30_000;

function recipe(name: string, value: number, unit: string, required: Color[]) {
  const price = required.length === 1 ? 30 : required.length === 5 ? 6 : 12;
  const cost: Partial<Dust> = Object.fromEntries(required.map(color => [color, price]));
  return {name, value, unit, cost};
}
export const recipes = {
  flurry: recipe('Flurry',1,'% manual damage per combo stack',['crimson']),
  persistence: recipe('Persistence',3,'% timed ability duration',['azure']),
  empowered: recipe('Empowered',5,'% intrinsic item attributes',['violet']),
  stillness: recipe('Stillness',2,'% damage after 30 seconds idle',['verdant']),
  scavenger: recipe('Scavenger',3,'% scraps earned',['golden']),
  stride: recipe('Longstride',10,'% ultimate damage',['crimson','verdant']),
  wisdom: recipe('Wisdom',3,'% experience gained',['violet','golden']),
  titan: recipe('Titan Slayer',5,'% guardian and boss damage',['crimson','azure','verdant']),
  resonance: recipe('Resonance',5,'% temporary wisp buff duration',['azure','violet','golden']),
  harmony: recipe('Harmony',1,' to all six attributes',[...colors]),
};
export type Recipe = keyof typeof recipes;
export function rankedEffect(id: Recipe, rank: number) {
  const amount = recipes[id].value * rank;
  return (amount < 0 ? '' : '+') + amount + recipes[id].unit + (id === 'flurry' ? ' · Maximum ' + (amount < 0 ? '' : '+') + amount * comboLimit + '%' : '');
}
export const previousCosts: Record<string, Partial<Dust>> = {
  berserking:{crimson:20}, fury:{crimson:10,azure:15}, chorus:{crimson:10,violet:15}, harvest:{violet:10,golden:15},
  flurry:{crimson:15,azure:15}, stride:{verdant:20}, titan:{crimson:25,verdant:15},
  harmony:{crimson:10,azure:10,violet:10,verdant:10,golden:10},
};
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
