// Senhas e sessões do servidor (sem dependências).
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const COST = 2 ** 15;
// Senha provisória é aleatória (~50 bits) e trocada no 1º acesso: o custo menor não a
// enfraquece e permite gerar centenas de uma vez na importação da planilha.
const COST_RANDOM = 2 ** 11;

const derive = (pw, salt, N) => scrypt(String(pw).normalize('NFKC'), salt, 32, { N, r: 8, p: 1, maxmem: 256 * N * 8 });
export async function hashPassword(pw, { random = false } = {}) {
  const N = random ? COST_RANDOM : COST, salt = crypto.randomBytes(16);
  return `scrypt$${N}$${salt.toString('base64')}$${(await derive(pw, salt, N)).toString('base64')}`;
}
export async function verifyPassword(pw, stored) {
  const [, N, salt, hash] = String(stored || '').split('$');
  if (!hash) return false;
  return crypto.timingSafeEqual(await derive(pw, Buffer.from(salt, 'base64'), Number(N)), Buffer.from(hash, 'base64'));
}
// Usado quando o e-mail não existe, para a resposta levar o mesmo tempo.
export const DUMMY_HASH = await hashPassword(crypto.randomUUID());

// ---------- Sessões ----------
// O navegador recebe um token aleatório em cookie HttpOnly; no banco fica só o hash dele.
const SESSION_HOURS = 12;
const COOKIE = 'sid';
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const readToken = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || null;
const cookie = (req, value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;

export function sessions(db) {
  return {
    start(req, res, userId) {
      const token = crypto.randomBytes(32).toString('base64url');
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
      db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(sha(token), userId, Date.now() + SESSION_HOURS * 3600e3);
      res.setHeader('Set-Cookie', cookie(req, token, SESSION_HOURS * 3600));
    },
    userId(req) {
      const t = readToken(req);
      return t ? db.prepare('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?').get(sha(t), Date.now())?.user_id ?? null : null;
    },
    end(req, res) {
      const t = readToken(req);
      if (t) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(t));
      res.setHeader('Set-Cookie', cookie(req, '', 0));
    },
    endAll(userId) { db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId); },
  };
}

// ---------- Tentativas de login ----------
// 5 senhas erradas para o mesmo e-mail bloqueiam novas tentativas por 15 minutos.
const MAX_TRIES = 5, WINDOW = 15 * 60e3;
const tries = new Map();
export const loginGuard = {
  blocked(email) { const t = tries.get(email); if (t && t.until < Date.now()) tries.delete(email); return (tries.get(email)?.n || 0) >= MAX_TRIES; },
  fail(email) {
    if (tries.size > 10000) for (const [k, t] of tries) if (t.until < Date.now()) tries.delete(k);
    tries.set(email, { n: (tries.get(email)?.n || 0) + 1, until: Date.now() + WINDOW });
  },
  clear(email) { tries.delete(email); },
};
