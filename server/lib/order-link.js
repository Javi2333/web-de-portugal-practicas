// ── Enlace privado "Ver mi pedido" ───────────────────────────────────
// pedido.html?ref=LPT-…&t=<firma>. La firma (HMAC del id interno del pedido) impide
// que alguien vea pedidos ajenos cambiando la referencia, y no requiere iniciar sesión.

const crypto = require('crypto');

function secret() {
  return process.env.ORDER_LINK_SECRET || process.env.SUPABASE_SERVICE_KEY || '';
}

function orderToken(orderId) {
  return crypto.createHmac('sha256', secret()).update('order:' + orderId).digest('base64url').slice(0, 32);
}

function verifyOrderToken(orderId, token) {
  const expected = Buffer.from(orderToken(orderId));
  const given = Buffer.from(String(token || ''));
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function orderUrl(order) {
  const base = process.env.FRONTEND_URL || 'http://localhost:3000';
  return `${base}/pedido.html?ref=${encodeURIComponent(order.order_reference)}&t=${orderToken(order.id)}`;
}

module.exports = { orderToken, verifyOrderToken, orderUrl };
