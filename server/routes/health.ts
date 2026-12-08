import { Router } from 'express';
import { getConfigStatus } from '../config/env.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    service: 'trace-ai-api',
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/config/status', (_req, res) => {
  res.json({
    success: true,
    data: getConfigStatus(),
  });
});
