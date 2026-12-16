import 'dotenv/config';
import { createApp } from './app.js';
import { parseApiEnv } from './config/env.js';

const env = parseApiEnv();
const app = createApp({ env });

app.listen(env.PORT, () => {
  console.log(`Meterline API listening on http://localhost:${env.PORT}`);
});
