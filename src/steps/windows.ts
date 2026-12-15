const day = 24 * 60 * 60 * 1000;
const reviewWindow = 7 * day;

export function localDayStart(time: number): number {
  const date = new Date(time);
  return date.setHours(0, 0, 0, 0);
}

export function creditWindows(trackingStart: number, now: number, syncedThrough = trackingStart) {
  // UTC boundaries stay fixed if the phone changes time zone or enters daylight saving time.
  // Revisit recent windows to pick up steps that Health Connect receives late.
  const windows: { start: number; end: number }[] = [];
  if (now <= trackingStart) return windows;
  const firstDay = Math.floor(Math.max(trackingStart, Math.min(syncedThrough, now - reviewWindow)) / day) * day;
  for (let midnight = firstDay; midnight < now; midnight += day) {
    windows.push({ start: Math.max(midnight, trackingStart), end: Math.min(midnight + day, now) });
  }
  return windows;
}
