// The Sanity studio: where Pro Billard edits its tables, brands, balls, cloths, installations and the pages' pictures. The project's ID is in
// site/sanity.json, shared with the site. The quote requests are not here: they stay in /admin.
import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { frFRLocale } from '@sanity/locale-fr-fr';
import project from '../site/sanity.json';
import { schemaTypes } from './schemas';

const order = [{ field: 'order', direction: 'asc' as const }];
const LISTS = [['product', 'Tables'], ['brand', 'Marques'], ['ball', 'Billes'], ['cloth', 'Tapis'], ['installation', 'Réalisations']];
/** The type and the ID of the one document that holds the pages' pictures. */
const ONE = 'siteImages';

export default defineConfig({
  name: 'default',
  title: 'Pro Billard',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID || project.projectId,
  dataset: project.dataset,
  plugins: [
    structureTool({
      title: 'Contenu',
      structure: (S) => S.list().title('Contenu').items([
        ...LISTS.map(([type, title]) =>
          S.listItem().id(type).title(title).schemaType(type).child(S.documentTypeList(type).title(title).defaultOrdering(order))),
        S.divider(),
        S.listItem().id(ONE).title('Images du site').schemaType(ONE).child(S.document().schemaType(ONE).documentId(ONE).title('Images du site')),
      ]),
    }),
    frFRLocale(),
  ],
  // "Images du site" is one document: no second one, no copy, no deletion.
  document: {
    actions: (all, { schemaType }) => (schemaType === ONE ? all.filter((a) => ['publish', 'discardChanges', 'restore'].includes(a.action ?? '')) : all),
    newDocumentOptions: (all) => all.filter((t) => t.templateId !== ONE),
  },
  schema: { types: schemaTypes },
});
