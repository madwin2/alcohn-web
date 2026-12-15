# Pendientes Alcohn

Actualizado: 10/11/2026. Detalle de cada punto en `Informe_Competencia_Alcohn.md`.
Mejoras nuevas del generador, fichas y Google: ver `plan-mejoras-web-fases.md` (sección 5).

## 1. Web

### Para publicar ya
- [x] **Commit y deploy de las etapas 2, 3 y 4.** Publicado el 9/11 (commit `20941bc`), verificado en alcohnsellos.com el 10/11. Incluye:
  - Barra de cuotas y transferencia (M1, M2)
  - 72 hs y vista previa (M6)
  - Profundidad del sello (M7)
  - Preguntas frecuentes de uso y cuidado (M8)
  - Cuño en Chile (M13)
  - Garantía de por vida y políticas (M3)
  - Reseñas de Clientes en Google (M5)
  - Fichas de chocolate y colmenas (M10)
- [ ] **Después del deploy:**
  - Probar una compra real y verificar que aparezca la encuesta de Google Customer Reviews.
  - En Search Console, pedir indexación de las fichas nuevas (/sellos/para-chocolate y /sellos/para-colmenas).

### Para revisar o decidir
- [ ] **Revisar `Revision_M10_nichos.md`:** las fichas de chocolate/alfajores y colmenas (RENAPA) quedaron "para revisar".
- [ ] **Escudos de clubes y AFA en la web:** tienen el mismo riesgo de propiedad intelectual por el que no se publicaron en ML. Decidir si se quedan.
- [ ] **Tolerancia de medida (M7):** falta el dato (por ejemplo ±0,X mm) para sumarlo a la ficha técnica.
- [ ] **Merchant Center:**
  - Hay 2 productos cargados a mano ("Sello de Bronce Personalizado para Cuero" y "Sello para Madera Personalizado") con el aviso "La URL de la tienda online no coincide": revisarlos o borrarlos.
  - Los feeds de Chile, Perú, Colombia y México nunca se subieron. Hoy Google lee la web; subirlos es opcional.
- [ ] **Nicho industria / hot stamping (M10):** quedó solo evaluado, sin ficha.

### Video del sello para Instagram (empezado 11/12/2026)
Al vectorizarse el pedido, se generan dos videos 9:16 de 8 s con el sello en 3D (giro de 360°) y los logos del cliente × Alcohn:
A ("Así va a quedar el sello de…") va por WhatsApp con el aviso; B ("Nuestro sello de bronce ya está en camino") se comparte desde /pedido.
- [x] 11/12: web publicada (render `/render/video-pedido/[id]` + botón "Compartir en Instagram" en /pedido).
- [x] 11/12: plantilla `diseno_vectorizado_video` (encabezado VIDEO) creada y APROBADA por Meta.
- [x] 11/12: migración corrida en producción (cola `videos_pedido`, bucket `videos-pedido`, tope 75 min).
- [x] 11/12: generador en Hetzner (`/opt/alcohn-video-render`, pm2 `alcohn-video-render`). Tarda 23–36 min por pedido (A y B juntos; más si el bot está trabajando).
- [ ] Bot: el cambio (plantilla con video + respaldo a la de siempre si Meta la rechaza) sale con el despliegue de las 21 hs. Hasta entonces los avisos salen sin video.
- [ ] Verificar el primer aviso real con video después de las 21 hs.
- [x] 14/12: sello más grande en el video (logos y texto de abajo más bajos).
- [x] 14/12: si un pedido pasa el tope de 75 min, el aviso sale sin video pero el video se graba igual para el botón de /pedido.
- [ ] **Cola lenta:** el 14/12 entraron 6 pedidos juntos y a ~30 min cada uno casi todos salieron sin video. Opciones: grabar solo el video A antes del aviso y el B después, bajar la duración/resolución, o un servidor aparte para grabar.
- Apagar los videos sin tocar nada más: `UPDATE videos_pedido_config SET activo = false;`
- [ ] Decidir el dorso de los sellos tipo tira de menos de 10 mm de alto (hoy sin agujero ni grabado en el 3D).
- Después: mensaje al pasar a "Haciendo" con el link de seguimiento; grabación automática del mecanizado (macros de Mach + cámaras) y vista del taller en vivo.

### Seguimiento
- [ ] **Mediados de diciembre:** comparar el SEO contra la línea base del 05/11 (Search Console: clics, impresiones y posición de /sellos/para-*).

### Postergados por decisión
- [ ] **M14:** mostrar el total con DHL en Chile, Perú, Colombia y México y evaluar la promo del 50% de envío. Requiere integrar con la pasarela de pago y la app.
- [ ] **M15:** España (decidir si entrar; no existe /es/).

