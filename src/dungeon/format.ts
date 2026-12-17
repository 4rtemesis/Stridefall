import { roundInfusionCost } from './balance.ts';

const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
const small = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function formatValue(value: number | bigint): string {
  if (value > -1000 && value < 1000) return small.format(Number(value));
  const negative = value < 0;
  const absolute = negative ? -value : value;
  const [leading, exponent] = typeof absolute === 'bigint'
    ? (() => {
      const digits = absolute.toString();
      return [Number(digits.slice(0, 8)) / 10 ** (Math.min(8, digits.length) - 1), digits.length - 1] as const;
    })()
    : (() => {
      const parts = absolute.toExponential().split('e');
      return [Number(parts[0]), Number(parts[1])] as const;
    })();
  if (!Number.isFinite(exponent)) return small.format(Number(value));
  let magnitude = Math.floor(exponent / 3);
  let scaled = Number((leading * 10 ** (exponent % 3)).toFixed(2));
  if (scaled >= 1000) {
    magnitude++;
    scaled = 1;
  }
  const sign = negative ? '-' : '';
  if (magnitude < suffixes.length) return sign + small.format(scaled) + suffixes[magnitude];
  const coefficient = leading.toFixed(2);
  return Number(coefficient) >= 10 ? sign + '1e' + (exponent + 1) : sign + coefficient + 'e' + exponent;
}

export function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  if (hours) return `${hours}h ${minutes % 60}m`;
  if (minutes) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

export function formatFamiliarCost(cost: bigint) {
  return formatValue(cost).replace('.', ',');
}

export function formatShopCost(cost: bigint) {
  const rounded = roundInfusionCost(cost);
  const tier = Math.floor((rounded.toString().length - 1) / 3);
  const unit = 1000n ** BigInt(tier);
  const fraction = String(rounded % unit * 100n / unit).padStart(2, '0').replace(/0+$/, '');
  return String(rounded / unit) + (fraction ? ',' + fraction : '') + (suffixes[tier] ?? 'e' + tier * 3);
}
