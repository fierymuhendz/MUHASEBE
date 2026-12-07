import { fileURLToPath } from 'node:url';

// Web uygulamasının modüllerini test edebilmek için `@/` takma adı (apps/web/src).
export default {
  resolve: { alias: { '@': fileURLToPath(new URL('../web/src', import.meta.url)) } },
};
