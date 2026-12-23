import { loadConfig } from './config.js';
import { buildApp } from './app.js';

const config = loadConfig();
const app = buildApp(config);
await app.listen({ port: config.apiPort, host: '127.0.0.1' });
