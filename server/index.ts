import { createApp } from './app.js';
import { getConfigStatus, getEnv } from './config/env.js';

const env = getEnv();
const app = createApp();
const config = getConfigStatus();

app.listen(env.port, '0.0.0.0', () => {
  console.log(`[TRACE AI] Server listening on port ${env.port} (${env.nodeEnv})`);
  console.log(
    `[TRACE AI] Integrations -> Supabase DB: ${config.supabaseConfigured}, Auth: ${config.supabaseAuthConfigured}, Gemini (${config.geminiModel}): ${config.geminiConfigured}`
  );
});
