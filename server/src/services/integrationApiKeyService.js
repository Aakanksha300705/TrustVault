import crypto from 'crypto';
import { env } from '../config/env.js';

const keySecret = () => String(env.integrationApiKeySecret || env.accessSecret || 'fallback_key_secret');

export const generatePlainApiKey = () => {
  const raw = crypto.randomBytes(32).toString('hex');
  return `tv_live_${raw}`;
};

export const hashApiKey = (plainKey = '') => crypto.createHmac('sha256', keySecret()).update(String(plainKey)).digest('hex');

export const getKeyPrefix = (plainKey = '') => String(plainKey).slice(0, 14);

export const maskApiKey = (plainKey = '') => {
  const value = String(plainKey);
  if (value.length <= 10) return `${value.slice(0, 4)}****`;
  return `${value.slice(0, 10)}...${value.slice(-4)}`;
};
