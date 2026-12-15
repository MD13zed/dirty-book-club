const jwt  = require("jsonwebtoken");
const pool = require("../db/pool");

function readToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
}

// Verifies the login token AND that the member still exists. Tokens last 30 days, so
// without the lookup a removed member could keep reading the library until theirs expired.
// (Admin status is deliberately not trusted from the token — see requireAdmin.js.)
async function auth(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "No token" });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }

  try {
    const { rows: [m] } = await pool.query("SELECT id FROM members WHERE id = $1", [payload.id]);
    if (!m) return res.status(401).json({ error: "Account not found" });
    req.user = payload;
    next();
  } catch (e) {
    next(e);
  }
}

function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) {
    try { req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] }); } catch { /* anonymous */ }
  }
  next();
}

module.exports = { auth, optionalAuth };
