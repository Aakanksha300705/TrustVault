import IntegrationApiKey from '../models/IntegrationApiKey.js';
import { hashApiKey } from '../services/integrationApiKeyService.js';

export const verifyIntegrationApiKey = async (req, res, next) => {
  try {
    const plainKey = req.headers['x-api-key'];
    if (!plainKey) {
      return res.status(401).json({ message: 'x-api-key header is required' });
    }

    const keyHash = hashApiKey(plainKey);
    const integration = await IntegrationApiKey.findOne({ keyHash, isActive: true });

    if (!integration) {
      return res.status(401).json({ message: 'Invalid API key' });
    }

    if (integration.expiresAt && integration.expiresAt < new Date()) {
      return res.status(401).json({ message: 'API key has expired' });
    }

    integration.lastUsedAt = new Date();
    await integration.save();

    req.integration = integration;
    next();
  } catch (error) {
    next(error);
  }
};
