// The Sanity studio: where Pro Billard edits its tables, brands, balls, cloths and installations. The project's ID is in
// site/sanity.json, shared with the site. The quote requests are not here: they stay in /admin.
import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { frFRLocale } from '@sanity/locale-fr-fr';
import project from '../site/sanity.json';
import { schemaTypes } from './schemas';

const order = [{ field: 'order', direction: 'asc' as const }];
const LISTS = [['product', 'Tables'], ['brand', 'Marques'], ['ball', 'Billes'], ['cloth', 'Tapis'], ['installation', 'Réalisations']];

export default defineConfig({
  name: 'default',
  title: 'Pro Billard',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID || project.projectId,
  dataset: project.dataset,
  plugins: [
    structureTool({
      title: 'Contenu',
      structure: (S) => S.list().title('Contenu').items(LISTS.map(([type, title]) =>
        S.listItem().id(type).title(title).schemaType(type).child(S.documentTypeList(type).title(title).defaultOrdering(order)))),
    }),
    frFRLocale(),
  ],
  schema: { types: schemaTypes },
});
