require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const stripe  = require('stripe')(process.env.STRIPE_SECRET_KEY);

const {
  hasServiceKey, sbSelect, sbInsert, sbPatch, sbGetUserRole, sbGetUserFromToken,
  sbListAuthUsers, sbConfirmUserEmail, sbEnsureProfiles
} = require('./lib/supabase');
const { requireAdmin, getBearerToken } = require('./lib/auth');
const { priceCart, pricedOffers, shippingCostFor, shippingMethodFor, PricingError } = require('./lib/pricing');
const { parsePriceToEuros, roundEuros } = require('./lib/prices');
const {
  isEmailConfigured,
  sendEmail,
  sendNewOrderNotification,
  sendOrderConfirmationToCustomer,
  sendTrackingEmail,
  getEmailStatus
} = require('./lib/email');
const { resolveCarrier, carrierOptions } = require('./lib/carriers');
const { verifyOrderToken, orderUrl } = require('./lib/order-link');

const app = express();

const PUBLIC_DIR   = path.join(__dirname, '../public');
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const IS_PROD      = process.env.NODE_ENV === 'production';

const { ROLES, ROLE_DISCOUNTS, ROLE_IDS } = require('./lib/roles');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Columnas de `products` que el panel admin puede modificar.
const EDITABLE_PRODUCT_FIELDS = [
  'title', 'slug', 'badge', 'tags', 'short_desc', 'description', 'base_price',
  'images', 'options', 'specs', 'sizes', 'features', 'tabs', 'related', 'active'
];

// ── Helpers ──────────────────────────────────────────────────────────

function generateOrderRef() {
  const year   = new Date().getFullYear();
  const suffix = Date.now().toString(36).toUpperCase().slice(-6);
  return `LPT-${year}-${suffix}`;
}

// Los ids de pedidos, envíos y variantes son UUID en Supabase; los de productos, enteros.
function parseUuid(value) {
  const s = String(value ?? '').trim();
  return UUID_RE.test(s) ? s : null;
}

function parsePositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function variantLabel(item) {
  return item.options?.map(o => `${o.label}: ${o.value}`).join(' | ') || null;
}

