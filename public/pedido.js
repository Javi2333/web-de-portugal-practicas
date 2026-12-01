/* ===================================================================
   pedido.js — "Ver mi pedido" (pedido.html?ref=LPT-…&t=…)
   Se llega desde el botón de los correos. El enlace lleva una firma
   que el servidor comprueba: no hace falta iniciar sesión.
=================================================================== */
'use strict';

(function () {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const ref = params.get('ref') || '';
  const token = params.get('t') || '';

  const eur = n => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';
  const date = s => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

  function showError(msg) {
    $('poLoading').hidden = true;
    $('poError').textContent = msg;
    $('poError').hidden = false;
  }

  if (!ref || !token) {
    showError('Este enlace no es válido. Ábrelo desde el botón "Ver mi pedido" del correo que te enviamos.');
    return;
  }

  fetch(`${API_BASE}/api/order-status?ref=${encodeURIComponent(ref)}&t=${encodeURIComponent(token)}`)
    .then(r => r.json().then(data => ({ ok: r.ok, data })))
    .then(({ ok, data }) => ok ? render(data) : showError(data.error || 'No se pudo cargar el pedido.'))
    .catch(() => showError('No se pudo cargar el pedido. Comprueba tu conexión e inténtalo de nuevo.'));

  // Pedido pagado → enviado → entregado
  const STEPS = [
    { key: 'paid',      label: 'Pago confirmado', hint: 'Estamos preparando tu pedido' },
    { key: 'shipped',   label: 'Enviado',         hint: 'En manos del transportista' },
    { key: 'delivered', label: 'Entregado',       hint: '' }
  ];
  const REACHED = { processing: 1, shipped: 2, delivered: 3 };

  function statusText(o) {
    switch (o.status) {
      case 'pending':    return 'Aún no hemos recibido la confirmación del pago de este pedido.';
      case 'processing': return o.large_format
        ? 'Hemos recibido el pago y estamos preparando tu pedido. Te contactaremos para coordinar la entrega del gran formato.'
        : 'Hemos recibido el pago y estamos preparando tu pedido. Te enviaremos un correo con el número de seguimiento cuando salga.';
      case 'shipped':    return 'Tu pedido ya está en camino.';
      case 'delivered':  return 'Tu pedido ha sido entregado. ¡Gracias por tu compra!';
      case 'cancelled':  return 'Este pedido está cancelado. Si tienes dudas, contacta con nosotros.';
      default:           return '';
    }
  }

  function render(o) {
    document.title = `Pedido ${o.reference} | ledparatodos`;
    $('poTitle').textContent = 'Pedido ' + o.reference;
    $('poDate').textContent = 'Realizado el ' + date(o.created_at);
    $('poStatusText').textContent = statusText(o);

    // Pasos
    const reached = REACHED[o.status] || 0;
    if (reached) {
      $('poSteps').innerHTML = STEPS.map((s, i) => {
        const state = i < reached ? 'is-done' : (i === reached ? 'is-next' : '');
        const current = i === reached - 1 ? ' aria-current="step"' : '';
        return `<li class="po-step ${state}"${current}>
          <span class="po-step-dot" aria-hidden="true"></span>
          <span class="po-step-label">${s.label}${i === reached - 1 && s.hint ? `<small>${s.hint}</small>` : ''}</span>
        </li>`;
      }).join('');
    } else {
      $('poSteps').hidden = true;
    }

    // Seguimiento
    const sh = o.shipment;
    if (sh && sh.tracking_number && ['shipped', 'delivered'].includes(o.status)) {
      const url = /^https?:\/\//.test(sh.tracking_url || '') ? sh.tracking_url : '';
      $('poShip').innerHTML = `
        <dl class="po-ship-data">
          <div><dt>Transportista</dt><dd>${escHtml(sh.carrier || '—')}</dd></div>
          <div><dt>Nº de seguimiento</dt><dd class="po-mono">${escHtml(sh.tracking_number)}</dd></div>
          ${sh.shipped_at ? `<div><dt>Fecha de envío</dt><dd>${date(sh.shipped_at)}</dd></div>` : ''}
        </dl>
        ${url ? `<a class="hm-btn hm-btn--primary" href="${escHtml(url)}" target="_blank" rel="noopener noreferrer">Seguir mi envío</a>` : ''}`;
      $('poShip').hidden = false;
    }

    // Productos y totales
    $('poItems').innerHTML = (o.items || []).map(i => `
      <li>
        <span class="po-item-name">${escHtml(i.product_title)}${i.quantity > 1 ? ` <span class="po-qty">× ${i.quantity}</span>` : ''}
          ${i.variant_label ? `<small>${escHtml(i.variant_label)}</small>` : ''}</span>
        <span class="po-item-price">${eur(i.total_price)}</span>
      </li>`).join('');
    $('poTotals').innerHTML = `
      <div><dt>Subtotal</dt><dd>${eur(o.subtotal)}</dd></div>
      <div><dt>Envío</dt><dd>${Number(o.shipping_cost) > 0 ? eur(o.shipping_cost) : 'Gratuito'}</dd></div>
      <div class="po-total"><dt>Total</dt><dd>${eur(o.total)}</dd></div>`;

    $('poAddress').textContent = [o.customer_name, o.address].filter(Boolean).join('\n') || '—';
    $('poContact').href = 'contacto.html?pedido=' + encodeURIComponent(o.reference);

    $('poLoading').hidden = true;
    $('poContent').hidden = false;
  }
})();
