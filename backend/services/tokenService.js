import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signToken(account, tokenVersion = 0) {
  return jwt.sign(
    {
      sub: String(account.id || account._id),
      role: account.role,
      tv: Number(tokenVersion || 0),
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}
