import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { store } from './store.js';

const TOKEN_EXPIRES_IN = '24h';

function getSecretKey() {
  if (process.env.SECRET_KEY && process.env.SECRET_KEY.trim()) {
    return process.env.SECRET_KEY.trim();
  }
  if (!globalThis.__placementorFallbackSecret) {
    globalThis.__placementorFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__placementorFallbackSecret;
}

export function hashPassword(password) {
  return bcrypt.hashSync(password, 8);
}

export function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

export function createAccessToken(payload) {
  return jwt.sign(payload, getSecretKey(), { expiresIn: TOKEN_EXPIRES_IN });
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    created_at: user.created_at,
  };
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ detail: 'Could not validate credentials' });
  }
  try {
    const decoded = jwt.verify(token, getSecretKey());
    const userId = Number(decoded.sub);
    const user = store.users.find((u) => u.id === userId);
    if (!user) {
      return res.status(401).json({ detail: 'Could not validate credentials' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ detail: 'Could not validate credentials' });
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (req.user.role !== role) {
        return res.status(403).json({ detail: 'Insufficient permissions' });
      }
      next();
    });
  };
}
