import base from '../../frontend/browser/playwright.config.js';
import { fileURLToPath } from 'node:url';

export default {
  ...base,
  testDir: fileURLToPath(new URL('../../frontend/browser/', import.meta.url)),
  testMatch: 'hub-architecture-a0.diagnostic.spec.js',
  webServer: {...base.webServer, cwd: fileURLToPath(new URL('../../frontend/', import.meta.url))},
};
