const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNITS = [
  { unit: 'year', ms: 365 * DAY },
  { unit: 'month', ms: 30 * DAY },
  { unit: 'day', ms: DAY },
  { unit: 'hour', ms: HOUR },
  { unit: 'minute', ms: MINUTE },
] as const;

const format = new Intl.RelativeTimeFormat('en', { style: 'narrow' });

export const timeAgo = (iso: string, now: number): string => {
  const elapsed = now - Date.parse(iso);
  const largest = UNITS.find(({ ms }) => elapsed >= ms);
  return largest ? format.format(-Math.floor(elapsed / largest.ms), largest.unit) : 'now';
};