// Texto del formulario: recortado, sin saltos de línea (salvo `multiline`) y con longitud máxima.
function cleanText(value, max, { multiline = false } = {}) {
  if (value == null) return '';
  let s = String(value).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Países a los que se envía (Unión Europea). Misma lista que el <select> de public/checkout.html.
const EU_COUNTRIES = new Set([
  'España', 'Portugal', 'Alemania', 'Austria', 'Bélgica', 'Bulgaria', 'Chipre', 'Croacia', 'Dinamarca',
  'Eslovaquia', 'Eslovenia', 'Estonia', 'Finlandia', 'Francia', 'Grecia', 'Hungría', 'Irlanda', 'Italia',
  'Letonia', 'Lituania', 'Luxemburgo', 'Malta', 'Países Bajos', 'Polonia', 'República Checa', 'Rumanía', 'Suecia'
]);

// Datos del cliente del checkout → campos validados. Lanza PricingError (400) si falta algo.
function parseCustomer(body) {
  const c = body.customer || {};
  const a = c.address || {};
  const customer = {
    name:     cleanText(c.name, 120),
    email:    cleanText(c.email, 254).toLowerCase(),
    phone:    cleanText(c.phone, 30),
    company:  cleanText(c.company, 120),
    taxId:    cleanText(c.taxId, 30),
    notes:    cleanText(c.notes, 1000, { multiline: true }),
    address: {
      line:     cleanText(a.line, 200),
      city:     cleanText(a.city, 100),
      postcode: cleanText(a.postcode, 12),
      province: cleanText(a.province, 100),
      country:  cleanText(a.country, 60) || 'España'
    }
  };
  const missing = [];
  if (!customer.name) missing.push('nombre');
  if (!EMAIL_RE.test(customer.email)) missing.push('email');
  if (!customer.phone) missing.push('teléfono');
  if (!customer.address.line) missing.push('dirección');
  if (!customer.address.city) missing.push('ciudad');
  if (!customer.address.postcode) missing.push('código postal');
  if (!customer.address.province) missing.push('provincia');
  if (missing.length) throw new PricingError('Faltan datos del pedido: ' + missing.join(', ') + '.');
  if (!EU_COUNTRIES.has(customer.address.country)) {
    throw new PricingError('Solo enviamos a países de la Unión Europea. Para otros destinos, contacta con nosotros.');
  }
  return customer;
}

// La tabla orders no tiene columnas de dirección: se guarda en `notes` (visible en el panel admin y en el email).
function orderNotes(customer) {
  const a = customer.address;
  const lines = [`Dirección de envío: ${a.line}, ${a.postcode} ${a.city} (${a.province}), ${a.country}`];
  if (customer.company || customer.taxId) {
    lines.push([customer.company && `Empresa: ${customer.company}`, customer.taxId && `NIF/CIF: ${customer.taxId}`].filter(Boolean).join(' · '));
  }
  if (customer.notes) lines.push(`Observaciones: ${customer.notes}`);
  return lines.join('\n');
}

// ── Stripe webhook (raw body — DEBE ir antes de express.json()) ──────

app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature error:', err.message);
    return res.status(400).send('Webhook Error: firma no válida');
  }

  if (event.type === 'checkout.session.completed' && event.data.object.payment_status === 'paid') {
    const session = event.data.object;
    const orderId = parseUuid(session.metadata?.order_id);
    console.log('✅ Pago completado. Stripe session:', session.id, '| Pedido:', orderId);

    if (orderId && hasServiceKey()) {
      try {
        // Solo pasa de "pending" a "processing" una vez: si Stripe repite el aviso, no se reenvían los correos.
        const updated = await sbPatch('orders', `id=eq.${orderId}&status=eq.pending`, { status: 'processing' }, { returnRows: true });
        if (updated && updated.length) {
          const order = updated[0];
          const items = await sbSelect(`order_items?order_id=eq.${orderId}&select=*&order=id.asc`);
          // Se espera a los correos antes de responder: en Vercel el proceso se detiene al responder.
          const results = await Promise.allSettled([
            sendOrderConfirmationToCustomer(order, items, orderUrl(order)),
            sendNewOrderNotification(order, items)
          ]);
          results.forEach(r => r.status === 'rejected' && console.error('Error enviando correo de pedido pagado:', r.reason?.message));
        }
      } catch (e) {
        console.error('Error procesando el pago en Supabase:', e.message);
        return res.status(500).json({ error: 'Error procesando el pedido' });   // Stripe lo reintentará
      }
    }
  }

  res.json({ received: true });
});

// ── Middlewares generales ────────────────────────────────────────────

// CORS: solo el dominio de la tienda. En desarrollo se permite cualquier puerto de localhost
// (p. ej. Live Server) porque checkout.html llama a http://localhost:3000.
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === FRONTEND_URL) return callback(null, true);
    if (!IS_PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return callback(null, true);
    callback(null, false);
  }
}));
app.use(express.json());
app.use(express.static(PUBLIC_DIR));

// ── POST /create-checkout-session ───────────────────────────────────

