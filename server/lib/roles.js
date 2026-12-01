// ── Roles de usuario y tarifas ───────────────────────────────────────
// Fuente única de los roles que se pueden asignar desde el panel admin.
// `id` es el valor exacto que se guarda en la columna `profiles.role` de Supabase.
// Si se cambia un descuento aquí, hay que cambiarlo también en public/main.js (ROLE_DISCOUNTS),
// que solo se usa para mostrar los precios: el cobro siempre lo calcula el servidor.

const ROLES = [
  { id: 'customer',     label: 'Cliente',                 discount: 0,  group: 'tarifa', description: 'Cliente normal. Ve los precios de la tienda sin descuento.' },
  { id: 'colaborador',  label: 'Colaborador',             discount: 5,  group: 'tarifa', description: 'Colaboradores habituales de la empresa.' },
  { id: 'profesional',  label: 'Profesional',             discount: 10, group: 'tarifa', description: 'Instaladores, rotulistas y otros profesionales del sector.' },
  { id: 'distribuidor', label: 'Distribuidor',            discount: 15, group: 'tarifa', description: 'Empresas que revenden los productos.' },
  { id: 'cliente20',    label: 'Cliente preferente',      discount: 20, group: 'tarifa', description: 'Tarifa especial negociada con el cliente.' },
  { id: 'cliente25',    label: 'Cliente preferente',      discount: 25, group: 'tarifa', description: 'Tarifa especial negociada con el cliente.' },
  { id: 'cliente30',    label: 'Cliente preferente',      discount: 30, group: 'tarifa', description: 'Tarifa especial negociada con el cliente.' },
  { id: 'admin',        label: 'Administrador',           discount: 0,  group: 'acceso', description: 'Acceso completo a este panel: pedidos, productos, clientes y envíos.' }
];

const ROLE_DISCOUNTS = Object.fromEntries(ROLES.filter(r => r.discount > 0).map(r => [r.id, r.discount]));
const ROLE_IDS = new Set(ROLES.map(r => r.id));

module.exports = { ROLES, ROLE_DISCOUNTS, ROLE_IDS };
