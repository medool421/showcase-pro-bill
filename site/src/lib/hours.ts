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

const minutesOf = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

/** Open or closed at `now`, and the sentence to show. Hours that run past midnight are not handled (none do). */
export function statusAt(week: Day[], now: Date): Status | null {
  const day = now.getUTCDay(), minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const today = week[day];
  if (today.opens && today.closes && minutes >= minutesOf(today.opens) && minutes < minutesOf(today.closes)) {
    return { open: true, day, text: `Ouvert, jusqu’à ${hourLabel(today.closes)}` };
  }
  for (let ahead = 0; ahead <= 7; ahead++) {
    const next = week[(day + ahead) % 7];
    if (!next.opens || (ahead === 0 && minutes >= minutesOf(next.opens))) continue;
    const when = ahead === 0 ? 'aujourd’hui' : ahead === 1 ? 'demain' : next.name.toLowerCase();
    return { open: false, day, text: `Fermé, ouvre ${when} à ${hourLabel(next.opens)}` };
  }
  return null;
}
