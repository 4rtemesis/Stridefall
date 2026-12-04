import type { StepProvider } from './provider';

export function createMockStepProvider() {
  const entries: { time: number; count: number }[] = [];

  const provider: StepProvider = {
    id: 'mock',
    async connect() {
      return 'connected';
    },
    async countSteps(start, end) {
      return entries.reduce(
        (total, entry) => total + (entry.time >= start && entry.time < end ? entry.count : 0),
        0,
      );
    },
  };

  return {
    provider,
    addSteps(count: number, time = Date.now()) {
      entries.push({ count, time });
    },
  };
}
