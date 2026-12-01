// ── Envío de correos con Resend y plantillas HTML ──
// Todo dato que viene del cliente o de la BD se escapa con escapeHtml().
// Las plantillas usan tablas y estilos en línea: es lo que mejor se ve en Gmail, Outlook y móviles.

const DEFAULT_FROM = 'ledparatodos <onboarding@resend.dev>';
const BRAND = 'ledparatodos';

function frontendUrl() {
  return process.env.FRONTEND_URL || 'http://localhost:3000';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Solo se aceptan enlaces http(s); cualquier otra cosa (javascript:, data:…) se descarta.
function safeHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch (e) {
    return '';
  }
}

const euros = n => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';

function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

// Devuelve { id } del correo en Resend. Las respuestas del cliente van al buzón de la empresa.
async function sendEmail({ to, subject, html }) {
  const replyTo = process.env.ADMIN_ORDERS_EMAIL;
  const res = await fetch('https://api.resend.com/emails', {
    method:  'POST',
    headers: { 'Authorization': 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || DEFAULT_FROM,
      to:   [to],
      ...(replyTo && { reply_to: replyTo }),
      subject,
      html
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || data.name || JSON.stringify(data));
  return data;
}

// Último evento de un correo en Resend: sent, delivered, bounced, complained, delivery_delayed, failed…
async function getEmailStatus(emailId) {
  const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(emailId)}`, {
    headers: { 'Authorization': 'Bearer ' + process.env.RESEND_API_KEY }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'No se pudo consultar el correo');
  return data.last_event || 'sent';
}

// ── Piezas comunes ────────────────────────────────────────────────────

const C = { text: '#14161a', muted: '#5f6670', line: '#e4e6ea', soft: '#f5f6f8', accent: '#0066ff', dark: '#111214' };
const FONT = "font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif";

function layout({ preheader, title, body }) {
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${C.soft};${FONT}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft}">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${C.line};border-radius:6px">
        <tr><td style="background:${C.dark};padding:20px 32px;border-radius:6px 6px 0 0">
          <span style="color:#ffffff;font-size:17px;font-weight:700;letter-spacing:-0.01em;${FONT}">${BRAND}</span>
        </td></tr>
        <tr><td style="padding:32px 32px 8px;${FONT}">
          <h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;font-weight:700;color:${C.text}">${escapeHtml(title)}</h1>
          ${body}
        </td></tr>
        <tr><td style="padding:24px 32px 28px;${FONT}">
          <p style="margin:0;font-size:15px;line-height:1.6;color:${C.text}">Atentamente,<br/>El equipo de ${BRAND}</p>
        </td></tr>
        <tr><td style="padding:16px 32px;border-top:1px solid ${C.line};${FONT}">
          <p style="margin:0;font-size:12px;line-height:1.6;color:${C.muted}">Ha recibido este correo porque ha realizado un pedido en ${BRAND}. Si tiene cualquier duda, responda a este mensaje indicando la referencia de su pedido.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const p = text => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${C.text}">${text}</p>`;

function button(href, label, primary = true) {
  const url = safeHttpUrl(href);
  if (!url) return '';
  const style = primary
    ? `background:${C.accent};color:#ffffff;border:1px solid ${C.accent}`
    : `background:#ffffff;color:${C.text};border:1px solid #c9ccd2`;
  return `<a href="${escapeHtml(url)}" style="display:inline-block;${style};text-decoration:none;padding:12px 22px;border-radius:4px;font-size:15px;font-weight:600;margin:0 8px 8px 0;${FONT}">${escapeHtml(label)}</a>`;
}

// Recuadro gris con pares etiqueta / valor
function infoBox(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft};border:1px solid ${C.line};border-radius:4px;margin:4px 0 24px">
    ${rows.map(([label, value]) => `<tr>
      <td style="padding:10px 16px;font-size:13px;color:${C.muted};width:42%;vertical-align:top">${escapeHtml(label)}</td>
      <td style="padding:10px 16px;font-size:15px;font-weight:600;color:${C.text}">${value}</td>
    </tr>`).join('')}
  </table>`;
}

function itemsTable(order, items) {
  const rows = items.map(i => `<tr>
      <td style="padding:12px 0;border-bottom:1px solid ${C.line};font-size:14px;line-height:1.5;color:${C.text}">
        ${escapeHtml(i.product_title)}${Number(i.quantity) > 1 ? ` <span style="color:${C.muted}">× ${escapeHtml(i.quantity)}</span>` : ''}
        ${i.variant_label ? `<br/><span style="font-size:13px;color:${C.muted}">${escapeHtml(i.variant_label)}</span>` : ''}
      </td>
      <td style="padding:12px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.text};text-align:right;white-space:nowrap;vertical-align:top">${euros(i.total_price ?? i.unit_price * i.quantity)}</td>
    </tr>`).join('');
  const line = (label, value, strong) => `<tr>
      <td style="padding:${strong ? '12px' : '6px'} 0 0;font-size:${strong ? 16 : 14}px;${strong ? 'font-weight:700;' : ''}color:${strong ? C.text : C.muted}">${label}</td>
      <td style="padding:${strong ? '12px' : '6px'} 0 0;font-size:${strong ? 16 : 14}px;${strong ? 'font-weight:700;' : ''}color:${C.text};text-align:right">${value}</td>
    </tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px">
    ${rows}
    ${line('Subtotal', euros(order.subtotal))}
    ${line('Envío', Number(order.shipping_cost) > 0 ? euros(order.shipping_cost) : 'Gratuito')}
    ${line('Total', euros(order.total), true)}
  </table>`;
}

// La dirección de envío se guarda en la primera línea de `notes` ("Dirección de envío: …")
function shippingAddress(order) {
  const m = String(order.notes || '').match(/^Dirección de envío:\s*(.+)$/m);
  return m ? m[1].trim() : '';
}

const isLargeFormat = order => /GRAN FORMATO/.test(String(order.notes || ''));

// ── Plantilla: pago confirmado (al cliente) ──────────────────────────

function orderConfirmationTemplate(order, items, orderUrl) {
  const name = order.customer_name ? ' ' + escapeHtml(order.customer_name) : '';
  const address = shippingAddress(order);
  return layout({
    preheader: `Hemos recibido el pago de su pedido ${order.order_reference}.`,
    title: 'Pago confirmado',
    body: `
      ${p(`Estimado/a${name}:`)}
      ${p(`Le confirmamos que hemos recibido correctamente el pago de su pedido. Nuestro equipo ya lo está preparando.`)}
      ${infoBox([
        ['Referencia del pedido', escapeHtml(order.order_reference)],
        ['Importe pagado', euros(order.total)],
        ...(address ? [['Dirección de envío', escapeHtml(address)]] : [])
      ])}
      ${itemsTable(order, items)}
      ${isLargeFormat(order)
        ? p('Su pedido incluye artículos de gran formato. Nos pondremos en contacto con usted para coordinar la entrega.')
        : p('Cuando su pedido salga de nuestras instalaciones, le enviaremos otro correo con la empresa de transporte y el número de seguimiento.')}
      <div style="margin:8px 0 8px">${button(orderUrl, 'Ver mi pedido')}</div>`
  });
}

// ── Plantilla: pedido enviado (al cliente) ────────────────────────────

function trackingTemplate({ customerName, orderReference, carrierName, trackingNumber, trackingUrl, directLink, orderUrl }) {
  const name = customerName ? ' ' + escapeHtml(customerName) : '';
  return layout({
    preheader: `Su pedido ${orderReference} ya está en camino con ${carrierName}.`,
    title: 'Su pedido ha sido enviado',
    body: `
      ${p(`Estimado/a${name}:`)}
      ${p(`Le informamos de que su pedido <strong>${escapeHtml(orderReference)}</strong> ha salido de nuestras instalaciones y ya está en manos de la empresa de transporte.`)}
      ${infoBox([
        ['Empresa de transporte', escapeHtml(carrierName)],
        ['Número de seguimiento', `<span style="font-family:Consolas,Menlo,monospace;letter-spacing:0.02em">${escapeHtml(trackingNumber)}</span>`]
      ])}
      <div style="margin:0 0 16px">
        ${button(trackingUrl, 'Seguir mi envío')}
        ${button(orderUrl, 'Ver mi pedido', false)}
      </div>
      ${directLink
        ? p(`<span style="font-size:13px;color:${C.muted}">La información de seguimiento puede tardar unas horas en estar disponible en la web del transportista.</span>`)
        : p(`<span style="font-size:13px;color:${C.muted}">En la web de ${escapeHtml(carrierName)}, introduzca el número de seguimiento indicado arriba. La información puede tardar unas horas en estar disponible.</span>`)}`
  });
}

// ── Plantilla: aviso de pedido pagado (a la empresa) ─────────────────

function newOrderAdminTemplate(order, items) {
  const adminUrl = `${frontendUrl()}/admin/order-detail.html?id=${encodeURIComponent(order.id)}`;
  return layout({
    preheader: `${order.order_reference} · ${euros(order.total)} · ${order.customer_name || ''}`,
    title: 'Nuevo pedido pagado',
    body: `
      ${p('Se ha confirmado el pago de un pedido nuevo. Ya puede prepararlo.')}
      ${infoBox([
        ['Referencia', escapeHtml(order.order_reference)],
        ['Total pagado', euros(order.total)],
        ['Cliente', escapeHtml(order.customer_name || '—')],
        ['Email', escapeHtml(order.customer_email || '—')],
        ['Teléfono', escapeHtml(order.customer_phone || '—')]
      ])}
      ${order.notes ? `<div style="background:${C.soft};border:1px solid ${C.line};border-radius:4px;padding:12px 16px;margin:0 0 24px;font-size:14px;line-height:1.6;color:${C.text}">${escapeHtml(order.notes).replace(/\n/g, '<br/>')}</div>` : ''}
      ${itemsTable(order, items)}
      <div style="margin:8px 0">${button(adminUrl, 'Ver pedido en el panel')}</div>`
  });
}

// ── Envíos de alto nivel ──────────────────────────────────────────────

async function sendNewOrderNotification(order, items) {
  if (!isEmailConfigured() || !process.env.ADMIN_ORDERS_EMAIL) {
    console.warn('⚠️  ADMIN_ORDERS_EMAIL o RESEND_API_KEY no configurados — no se enviará aviso a la empresa');
    return;
  }
  await sendEmail({
    to:      process.env.ADMIN_ORDERS_EMAIL,
    subject: `Nuevo pedido pagado ${order.order_reference} · ${euros(order.total)}`,
    html:    newOrderAdminTemplate(order, items)
  });
  console.log('✅ Aviso de pedido pagado enviado a la empresa (' + order.order_reference + ')');
}

async function sendOrderConfirmationToCustomer(order, items, orderUrl) {
  if (!isEmailConfigured() || !order.customer_email) return;
  await sendEmail({
    to:      order.customer_email,
    subject: `Pago confirmado · Pedido ${order.order_reference}`,
    html:    orderConfirmationTemplate(order, items, orderUrl)
  });
  console.log('✅ Confirmación de pago enviada al cliente (' + order.order_reference + ')');
}

async function sendTrackingEmail(data) {
  return sendEmail({
    to:      data.to,
    subject: `Su pedido ${data.orderReference} ha sido enviado`,
    html:    trackingTemplate(data)
  });
}

module.exports = {
  escapeHtml,
  isEmailConfigured,
  sendEmail,
  getEmailStatus,
  sendNewOrderNotification,
  sendOrderConfirmationToCustomer,
  sendTrackingEmail
};
