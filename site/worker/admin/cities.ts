// The cities offered for the delivery on a devis, in alphabetical order. Any other one can be written by hand.

import { fold } from '../leads';

export const CITIES = [
  'Agadir', 'Aït Melloul', 'Al Hoceïma', 'Asilah', 'Azemmour', 'Azilal', 'Azrou', 'Benguerir', 'Beni Mellal', 'Benslimane', 'Berkane', 'Berrechid',
  'Biougra', 'Boujdour', 'Bouskoura', 'Bouznika', 'Casablanca', 'Chefchaouen', 'Chichaoua', 'Dakhla', 'Dar Bouazza', 'Drarga', 'El Hajeb', 'El Jadida',
  'El Kelaa des Sraghna', 'Errachidia', 'Essaouira', 'Fès', 'Fnideq', 'Fquih Ben Salah', 'Guelmim', 'Guercif', 'Ifrane', 'Inezgane', 'Jerada',
  'Kénitra', 'Khémisset', 'Khénifra', 'Khouribga', 'Ksar El Kébir', 'Laâyoune', 'Larache', 'Marrakech', 'Martil', 'Mdiq', 'Médiouna', 'Meknès', 'Midelt',
  'Mohammédia', 'Nador', 'Nouaceur', 'Ouarzazate', 'Ouazzane', 'Oued Zem', 'Oujda', 'Rabat', 'Safi', 'Saïdia', 'Salé', 'Sefrou', 'Settat', 'Sidi Bennour',
  'Sidi Ifni', 'Sidi Kacem', 'Sidi Slimane', 'Skhirat', 'Smara', 'Souk El Arbaa', 'Tamesna', 'Tan-Tan', 'Tanger', 'Taounate', 'Taourirt', 'Taroudant',
  'Taza', 'Témara', 'Tétouan', 'Tifelt', 'Tinghir', 'Tiznit', 'Youssoufia', 'Zagora',
];

/** The value of "Autre ville…" in the list. */
export const OTHER_CITY = 'autre';

/** A city written by hand: as in the list when it is there ("fes" is Fès), otherwise with a capital. */
export function cityNamed(typed: string): string {
  const name = typed.replace(/\s+/g, ' ').trim();
  return CITIES.find((c) => words(c) === words(name)) ?? name.charAt(0).toUpperCase() + name.slice(1);
}

const words = (s: string) => ' ' + fold(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

/** The city an address ends with ("12 avenue de Rabat, Casablanca" is Casablanca). Empty when none is in the list. */
export function cityIn(address: string): string {
  const text = words(address);
  let found = '', end = -1;
  for (const city of CITIES) {
    const w = words(city), at = text.lastIndexOf(w);
    if (at >= 0 && at + w.length > end) [found, end] = [city, at + w.length];
  }
  return found;
}
