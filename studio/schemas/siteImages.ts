// The pictures of the pages that are not in a list (tables, brands…): one document, always the same, "Images du site".
// A field left empty keeps the picture in the site's code. Read by the `siteImages` query in site/scripts/lib/cms.mjs.
import { defineType } from 'sanity';
import { photo } from './shared';

/** A warning, not a refusal: the asset's name holds its size ("image-<sha1>-2000x1500-webp"). */
const section = (fieldset: string, minWidth: number, name: string, title: string, description: string) => ({
  ...photo(name, title, description), fieldset,
  validation: (r: any) => r.custom((v: any) => {
    const width = Number(/-(\d+)x\d+-/.exec(v?.asset?._ref ?? '')?.[1] ?? minWidth);
    return width >= minWidth || `Cette photo fait ${width} pixels de large : elle risque d’être floue. Il en faut au moins ${minWidth}.`;
  }).warning(),
});

export const siteImages = defineType({
  name: 'siteImages', title: 'Images du site', type: 'document',
  fieldsets: [
    { name: 'home', title: 'Accueil', description: 'Les autres photos de l’accueil se changent dans Tables, Marques et Réalisations.' },
    { name: 'venues', title: 'Pages par établissement', description: 'Photos horizontales, format 3:2, 1800 pixels de large ou plus.' },
    { name: 'about', title: 'À propos' },
    { name: 'services', title: 'Services' },
  ],
  fields: [
    section('home', 1920, 'hero', 'Grande photo d’accueil', 'Photo horizontale, 2200 pixels de large ou plus. Le texte est à gauche : gardez le sujet au centre ou à droite. Dans « Recadrer », le cadre règle la photo sur ordinateur, et le rond ce qui reste visible sur téléphone.'),
    section('home', 900, 'heroPhone', 'Photo d’accueil sur téléphone (facultatif)', 'Photo verticale, format 4:5. Laissez vide pour utiliser la grande photo, recadrée.'),
    section('venues', 1200, 'clubs', 'Clubs', ''),
    section('venues', 1200, 'salles', 'Salles de jeux', ''),
    section('venues', 1200, 'cafes', 'Cafés', ''),
    section('venues', 1200, 'hotels', 'Hôtels', ''),
    section('about', 1600, 'about', 'Photo de la page À propos', 'L’équipe, l’atelier ou le magasin. Photo horizontale, format 16:9.'),
    section('services', 1000, 'services', 'Photo de la page Services', 'Une pose ou un réglage de table. Photo horizontale, format 4:3.'),
  ],
  preview: { prepare: () => ({ title: 'Images du site' }) },
});
