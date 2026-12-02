import { createApp } from './app.js';
import { env } from './config/env.js';

createApp().listen(env.PORT, () => {
  console.log(`Muhasebe API http://localhost:${env.PORT}/api adresinde çalışıyor`);
});
