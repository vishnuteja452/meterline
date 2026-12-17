import 'dotenv/config';
import { createApp } from './app.js';
import { parseApiEnv } from './config/env.js';

const env = parseApiEnv();

if (
  env.NODE_ENV === 'production' &&
  (env.CORS_ORIGIN.includes('localhost') ||
    env.PUBLIC_APP_URL.includes('localhost') ||
    env.PUBLIC_API_URL.includes('localhost'))
) {
  console.warn(
    '[meterline-api] Warning: CORS_ORIGIN, PUBLIC_APP_URL, or PUBLIC_API_URL still contains localhost in production mode.',
  );
}

const app = createApp({ env });

app.listen(env.PORT, () => {
  console.log(`Meterline API listening on http://localhost:${env.PORT}`);
});
