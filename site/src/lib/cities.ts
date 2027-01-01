// The cities with their own page (/billard-agadir, /billard-marrakech): those where Pro Billard has equipped clubs, for people who look for a
// table there. Each has its own text, about that city: never the same text with another name, which Google treats as spam.
// To add a city: a real club there (Sanity), then its own advice below. A city without a club has no page.
// Casablanca, where the company is, has its own file (pages/billard-casablanca.astro).
import { getRealReferences } from './catalogue';

type Link = { label: string; href: string };
export interface City { slug: string; name: string; description: string; lead: string; adviceTitle: string; advice: { title: string; text: string; link?: Link }[]; clubsText: string }

const CITIES: City[] = [
  {
    slug: 'agadir', name: 'Agadir',
    description: 'Tables de billard et de snooker à Agadir : clubs déjà équipés, conseils pour une salle en bord de mer, livraison et installation par Pro Billard.',
    lead: 'Pro Billard livre et installe des tables de billard et de snooker à Agadir, pour les clubs, les cafés et les hôtels. Plusieurs clubs de la ville jouent déjà sur nos tables.',
    clubsText: 'Ces clubs d’Agadir jouent sur des tables fournies par Pro Billard.',
    adviceTitle: 'Une table de billard en bord de mer',
    advice: [
      { title: 'L’humidité, premier ennemi du tapis', text: 'L’air de l’océan charge le drap en humidité : les billes roulent moins vite. Évitez une salle ouverte sur la plage, brossez souvent et couvrez les tables la nuit.', link: { label: 'Entretenir et changer le tapis', href: '/changer-tapis-billard' } },
      { title: 'Le snooker avec ardoise chauffée', text: 'Certaines tables de snooker ont un chauffage sous l’ardoise, à thermostat. Il garde le drap sec et le jeu régulier, un vrai avantage près de la côte.', link: { label: 'Voir la Rasson Magnum II', href: '/snooker/rasson/magnum-ii' } },
      { title: 'Un coin billard à l’hôtel', text: 'Pour un hôtel, une ou deux tables 7FT suffisent. Placez-les à l’intérieur, loin de la piscine et du soleil direct : une terrasse, même couverte, abîme la table.', link: { label: 'Le billard dans un hôtel', href: '/solutions/hotels' } },
      { title: 'Une nouvelle salle', text: 'La ville a déjà des clubs avec du pool et du snooker. Avant de choisir vos tables, regardez quel jeu manque dans votre quartier.', link: { label: 'Ouvrir une salle de billard', href: '/ouvrir-salle-de-billard-maroc' } },
    ],
  },
  {
    slug: 'marrakech', name: 'Marrakech',
    description: 'Tables de billard et de snooker à Marrakech pour hôtels, riads, cafés et clubs : accès en médina, choix du décor, livraison et installation par Pro Billard.',
    lead: 'Pro Billard livre et installe des tables de billard et de snooker à Marrakech : hôtels, riads, cafés, clubs et académies. Le choix dépend du lieu, de son accès et de son décor.',
    clubsText: 'Ce club de Marrakech joue sur des tables fournies par Pro Billard.',
    adviceTitle: 'Installer un billard à Marrakech',
    advice: [
      { title: 'Dans un riad ou en médina', text: 'Le camion ne va pas toujours jusqu’à la porte. L’ardoise d’une table 7FT est en général d’une seule pièce, et lourde : envoyez-nous des photos de la ruelle, de la porte et de l’escalier avant de commander.', link: { label: 'Dimensions des tables', href: '/dimensions-table-billard' } },
      { title: 'Dans un hôtel ou une villa', text: 'La table fait partie du décor. La finition du meuble et la couleur du tapis se choisissent avec la pièce : bois sombre et drap gris, ou couleurs plus claires.', link: { label: 'Le billard dans un hôtel', href: '/solutions/hotels' } },
      { title: 'La chaleur et le soleil', text: 'Une pièce fermée et ombragée vaut mieux qu’un patio. Le soleil décolore le drap, et les grands écarts de température fatiguent le bois et les bandes.' },
      { title: 'Dans un club ou une académie', text: 'Pour des joueurs réguliers, prévoyez des tables de tournoi identiques, et un espace séparé pour le snooker.', link: { label: 'Ouvrir une salle de billard', href: '/ouvrir-salle-de-billard-maroc' } },
    ],
  },
];

/** The city pages, each with its clubs. */
export async function getCityPages() {
  const references = await getRealReferences();
  return CITIES.map((city) => ({ city, href: `/billard-${city.slug}`, clubs: references.filter((r) => r.data.city === city.name) }))
    .filter((p) => p.clubs.length > 0);
}