app.post('/create-checkout-session', async (req, res) => {
  try {
    const { items } = req.body || {};

    if (!hasServiceKey()) {
      return res.status(503).json({ error: 'La tienda no puede verificar los precios ahora mismo. Inténtalo más tarde.' });
    }

    // 1. Precios y envío calculados en el servidor (nunca se usa el precio que envía el navegador)
    const customer    = parseCustomer(req.body || {});
    const pricedLines    = await priceCart(items);
    const shippingMethod = shippingMethodFor(pricedLines);   // lo decide el servidor, no el navegador
    const shippingAmt    = shippingCostFor(shippingMethod);

    // 2. Usuario y descuento por rol: solo a partir de una sesión verificada (JWT de Supabase)
    const user               = await sbGetUserFromToken(getBearerToken(req)).catch(() => null);
    const userRole           = user ? await sbGetUserRole(user.id) : '';
    const discountPct        = ROLE_DISCOUNTS[userRole] || 0;

    // Líneas del pedido con precio ya descontado (misma cifra para BD, emails y Stripe).
    // Oferta y tarifa de cliente no se acumulan: se aplica el mayor de los dos.
    const orderLines = pricedLines.map(line => {
      const pct = Math.max(discountPct, line.offerPct || 0);
      const unitPrice = roundEuros(line.unitPrice * (1 - pct / 100));
      const clientPrice = parsePriceToEuros(line.clientPrice);
      if (clientPrice && Math.abs(clientPrice - line.unitPrice) > 0.01) {
        console.warn(`⚠️  Precio del navegador distinto al real en producto #${line.product_id}: ${clientPrice} vs ${line.unitPrice} (se cobra el real)`);
      }
      return {
        product_id:    line.product_id,
        product_title: line.title,
        variant_label: variantLabel(line),
        quantity:      line.qty,
        unit_price:    unitPrice,
        total_price:   roundEuros(unitPrice * line.qty)
      };
    });

    const subtotal = roundEuros(orderLines.reduce((sum, l) => sum + l.unit_price * l.quantity, 0));
    const total    = roundEuros(subtotal + shippingAmt);

    // 1. Guardar el pedido pendiente en Supabase. Si no se puede guardar, NO se cobra:
    //    un pago sin pedido registrado no tendría dirección de envío ni productos asociados.
    const orderData = {
      order_reference: generateOrderRef(),
      user_id:         user ? user.id : null,
      customer_name:   customer.name,
      customer_email:  customer.email,
      customer_phone:  customer.phone,
      status:          'pending',
      subtotal,
      shipping_cost:   shippingAmt,
      total,
      currency:        'EUR',
      notes:           orderNotes(customer) + (shippingMethod === 'granformato'
        ? '\nEnvío: GRAN FORMATO — coordinar el envío y su coste con el cliente.' : '')
    };

    let orderId = null;
    try {
      const orderRows = await sbInsert('orders', orderData);
      orderId = orderRows?.[0]?.id || null;
      if (!orderId) throw new Error('Supabase no devolvió el id del pedido');
      await sbInsert('order_items', orderLines.map(l => ({ order_id: orderId, ...l })));
    } catch (e) {
      console.error('Error guardando el pedido (no se inicia el pago):', e.message);
      if (orderId) {
        sbPatch('orders', `id=eq.${orderId}`, { status: 'cancelled' })
          .catch(err => console.error('No se pudo marcar el pedido incompleto como cancelado:', err.message));
      }
      return res.status(503).json({ error: 'No hemos podido registrar tu pedido y no se ha realizado ningún cargo. Inténtalo de nuevo en unos minutos.' });
    }

    console.log('📦 Pedido #' + orderId + ' (' + orderData.order_reference + ') guardado' + (discountPct ? ` [descuento ${discountPct}% — ${userRole}]` : ''));

    // Los correos (al cliente y a la empresa) se envían cuando Stripe confirma el pago: ver /webhook.

    // 2. Construir líneas de Stripe
    const lineItems = orderLines.map(l => ({
      price_data: {
        currency:     'eur',
        product_data: {
          name: l.product_title.length > 100 ? l.product_title.slice(0, 97) + '...' : l.product_title,
          ...(l.variant_label && { description: l.variant_label })
        },
        unit_amount: Math.round(l.unit_price * 100)
      },
      quantity: l.quantity
    }));

    if (shippingAmt > 0) {
      lineItems.push({
        price_data: {
          currency:     'eur',
          product_data: { name: 'Envío' },
          unit_amount:  Math.round(shippingAmt * 100)
        },
        quantity: 1
      });
    }

    // 3. Crear sesión de Stripe pasando el order_id como metadata
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items:           lineItems,
      mode:                 'payment',
      customer_email:       customer.email,
      metadata:             { order_id: String(orderId), order_reference: orderData.order_reference },
      success_url:          `${FRONTEND_URL}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:           `${FRONTEND_URL}/checkout.html`
    });

    res.json({ url: session.url });

  } catch (err) {
    if (err instanceof PricingError) return res.status(err.status).json({ error: err.message });
    console.error('Error Stripe:', err.message);
    res.status(500).json({ error: 'No se pudo iniciar el pago. Inténtalo de nuevo.' });
  }
});

// ── GET /api/offers (público) ─────────────────────────────────────────
// Ofertas de server/lib/offers.js con el precio actual. La portada y la ficha las leen de aquí.

let offersCache = { at: 0, data: null };
app.get('/api/offers', async (req, res) => {
  try {
    if (!offersCache.data || Date.now() - offersCache.at > 5 * 60 * 1000) {
      offersCache = { at: Date.now(), data: await pricedOffers() };
    }
    res.set('Cache-Control', 'public, max-age=300');
    res.json(offersCache.data);
  } catch (e) {
    console.error('Error calculando ofertas:', e.message);
    res.status(503).json([]);
  }
});

// ── GET /api/my-orders (cliente con sesión) ──────────────────────────
// Pedidos del usuario del JWT, con sus líneas y el envío. Se consulta con la service key
// filtrando por el id verificado, así no depende de las reglas RLS de la tabla orders.

app.get('/api/my-orders', async (req, res) => {
  const user = await sbGetUserFromToken(getBearerToken(req)).catch(() => null);
  if (!user) return res.status(401).json({ error: 'Tu sesión ha caducado. Vuelve a iniciar sesión.' });
  if (!hasServiceKey()) return res.status(503).json({ error: 'No se pueden consultar los pedidos ahora mismo.' });

  try {
    const orders = await sbSelect(`orders?user_id=eq.${user.id}&status=neq.cancelled&order=created_at.desc&limit=50` +
      '&select=id,order_reference,status,subtotal,shipping_cost,total,created_at');
    if (!orders.length) return res.json([]);

    const ids = orders.map(o => o.id).join(',');
    const [items, shipments] = await Promise.all([
      sbSelect(`order_items?order_id=in.(${ids})&select=order_id,product_id,product_title,variant_label,quantity,total_price&order=id.asc`),
      sbSelect(`shipments?order_id=in.(${ids})&select=order_id,carrier,tracking_number,shipping_status,shipped_at,delivered_at`).catch(() => [])
    ]);

    res.json(orders.map(o => ({
      ...o,
      link:     new URL(orderUrl(o)).pathname + new URL(orderUrl(o)).search,   // pedido.html con su firma
      items:    items.filter(i => i.order_id === o.id).map(({ order_id, ...i }) => i),
      shipment: shipments.find(s => s.order_id === o.id) || null
    })));
  } catch (e) {
    console.error('Error obteniendo los pedidos del cliente:', e.message);
    res.status(500).json({ error: 'No se pudieron cargar tus pedidos.' });
  }
});

// ── GET /api/order-items/:orderId (admin) ────────────────────────────

app.get('/api/order-items/:orderId', requireAdmin, async (req, res) => {
  const orderId = parseUuid(req.params.orderId);
  if (!orderId) return res.status(400).json({ error: 'Pedido no válido' });

  try {
    res.json(await sbSelect(`order_items?order_id=eq.${orderId}&select=*&order=id.asc`));
  } catch (e) {
    console.error('Error obteniendo productos del pedido:', e.message);
    res.status(500).json({ error: 'No se pudieron cargar los productos del pedido' });
  }
});

// ── Envío del pedido: transportista + nº de seguimiento → email al cliente ──

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Estado de un correo de Resend → delivered (le ha llegado) | failed (no le llegará) | pending (aún sin respuesta)
function emailState(lastEvent) {
  if (['delivered', 'opened', 'clicked'].includes(lastEvent)) return 'delivered';
  if (['bounced', 'failed', 'complained', 'canceled', 'suppressed'].includes(lastEvent)) return 'failed';
  return 'pending';
}

// Traduce los rechazos de Resend a un mensaje que el administrador pueda entender.
function emailErrorMessage(err) {
  const msg = String(err?.message || '');
  if (/testing emails|verify a domain|domain is not verified/i.test(msg)) {
    return 'El dominio de la tienda aún no está verificado en Resend: de momento solo se pueden enviar correos a la cuenta del propio Resend.';
  }
  if (/invalid.*(to|email)/i.test(msg)) return 'La dirección de email del cliente no es válida.';
  return 'El servicio de correo ha rechazado el envío.';
}

app.get('/admin/carriers', requireAdmin, (req, res) => {
  res.json(carrierOptions());
});

app.post('/admin/orders/:id/ship', requireAdmin, async (req, res) => {
  const orderId = parseUuid(req.params.id);
  const carrierInput   = cleanText(req.body?.carrier, 60);
  const trackingNumber = cleanText(req.body?.trackingNumber, 60).replace(/\s+/g, '');
  if (!orderId) return res.status(400).json({ error: 'Pedido no válido' });
  if (!carrierInput) return res.status(400).json({ error: 'Elige la empresa de transporte.' });
  if (trackingNumber.length < 4) return res.status(400).json({ error: 'Escribe el número de seguimiento.' });

  try {
    const [order] = await sbSelect(`orders?id=eq.${orderId}&select=id,order_reference,status,customer_name,customer_email&limit=1`);
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });
    if (!EMAIL_RE.test(order.customer_email || '')) return res.status(400).json({ error: 'Este pedido no tiene un email de cliente válido.' });
    if (order.status === 'cancelled') return res.status(400).json({ error: 'Este pedido está cancelado.' });

    const carrier = resolveCarrier(carrierInput);
    const trackingUrl = carrier.track(trackingNumber);

    // 1. Guardar el envío y marcar el pedido como enviado (el paquete ya ha salido, llegue o no el correo)
    const [existing] = await sbSelect(`shipments?order_id=eq.${orderId}&select=id,shipped_at&limit=1`);
    const shipment = {
      carrier:         carrier.name,
      tracking_number: trackingNumber,
      tracking_url:    trackingUrl,
      shipping_status: 'shipped',
      shipped_at:      existing?.shipped_at || new Date().toISOString()
    };
    if (existing) await sbPatch('shipments', `id=eq.${existing.id}`, shipment);
    else await sbInsert('shipments', { order_id: orderId, ...shipment });
    if (['pending', 'processing'].includes(order.status)) {
      await sbPatch('orders', `id=eq.${orderId}`, { status: 'shipped' });
    }

    // 2. Enviar el correo
    if (!isEmailConfigured()) {
      return res.json({ saved: true, email: { state: 'failed', message: 'El servicio de correo no está configurado (RESEND_API_KEY).' } });
    }
    let sent;
    try {
      sent = await sendTrackingEmail({
        to:             order.customer_email,
        customerName:   order.customer_name,
        orderReference: order.order_reference,
        carrierName:    carrier.name,
        trackingNumber,
        trackingUrl,
        directLink:     carrier.direct,
        orderUrl:       orderUrl(order)
      });
    } catch (e) {
      console.error('Resend rechazó el email de envío:', e.message);
      return res.json({ saved: true, email: { state: 'failed', message: emailErrorMessage(e) } });
    }

    // 3. Esperar unos segundos a que el servidor de correo del cliente confirme la entrega
    let state = 'pending';
    for (let i = 0; i < 6 && state === 'pending'; i++) {
      await sleep(1500);
      state = emailState(await getEmailStatus(sent.id).catch(() => 'sent'));
    }
    if (state !== 'failed') {
      await sbPatch('shipments', `order_id=eq.${orderId}`, { tracking_email_sent: true, tracking_email_sent_at: new Date().toISOString() })
        .catch(e => console.error('Error marcando el email de seguimiento como enviado:', e.message));
    }
    console.log(`📮 Envío de ${order.order_reference} (${carrier.name} ${trackingNumber}) · email: ${state}`);
    res.json({ saved: true, email: { id: sent.id, state, to: order.customer_email } });
  } catch (e) {
    console.error('Error registrando el envío:', e.message);
    res.status(500).json({ error: 'No se pudo registrar el envío. Inténtalo de nuevo.' });
  }
});

// Para seguir comprobando desde el panel si el correo ha llegado
app.get('/admin/emails/:id/status', requireAdmin, async (req, res) => {
  const id = String(req.params.id || '');
  if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Correo no válido' });
  try {
    res.json({ state: emailState(await getEmailStatus(id)) });
  } catch (e) {
    res.status(502).json({ error: 'No se pudo consultar el estado del correo' });
  }
});

// ── GET /api/order-status (público, con el enlace privado del email) ──

app.get('/api/order-status', async (req, res) => {
  const ref = cleanText(req.query.ref, 40).toUpperCase();
  const token = String(req.query.t || '');
  if (!/^LPT-\d{4}-[A-Z0-9]{1,10}$/.test(ref) || !token) return res.status(400).json({ error: 'Enlace no válido.' });
  if (!hasServiceKey()) return res.status(503).json({ error: 'No se puede consultar el pedido ahora mismo.' });

  try {
    const [order] = await sbSelect(`orders?order_reference=eq.${encodeURIComponent(ref)}` +
      '&select=id,order_reference,status,subtotal,shipping_cost,total,created_at,customer_name,notes&limit=1');
    if (!order || !verifyOrderToken(order.id, token)) {
      return res.status(404).json({ error: 'No encontramos este pedido. Comprueba que has abierto el enlace completo del correo.' });
    }
    const [items, shipments] = await Promise.all([
      sbSelect(`order_items?order_id=eq.${order.id}&select=product_id,product_title,variant_label,quantity,total_price&order=id.asc`),
      sbSelect(`shipments?order_id=eq.${order.id}&select=carrier,tracking_number,tracking_url,shipping_status,shipped_at,delivered_at&limit=1`)
    ]);
    const address = (String(order.notes || '').match(/^Dirección de envío:\s*(.+)$/m) || [])[1] || '';
    res.json({
      reference:     order.order_reference,
      status:        order.status,
      created_at:    order.created_at,
      customer_name: order.customer_name,
      subtotal:      order.subtotal,
      shipping_cost: order.shipping_cost,
      total:         order.total,
      address,
      large_format:  /GRAN FORMATO/.test(order.notes || ''),
      items,
      shipment:      shipments[0] || null
    });
  } catch (e) {
    console.error('Error consultando el estado del pedido:', e.message);
    res.status(500).json({ error: 'No se pudo cargar el pedido. Inténtalo de nuevo más tarde.' });
  }
});

// ── Roles y tarifas de los clientes (panel admin) ───────────────────

app.get('/admin/roles', requireAdmin, (req, res) => {
  res.json(ROLES);
});

// Todas las cuentas registradas, aunque no hayan confirmado el email ni iniciado sesión.
// A las que aún no tienen perfil se les crea uno de cliente normal, para poder darles una tarifa.
app.get('/admin/customers', requireAdmin, async (req, res) => {
  try {
    const [authUsers, profiles] = await Promise.all([
      sbListAuthUsers(),
      sbSelect('profiles?select=id,email,full_name,phone,role,created_at')
    ]);
    const byId = new Map(profiles.map(p => [p.id, p]));

    const missing = authUsers.filter(u => !byId.has(u.id)).map(u => ({
      id:        u.id,
      email:     u.email,
      full_name: cleanText(u.user_metadata?.full_name, 120),
      phone:     cleanText(u.user_metadata?.phone, 30) || null,
      role:      'customer'
    }));
    if (missing.length) {
      (await sbEnsureProfiles(missing)).forEach(p => byId.set(p.id, p));
      console.log(`👤 Creados ${missing.length} perfiles de cuentas sin confirmar o sin primer acceso`);
    }

    const authById = new Map(authUsers.map(u => [u.id, u]));
    const customers = [...byId.values()].map(p => {
      const u = authById.get(p.id);
      return {
        ...p,
        email:           p.email || u?.email || '',
        created_at:      p.created_at || u?.created_at,
        email_confirmed: Boolean(u?.email_confirmed_at),
        last_sign_in_at: u?.last_sign_in_at || null
      };
    }).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

    res.json(customers);
  } catch (e) {
    console.error('Error listando clientes:', e.message);
    res.status(500).json({ error: 'No se pudieron cargar los clientes' });
  }
});

// Confirma el email de un cliente desde el panel (por ejemplo, si no le llega el correo).
app.post('/admin/users/:id/confirm-email', requireAdmin, async (req, res) => {
  const userId = String(req.params.id || '');
  if (!UUID_RE.test(userId)) return res.status(400).json({ error: 'Usuario no válido' });
  try {
    await sbConfirmUserEmail(userId);
    console.log(`✉️  Email de ${userId} confirmado manualmente por ${req.user.email}`);
    res.json({ id: userId, email_confirmed: true });
  } catch (e) {
    console.error('Error confirmando email:', e.message);
    res.status(500).json({ error: 'No se pudo confirmar el email' });
  }
});

// Cambia el rol con la service key: no depende de las políticas RLS de `profiles`
// y solo acepta los roles definidos en lib/roles.js.
app.patch('/admin/users/:id/role', requireAdmin, async (req, res) => {
  const userId = String(req.params.id || '');
  const role   = String(req.body?.role || '');
  if (!UUID_RE.test(userId)) return res.status(400).json({ error: 'Usuario no válido' });
  if (!ROLE_IDS.has(role))   return res.status(400).json({ error: 'Rol no válido' });
  if (userId === req.user.id && role !== 'admin') {
    return res.status(400).json({ error: 'No puedes quitarte a ti mismo el acceso de administrador.' });
  }
  try {
    const rows = await sbPatch('profiles', `id=eq.${userId}`, { role }, { returnRows: true });
    if (!rows || !rows.length) return res.status(404).json({ error: 'No se encontró el usuario' });
    console.log(`👤 Rol de ${userId} cambiado a "${role}" por ${req.user.email}`);
    res.json({ id: userId, role });
  } catch (e) {
    console.error('Error cambiando rol:', e.message);
    res.status(500).json({ error: 'No se pudo cambiar el rol' });
  }
});

// ── PATCH /admin/update-product/:id (admin) ──────────────────────────

app.patch('/admin/update-product/:id', requireAdmin, async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Producto no válido' });

  const fields = {};
  for (const key of EDITABLE_PRODUCT_FIELDS) {
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, key)) fields[key] = req.body[key];
  }
  if (!Object.keys(fields).length) return res.status(400).json({ error: 'No hay campos válidos para actualizar' });

  try {
    const updated = await sbPatch('products', `id=eq.${id}`, fields, { returnRows: true });
    res.json({ ok: true, product: updated?.[0] || null });
  } catch (e) {
    console.error('Error actualizando producto:', e.message);
    res.status(500).json({ error: 'No se pudo actualizar el producto' });
  }
});

// ── GET /test-email (diagnóstico, solo admin) ────────────────────────

app.get('/test-email', requireAdmin, async (req, res) => {
  const to = req.query.to || process.env.ADMIN_ORDERS_EMAIL;
  if (!to) return res.status(400).json({ error: 'Indica ?to=email@ejemplo.com' });
  if (!isEmailConfigured()) return res.status(503).json({ error: 'RESEND_API_KEY no está en .env' });

  try {
    const data = await sendEmail({
      to,
      subject: 'Test de email — Letreros Programables',
      html:    '<p>Este es un email de prueba. Si lo recibes, el sistema de correo funciona correctamente.</p>'
    });
    res.json({ ok: true, emailId: data.id });
  } catch (e) {
    console.error('❌ Test email fallido:', e.message);
    res.status(502).json({ error: 'Resend rechazó el envío: ' + e.message });
  }
});

// ── Arrancar servidor (en Vercel se exporta la app) ──────────────────

const PORT = process.env.PORT || 3000;
if (!IS_PROD) {
  app.listen(PORT, () => {
    console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
    if (!process.env.STRIPE_SECRET_KEY)     console.warn('⚠️  STRIPE_SECRET_KEY no configurada');
    if (!process.env.STRIPE_WEBHOOK_SECRET) console.warn('⚠️  STRIPE_WEBHOOK_SECRET no configurada');
    if (!hasServiceKey())                   console.warn('⚠️  SUPABASE_SERVICE_KEY no configurada');
  });
}

module.exports = app;
