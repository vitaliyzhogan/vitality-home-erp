import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import * as db from './db.js';
import * as U from './util.js';

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const h = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(hash, 'hex'));
}
async function createSession(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  await db.insert('sessions', { token, user_id: userId, created_at: U.nowTs() });
  return token;
}
async function userFromToken(token) {
  if (!token) return null;
  return (await db.get(`SELECT u.id, u.email, u.name, u.role, u.customer_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?`, [token])) || null;
}
function parseCookies(header) {
  const out = {};
  (header || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
export { hashPassword, verifyPassword, createSession, userFromToken, parseCookies };
