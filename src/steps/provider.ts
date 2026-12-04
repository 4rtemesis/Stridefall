export type Connection = 'connected' | 'permission-required' | 'update-required' | 'unavailable';

export interface StepProvider {
  readonly id: string;
  connect(requestAccess: boolean): Promise<Connection>;
  // Return the provider's deduplicated total for [start, end).
  countSteps(start: number, end: number): Promise<number>;
}
