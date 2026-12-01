# Preguntas para el cliente (2026-11-28)

Para dejar la web coherente y legal. Anotar aquí las respuestas.

## Respuestas del cliente (llamada del 2026-12-01)

### Decidido
| Tema | Decisión |
|---|---|
| Zona de envío | Solo Europa. |
| Coste de envío | **0 € en la península** si el letrero mide **menos de 224 cm**. Fuera de la península (Canarias incluida) se cobra; importe **por definir**. |
| Gran formato | **≥ 224 cm → presupuesto aparte** (antes era ≥ 290 cm). |
| Plazo | **3-5 días**; los personalizados tardan más. |
| Pagos | Todos los medios posibles. |
| IVA | Precios de catálogo **sin IVA**; el IVA se suma en el pago. Las facturas las hace la empresa. Probar más adelante la factura automática (sin descartar). |
| Devoluciones | Personalizados: **sin devolución**. Productos en existencias: **14 días**. |
| Garantía | **3 años** para particulares, **2 años** para profesionales. |
| Tarifas | Correctas tal como están. |
| Marca | **ledparatodos**. Dominio **ledparatodos.com** (comprado, falta confirmarlo). |

### Pendiente del cliente
- Precio del envío fuera de la península (por zonas: Baleares, Canarias, Portugal, resto de Europa).
- Q8: precios y ofertas definitivos, producto 35, producto 43 y si algún letrero lleva Bluetooth.
- Si usarán Google Analytics o píxel de Meta (cambia el banner de cookies).
- Confirmar el dominio.
- Quién paga el envío de las devoluciones.
- Por email: razón social, CIF, domicilio, Registro Mercantil, email y teléfono, horario, redes, PDF de Farmacias y Vehículos, fotos, DNS y cuentas.

### Dudas que salen de las respuestas (aclarar con el cliente)
1. **¿Portugal cuenta como "península"?** Geográficamente sí. ¿Envío gratis a Portugal o se cobra?
2. **¿Qué son "224 cm"?** La web mide el gran formato **sumando las medidas** (ancho + alto). ¿224 cm es el ancho o la suma?
3. **Envío fuera de la península mientras no haya precio:** ¿lo tratamos como "presupuesto aparte" (igual que el gran formato) o no se deja comprar?
4. **Precios sin IVA:** a un particular hay que mostrarle el precio final con IVA (ley de consumidores). Propuesta: mostrar "X € + IVA" y al lado o en el carrito el total con IVA. Los profesionales pueden ver solo la base.
5. **IVA en Europa:** a particulares de otros países se les aplica el IVA de su país (régimen OSS). A empresas con NIF-IVA europeo se vende sin IVA (inversión del sujeto pasivo). Canarias va sin IVA español (IGIC en destino). Hay que confirmarlo con su gestoría.
6. **"Todos los pagos":** Stripe permite tarjeta, Apple/Google Pay, PayPal y transferencia SEPA. **Bizum no lo ofrece Stripe** (requiere TPV del banco, Redsys). ¿Bizum es imprescindible?
7. **Factura automática (prueba futura):** desde 2027 los programas de facturación deben cumplir **Verifactu**. Hay que tenerlo en cuenta si la hacemos nosotros.

### Cambios en la web que salen de esto
- [ ] Umbral de gran formato 290 → 224 cm (`server/lib/pricing.js` y `public/main.js`, según la duda 2).
- [ ] Envío por zona: 0 € en la península (< 224 cm); otras zonas "a consultar" hasta tener precios. Baleares/Canarias/Ceuta/Melilla se distinguen por código postal (07, 35, 38, 51, 52).
- [x] (2026-12-01) Países del checkout: solo UE (27), validado también en el servidor. **Ojo:** el envío sigue saliendo a 0 € para todos hasta hacer el punto anterior.
- [x] (2026-12-01) Plazo "3-5 días" en la cabecera, la portada y la ficha.
- [x] (2026-12-01) Garantía 3 años (2 profesionales) en la cabecera, portada, ficha, carrito y `products-data.js`. **Falta en Supabase:** las descripciones de los productos que dicen "2 años de garantía".
- [x] (2026-12-01) Términos: garantía 3/2 años, envíos, plazo, 14 días, personalizados sin devolución. Aviso legal: dominio ledparatodos.com. Sin tocar: el apartado de pagos (PayPal y transferencia se activarán).
- [ ] Precios sin IVA + IVA en el checkout (Stripe), con el precio final visible (duda 4).
- [ ] Activar en Stripe PayPal y transferencia (y Apple/Google Pay).
- [ ] Más adelante: prueba de factura automática.

## Versión corta para la llamada (2026-12-01)

**Envíos** (lo más confuso ahora mismo en la web)
1. ¿A dónde enviáis: solo a la península, o también a Baleares, Canarias, Portugal o el resto de Europa? (El checkout deja elegir Portugal, Francia, Italia y Alemania, pero el texto dice "España peninsular".)
2. ¿El envío es siempre gratis, o gratis a partir de 160 € y 12 € si no llega? ¿Cuesta lo mismo fuera de la península?
3. ¿Cuál es el plazo real: 24-48 h o 3-5 días? ¿Los letreros personalizados tardan más?
4. Letreros grandes (≥ 290 cm): ¿pedimos presupuesto antes de pagar, o se paga y luego se cobra el envío aparte? ¿Con qué transportista trabajáis?

**Pagos**
5. ¿Solo tarjeta, o también PayPal, transferencia o Bizum? ¿Tenéis cuenta de Stripe a nombre de la empresa?
6. ¿Los precios llevan el IVA incluido? ¿Queréis factura automática o la hacéis vosotros?

