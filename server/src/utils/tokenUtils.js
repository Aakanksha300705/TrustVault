import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const generateAccessToken = (payload) =>
  jwt.sign(payload, env.accessSecret, { expiresIn: env.accessExpires });

export const generateRefreshToken = (payload) =>
  jwt.sign(payload, env.refreshSecret, { expiresIn: env.refreshExpires });
