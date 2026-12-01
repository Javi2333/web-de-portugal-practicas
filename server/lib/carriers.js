// ── Transportistas y enlaces de seguimiento ──────────────────────────
// `track(n)` devuelve la página del transportista con el número ya puesto.
// `direct: false` → la página no admite el número en el enlace: el email pide al cliente
// que lo introduzca a mano (se muestra bien visible).
// Los enlaces marcados con "por probar" se comprobarán con un número real.

const enc = encodeURIComponent;

const CARRIERS = [
  // España
  { id: 'correos',        name: 'Correos',         country: 'es', direct: true,  track: n => `https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=${enc(n)}` }, // por probar
  { id: 'correos-express', name: 'Correos Express', country: 'es', direct: true, track: n => `https://s.correosexpress.com/SeguimientoSinCP/search?n=${enc(n)}` },                          // por probar
  { id: 'seur',           name: 'SEUR',            country: 'es', direct: true,  track: n => `https://www.seur.com/livetracking/?segOnlineIdentificador=${enc(n)}&segOnlineIdioma=es` },      // por probar
  { id: 'mrw',            name: 'MRW',             country: 'es', direct: false, track: () => 'https://www.mrw.es/seguimiento_envios/' },
  { id: 'gls-es',         name: 'GLS',             country: 'es', direct: true,  track: n => `https://gls-group.com/ES/es/seguimiento-envio?match=${enc(n)}` },                            // por probar
  { id: 'nacex',          name: 'Nacex',           country: 'es', direct: false, track: () => 'https://www.nacex.es/' },
  { id: 'dpd-es',         name: 'DPD',             country: 'es', direct: true,  track: n => `https://tracking.dpd.de/status/es_ES/parcel/${enc(n)}` },                                     // por probar
  // Portugal
  { id: 'ctt',            name: 'CTT',             country: 'pt', direct: true,  track: n => `https://www.ctt.pt/feapl_2/app/open/objectSearch/objectSearch.jspx?objects=${enc(n)}` },      // por probar
  { id: 'ctt-expresso',   name: 'CTT Expresso',    country: 'pt', direct: true,  track: n => `https://www.ctt.pt/feapl_2/app/open/objectSearch/objectSearch.jspx?objects=${enc(n)}` },      // por probar
  { id: 'dpd-pt',         name: 'DPD Portugal',    country: 'pt', direct: true,  track: n => `https://tracking.dpd.de/status/pt_PT/parcel/${enc(n)}` },                                     // por probar
  { id: 'gls-pt',         name: 'GLS Portugal',    country: 'pt', direct: true,  track: n => `https://gls-group.com/PT/pt/seguir-envio?match=${enc(n)}` },                                   // por probar
  { id: 'nacex-pt',       name: 'Nacex Portugal',  country: 'pt', direct: false, track: () => 'https://www.nacex.pt/' },
  // Internacional
  { id: 'dhl',            name: 'DHL',             country: 'int', direct: true, track: n => `https://www.dhl.com/es-es/home/tracking.html?tracking-id=${enc(n)}&submit=1` },
  { id: 'ups',            name: 'UPS',             country: 'int', direct: true, track: n => `https://www.ups.com/track?loc=es_ES&tracknum=${enc(n)}` },
  { id: 'fedex',          name: 'FedEx / TNT',     country: 'int', direct: true, track: n => `https://www.fedex.com/fedextrack/?trknbr=${enc(n)}` }
];

// Transportista no listado: buscador universal (detecta el transportista por el número).
const OTHER = { id: 'otro', direct: true, track: n => `https://t.17track.net/es#nums=${enc(n)}` }; // por probar

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// Acepta el id del desplegable o un nombre escrito a mano ("correos", "Seur"…).
function resolveCarrier(idOrName) {
  const key = norm(idOrName);
  const found = CARRIERS.find(c => norm(c.id) === key || norm(c.name) === key);
  return found || { ...OTHER, name: String(idOrName || '').trim().slice(0, 60) };
}

// Lista para el desplegable del panel (sin las funciones)
function carrierOptions() {
  return CARRIERS.map(({ id, name, country }) => ({ id, name, country }));
}

module.exports = { resolveCarrier, carrierOptions };