## 2. Mercado Libre

### Contenido
- [ ] **Videos:** ML los pide en casi todas las publicaciones y suben la calidad. Hacer 1 o 2 cortos por tipo: cuero, madera, pan, lacre, hielo, estándar y abecedario.
- [ ] **Foto real del juego de minúsculas:** hoy se usa la foto de mayúsculas en las publicaciones de minúsculas (#4180422850, #4180586604, #2276360699), y ML podría pausarlas.
- [ ] **Foto de números 0-9** para publicar el abecedario de números ($109.000 en la web).
- [ ] **Foto propia de producto por uso:** la portada genérica actual es `mail/sello-taller.jpg`. Lo ideal es un sello de pan, de lacre, de hielo, etc.

### Soldador (#2276362917)
- [ ] Ver el costo de envío real en la primera venta: ML estima $32.090 y por eso quedó a $140.000.
- [ ] Si tiene certificado de seguridad eléctrica, cargar el organismo y el número.
- [ ] Confirmar la garantía (quedó en 1 año).

### Ajustes
- [ ] **Revisar los netos cada 1–2 semanas:** ML recalcula el envío después de publicar (pasó con la base, Herradura y Cabeza de caballo).
- [ ] **#829288770** (la reactivada, 19 ventas): no tiene Mercado Envíos. Para habilitarlo hay que completar sus características.
- [ ] **Packaging (#4180706672):** cambiar "Es personalizado" a Sí.
- [ ] **Más medidas:** hielo 5x5 y otras medidas de lacre o pan si hay demanda.
- [ ] **Abecedario 2 minúsculas + 1 mayúscula ($822.600):** supera los $716.840, así que ML cobra percepción de IVA del 7% (monotributo). Decidir si se mantiene.

### Dejar como están
- #1462999803 (madera, inactiva) y #1967674534 (finalizada por ML): están cubiertas por las publicaciones nuevas.
- No publicar el Escudo Nacional ni escudos de clubes o AFA.

## 3. Ideas para evaluar

- [ ] **Regalo al año de la compra (agregada 08/12/2026):** a los 12 meses de cada pedido, mandarle al cliente un regalo. Sirve para fidelizar, pedir reseña y generar recompra o recomendación. Falta definir:
  - Qué regalo, dentro de lo que hace Alcohn. Opciones a pensar: un sello chico extra (iniciales, fecha, "hecho a mano"), un juego de lacre o tinta para su sello, un descuento o envío gratis en un segundo sello, una base o soporte para el sello.
  - Si va a todos los clientes o solo a algunos (por monto, por tipo de cliente: emprendedor vs. regalo personal).
  - Cómo se dispara: la fecha del pedido ya está en la base, así que se podría automatizar el aviso (lista mensual de "cumplen un año" o mensaje por WhatsApp/mail).
  - Relacionada: "Regalá su marca" con tarjeta de regalo (en `tareas-por-mi-cuenta.md`).
- [x] **Agente con toda la info de la empresa (armado el 09/12/2026 en la carpeta `Documents/Alcohn Agente Empresarial`, ideas con prompts en su `ideas.md`):** juntar los MD de la empresa (`14-empresa-alcohn.md`, `15-empresa-alcohn-summary.md`, `99-glosario-alcohn.md`, informes de `reportes/`, ventas y pedidos de la base) en un solo lugar para que un agente tenga contexto real y ayude a decidir marketing (ideas como la de arriba, campañas, precios). Ya se habló antes de armarlo dentro de la app; falta definir dónde vive y qué datos lee.
- [ ] **Versión de prueba de la web como agente o chat (agregada 08/12/2026):** en vez de una web tradicional, una página que conversa con la persona y le arma la web según lo que necesita: qué vende, para qué usaría el sello, en qué material, qué presupuesto tiene. Con eso le muestra las medidas, ejemplos y mockup con su logo, el precio y el botón de compra. Para pensar:
  - Ya hay una base: el bot de WhatsApp (proyecto Agente de Ventas) ya vende conversando, y la web ya tiene generador de mockup, cotizador y checkout. El chat podría usar esas mismas piezas en vez de rehacerlas.
  - Probarlo como versión aparte (por ejemplo una ruta nueva o un subdominio) con una parte del tráfico, y comparar ventas contra la web actual antes de decidir.
  - Riesgos: a mucha gente no le gusta escribir para comprar; tiene que haber siempre un atajo a "ver productos" y "comprar". También importa el SEO: la web tradicional tiene que seguir existiendo para Google y las IA.
  - Depende de la idea anterior: el agente necesita la info de la empresa para no inventar precios ni plazos.
