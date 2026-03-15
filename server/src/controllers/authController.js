import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dayjs from 'dayjs';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import { env } from '../config/env.js';
import { generateAccessToken, generateRefreshToken } from '../utils/tokenUtils.js';

const buildAuthPayload = (user) => ({
  id: user._id,
  role: user.role,
  email: user.email,
  fullName: user.fullName
});

const persistRefreshToken = async (userId, token) => {
  const decoded = jwt.decode(token);
  const expiresAt = dayjs.unix(decoded.exp).toDate();
  await RefreshToken.create({ user: userId, token, expiresAt });
};

export const register = async (req, res, next) => {
  try {
    const { fullName, email, password, role, department } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) return res.status(409).json({ message: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName,
      email: normalizedEmail,
      password: hash,
      role,
      department
    });

    const payload = buildAuthPayload(user);
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken({ id: user._id });
    await persistRefreshToken(user._id, refreshToken);

    return res.status(201).json({ user: payload, accessToken, refreshToken });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

    const payload = buildAuthPayload(user);
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken({ id: user._id });
    await persistRefreshToken(user._id, refreshToken);

    return res.json({ user: payload, accessToken, refreshToken });
  } catch (error) {
    next(error);
  }
};

export const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ message: 'Refresh token required' });

    const stored = await RefreshToken.findOne({ token: refreshToken });
    if (!stored) return res.status(401).json({ message: 'Invalid refresh token' });

    const decoded = jwt.verify(refreshToken, env.refreshSecret);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ message: 'Invalid refresh token' });

    const accessToken = generateAccessToken(buildAuthPayload(user));
    return res.json({ accessToken });
  } catch (error) {
    return res.status(401).json({ message: 'Refresh token expired or invalid' });
  }
};

export const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      await RefreshToken.deleteOne({ token: refreshToken });
    }
    return res.json({ message: 'Logged out' });
  } catch (error) {
    next(error);
  }
};
