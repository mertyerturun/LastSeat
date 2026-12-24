import { available, calendar, showKey, times } from '../src/boxoffice';
export function upcoming(screen: string, date?: string) {
  for (const day of date ? [date] : calendar()) {
    for (let i = 0; i < times[Number(screen) - 1].length; i++) {
      const key = showKey(day, i, screen);
      if (available(key)) return key;
    }
  }
  return '';
}
export const shortDate = (s: string) =>
  new Date(s + 'T12:00:00Z').toLocaleDateString(
    typeof document !== 'undefined' && document.documentElement.lang === 'tr' ? 'tr-TR' : 'en-GB',
    {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    },
  );
