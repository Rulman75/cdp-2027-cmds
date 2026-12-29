const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'cmds_cdp_2027_jwt_secret_local_dev_seguro';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

function generateSecurePassword(length = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%*?';
  const all = upper + lower + digits + symbols;
  const pick = set => set[crypto.randomInt(0, set.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const ROLES = {
  ADMIN_SISTEMA: 'ADMIN_SISTEMA',
  DAF: 'DAF',
  PRESUPUESTO: 'PRESUPUESTO',
  SOLICITANTE: 'SOLICITANTE',
  VISUALIZADOR: 'VISUALIZADOR'
};

function evaluatePasswordPolicy(password) {
  const pwd = String(password || '');
  const checks = [
    { ok: pwd.length >= 10, msg: 'Mínimo 10 caracteres' },
    { ok: /[A-Z]/.test(pwd), msg: 'Al menos 1 letra mayúscula' },
    { ok: /[a-z]/.test(pwd), msg: 'Al menos 1 letra minúscula' },
    { ok: /[0-9]/.test(pwd), msg: 'Al menos 1 número' },
    { ok: /[^A-Za-z0-9]/.test(pwd), msg: 'Al menos 1 carácter especial' }
  ];
  const failed = checks.filter(c => !c.ok);
  return {
    valid: failed.length === 0,
    errors: failed.map(f => f.msg),
    firstError: failed.length > 0 ? `La contraseña debe cumplir: ${failed[0].msg}.` : null
  };
}

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
      nombre: user.nombre,
      cargo: user.cargo,
      rol: user.rol,
      departamento_id: user.departamento_id || null
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ status: 'error', message: 'Sesión no autenticada. Inicie sesión nuevamente.' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ status: 'error', message: 'Token inválido o expirado.' });
  }
}

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ status: 'error', message: 'No autenticado.' });
    }
    if (!allowedRoles.includes(req.user.rol)) {
      return res.status(403).json({
        status: 'error',
        message: `Acceso denegado. Se requiere alguno de los perfiles: ${allowedRoles.join(', ')}.`
      });
    }
    next();
  };
}

module.exports = {
  JWT_SECRET,
  ROLES,
  evaluatePasswordPolicy,
  generateSecurePassword,
  signToken,
  authenticateToken,
  requireRoles
};
