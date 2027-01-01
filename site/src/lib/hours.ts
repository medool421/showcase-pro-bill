// The opening hours (src/data/company.json) day by day, and whether the company is open at a given moment
// (components/Hours.astro). Morocco's time is UTC since September 2026: the visitor's own clock zone does not matter,
// and a browser with an older time zone list is not an hour late.

export interface Day { name: string; opens?: string; closes?: string }
export interface Status { open: boolean; day: number; text: string }

const NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const KEYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The seven days, Sunday first like Date.getUTCDay(). A day that no line of company.json names is closed. */
export function weekOf(hours: { dayOfWeek?: string[]; opens?: string; closes?: string }[]): Day[] {
  return KEYS.map((key, i) => {
    const line = hours.find((h) => h.opens && h.closes && h.dayOfWeek?.includes(key));
    return { name: NAMES[i], opens: line?.opens, closes: line?.closes };
  });
}

/** "09:00" → "9 h", "09:30" → "9 h 30" (with spaces that do not break). */
export function hourLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h}\u00a0h${m ? `\u00a0${String(m).padStart(2, '0')}` : ''}`;
}

/** A day's line: "9 h – 18 h", "Fermé", or "Fermé, 1er janvier" on a day off. */
export const timeLabel = (d: Day & { closed?: string }) =>
  d.opens && d.closes ? `${hourLabel(d.opens)} – ${hourLabel(d.closes)}` : d.closed ? `Fermé, ${d.closed}` : 'Fermé';

const minutesOf = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

const DAY = 86_400_000;
const dateLabel = (date: Date) => {
  const label = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return label.replace(/^1 /, '1er ').replace(' ', '\u00a0');
};

/** The coming week, today first: each weekday with its hours, or none and `closed` ("1er janvier") on a date in `closedDates`. */
export function comingDays(week: Day[], closedDates: string[], now: Date, count = 7): (Day & { day: number; date: Date; closed?: string })[] {
  return Array.from({ length: count }, (_, ahead) => {
    const date = new Date(now.getTime() + ahead * DAY), day = date.getUTCDay();
    return closedDates.includes(date.toISOString().slice(0, 10))
      ? { name: week[day].name, day, date, closed: dateLabel(date) }
      : { ...week[day], day, date };
  });
}

/** Open or closed at `now`, and the sentence to show. Hours that run past midnight are not handled (none do). */
export function statusAt(week: Day[], closedDates: string[], now: Date): Status | null {
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const days = comingDays(week, closedDates, now, 21);
  const today = days[0], day = today.day;
  if (today.opens && today.closes && minutes >= minutesOf(today.opens) && minutes < minutesOf(today.closes)) {
    return { open: true, day, text: `Ouvert, jusqu’à ${hourLabel(today.closes)}` };
  }
  const ahead = days.findIndex((d, i) => d.opens && (i > 0 || minutes < minutesOf(d.opens)));
  if (ahead < 0) return null;
  const next = days[ahead], name = next.name.toLowerCase();
  const when = ahead === 0 ? 'aujourd’hui' : ahead === 1 ? 'demain' : ahead < 7 ? name : `${name} ${dateLabel(next.date)}`;
  return { open: false, day, text: `Fermé${today.closed ? ` le ${today.closed}` : ''}, ouvre ${when} à ${hourLabel(next.opens!)}` };
}
