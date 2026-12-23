import { defineCliConfig } from 'sanity/cli';
import project from '../site/sanity.json';

export default defineCliConfig({
  api: { projectId: process.env.SANITY_STUDIO_PROJECT_ID || project.projectId, dataset: project.dataset },
  // https://probillard.sanity.studio
  deployment: { appId: 'i5i8dpik4xa1d13jnbpynqoo' },
});