**Devoluciones** (proponer y que confirmen)
7. "Ponemos 14 días de devolución y 3 años de garantía, como marca la ley, y excluimos los letreros personalizados. ¿De acuerdo? ¿Quién paga el envío de las devoluciones?"

**Catálogo**
8. ¿Los precios y las ofertas actuales son los definitivos (incluido el producto 35, y el 43 de vehículos: ¿tiene precio o va con presupuesto?)? ¿Algún letrero se programa por Bluetooth?

**Clientes profesionales**
9. ¿Están bien las tarifas (−5 %, −10 %, −15 %, −20/25/30 %)? ¿Quién decide qué tarifa tiene cada cliente y quién de la empresa entrará al panel de administración?

**Marca y legal**
10. ¿El nombre es "ledparatodos" o "Letreros Programables", y cuál es el dominio definitivo? ¿Vais a usar Google Analytics, píxel de Meta o newsletter?

**Pedir que lo manden por email** (no hace falta preguntarlo en la llamada)
- Razón social, CIF, domicilio y datos del Registro Mercantil.
- Email y teléfono públicos, horario, email que recibe los pedidos y enlaces de redes (¿existen Facebook y YouTube?).
- PDF de Farmacias/Clínicas y Vehículos, y fotos reales de instalaciones.
- Quién gestiona el DNS del dominio y a nombre de quién irán las cuentas (Vercel, Supabase, Stripe, Resend); si pagarán Supabase Pro (~25 $/mes).

---

## 1. Datos de la empresa (aviso legal, facturas, pie)
1. Razón social exacta, CIF y domicilio social (¿sigue siendo Spain Worldex Business S.L.?).
2. Datos del Registro Mercantil (tomo, folio, hoja).
3. Nombre comercial que debe aparecer: ¿"ledparatodos", "Letreros Programables" u otro?
4. Dominio definitivo de la web (¿ledparatodos.com?).
5. Email y teléfono de contacto públicos; email que recibe los avisos de pedido.
6. Horario de atención.
7. Redes sociales reales (Instagram @ledparatodos_ confirmado; ¿Facebook y YouTube existen? URLs).

## 2. Envíos
8. ¿A qué países enviáis? ¿Solo España peninsular, o también Baleares, Canarias, Ceuta, Melilla, Portugal o resto de Europa?
9. Coste de envío por zona: ¿siempre gratis o gratis a partir de un importe (los textos legales dicen 160 €, si no 12 €)?
10. Plazo real de entrega: ¿"24-48 h" o "3-5 días"? ¿Los letreros personalizados tardan más en fabricarse?
11. Gran formato (≥ 290 cm): ¿cómo se calcula el envío? ¿Se cobra aparte después del pago o se pide presupuesto antes?
12. Transportista habitual (para el email de seguimiento).

## 3. Pagos
13. ¿Solo tarjeta, o también PayPal, transferencia o Bizum? (los textos legales mencionan PayPal y transferencia).
14. ¿Tienen ya cuenta de Stripe a nombre de la empresa? Si no, hay que crearla con sus datos fiscales y su cuenta bancaria.
15. ¿Los precios de la web incluyen IVA? ¿Necesitan factura automática o la hacen ellos?
16. ¿Venden a empresas con IVA intracomunitario o a Canarias (sin IVA)?

## 4. Devoluciones y garantía
17. Plazo de desistimiento: la ley obliga a un mínimo de **14 días** (los textos dicen 7). ¿Lo dejamos en 14 o más?
18. ¿Los letreros personalizados (texto o logo a medida) se excluyen de la devolución? (la ley lo permite si es a medida).
19. ¿Quién paga el envío de las devoluciones?
20. Garantía: ¿2 años (legalmente son 3 desde 2022 para productos nuevos)? ¿Cómo se gestiona una incidencia?

## 5. Producto y catálogo
21. Formas de programar los letreros: ¿USB, WiFi, RJ45, 4G? ¿Alguno tiene **Bluetooth**? (la portada lo dice y las fichas no).
22. Faltan los PDF de **Farmacias/Clínicas** y de **Vehículos**: ¿nos los envían?
23. Producto 43 (letrero para vehículos): ¿tiene precio o es solo bajo presupuesto?
24. Producto 35: ¿los precios 1.713,36 € (77 cm) y 726 € siguen vigentes?
25. ¿Los precios actuales del catálogo están revisados y son los definitivos?
26. ¿Qué productos están en oferta y con qué descuento?
27. Fotos reales propias de instalaciones o clientes que podamos usar (en lugar de las de banco de imágenes).

## 6. Tarifas de clientes (roles)
28. ¿Las tarifas son correctas? Colaborador −5 %, Profesional −10 %, Distribuidor −15 %, Cliente preferente −20 / −25 / −30 %.
29. ¿Quién decide qué cliente recibe cada tarifa? ¿Un profesional debe pedirlo (formulario) o lo asigna la empresa?
30. ¿Quién de la empresa tendrá acceso de administrador al panel? (emails).

## 7. Legal y privacidad
31. ¿Usarán Google Analytics, píxel de Meta u otras herramientas de medición? (cambia la política de cookies y obliga a un banner de consentimiento).
32. ¿Quieren enviar newsletter o publicidad por email? (requiere casilla de consentimiento).
33. Responsable de protección de datos y email para ejercer derechos (acceso, borrado, etc.).
34. ¿Tienen textos legales revisados por un abogado o gestoría, o usamos los actuales corregidos?

## 8. Servicios técnicos
35. ¿Quién gestiona el DNS del dominio? (hace falta añadir registros para que salgan los emails de la tienda).
36. ¿Pagarán el plan Pro de Supabase (≈ 25 $/mes) o mantenemos el gratuito con un aviso automático para que no se pause?
37. ¿La web se quedará en Vercel? ¿A nombre de quién estarán las cuentas (Vercel, Supabase, Stripe, Resend)?
