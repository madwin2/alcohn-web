# Seguimiento de plataformas — 26/11/2026

Comparación contra la auditoría del 11/11 (`docs/auditoria-plataformas-2026-11-11.md`).
Períodos: **antes** = 29/10–11/11 · **después** = 12/11–25/11 (Search Console: 30/10–11/11 vs 12/11–24/11, por el retraso de datos).

Revisado: GA4 (propiedad Alcohn Sellos), Search Console, Merchant Center, Meta Events Manager (dataset Alcohn Web Sale) y la tabla `ordenes` de Supabase.
No revisado: Google Ads (el conector tiene el token vencido; las campañas estaban pausadas).

## Resumen

| | Antes | Después | |
|---|---|---|---|
| GA4 sesiones | 1.875 | 2.477 | +32 % |
| GA4 usuarios | 1.470 | 2.266 | +54 % |
| GA4 % de sesiones con interacción | 46,0 % | 55,0 % | mejor |
| GA4 compras (`purchase`) | 0 | 9 · $1.135.075 | ✅ ahora mide |
| GA4 `mockup_generado` | 6 | 134 | ✅ ahora mide |
| GA4 `click_whatsapp` | 5 | 45 | ✅ ahora mide |
| GA4 tráfico "Unassigned" | 215 sesiones | 5 | ✅ resuelto |
| Ventas web pagadas (Supabase) | 12 (9 transf. + 3 tarjeta) · $1,15 M | 12 (5 transf. + 6 tarjeta + 1 internacional) · $1,28 M + USD 219 | estable |
| Pagos con tarjeta (Openpay) aprobados | 3 | 6 | ✅ mejoró |
| Openpay "pendiente" | 8 | 4 | mejoró |
| Search Console clics | 115 | 131 | +14 % |
| Search Console impresiones | 3.230 | 4.010 | +24 % |
| Search Console CTR / posición | 3,6 % / 6,6 | 3,3 % / 6,9 | igual |
| Merchant Center productos | 46 | 54 (52 aprobados, 2 disp. limitada, 0 rechazados) | mejor |
| Merchant Center clics (28 días) | — | 326 (+39,9 %) | mejor |
| Meta: compras en Alcohn Web Sale | 0 desde ~1/11 | 29 en 28 días, última hace 1 día | ✅ resuelto |

## ✅ Lo que se arregló y funciona

1. **GA4 mide compras.** 9 compras en 14 días por $1.135.075. Contra Supabase (~12 ventas web pagadas en el mismo período) GA4 capta ~75 %. Es razonable: algunas compras se pagan días después de la visita o sin cookie de GA4.
2. **GA4 mide mockups y clics a WhatsApp** (etiquetas GTM v9/v10).
3. **"Unassigned" bajó de 215 a 5 sesiones**: el tráfico ahora se atribuye bien a su canal.
4. **Meta recibe compras en el dataset web** (Comprar: 29 eventos, activo). La campaña web ya puede usar compras.
5. **`__missing_event` de Meta**: sin actividad hace 19 días, ya no se dispara.
6. **Openpay**: se duplicaron los pagos con tarjeta aprobados (3 → 6) y bajaron los pendientes.

## 🔴 Pendientes importantes

### A. GA4: `click_whatsapp` y `mockup_generado` no eran eventos clave
En Administrar → Eventos solo figuraban como clave `purchase`, `close_convert_lead` y `qualify_lead`. Los eventos clave del período = 9 (solo compras).
- ✅ **Resuelto 26/11:** marcados como eventos clave en GA4. Cuentan desde hoy en adelante (no es retroactivo).

### B. Meta: la campaña sigue optimizando a "Iniciar pago"
"Iniciar pago" es el único evento usado por un conjunto de anuncios (278 eventos). "Comprar" (29) no lo usa ninguno. Ahora que las compras llegan, conviene evaluar optimizar a Comprar. Con ~29 compras/mes queda por debajo de las ~50/semana que Meta recomienda para salir de aprendizaje. Una alternativa es una conversión personalizada o "Agregar al carrito" como paso intermedio.
- Calidad de coincidencia de **Comprar: 5,4/10** (la más baja). Meta avisa de **baja cobertura de `fbc`** en la API de conversiones: guardar `_fbc`/`fbclid` en la orden (como ya se hace con el id de GA4) y mandarlo desde el servidor.
  - ✅ **Resuelto 27/11:**
    - La web guarda el `fbclid` del anuncio en la cookie `_fbc` al entrar (`src/lib/analytics/metaClickId.ts`).
    - Al crear la orden, guarda en `notas_web` `meta_fbc`, `meta_fbp`, `meta_ip` y `meta_ua` (`src/lib/analytics/metaRequestIds.ts`). No guarda nada si la persona rechazó las cookies de marketing (criterio opt-out del sitio).
    - `meta-conversion` v29 los manda en el Purchase web (`fbc`, `fbp`, `client_ip_address`, `client_user_agent`) y agrega `external_id` (id del cliente hasheado) en todas las compras. El evento de CTWA no cambia.
    - Probado con un evento de prueba de Meta: recibido en Alcohn Web Sale. `_debug.user_data_keys` del log muestra qué datos viajaron.
    - Falta ver en unos días que suba la calidad de coincidencia de "Comprar" en Events Manager.

### C. Tráfico pago con baja conversión
Paid Social trae el 75 % de las sesiones (1.853) con 20 s de interacción media y 0,27 % de compra. Organic Social convierte 1,17 % y Organic Search 0,58 %, con 1+ minuto de interacción. Es lo que más mueve las ventas: revisar público/creativos o la página de destino del tráfico de Instagram.

### C.1 Recorrido pago vs. orgánico (eventos propios, `web_analytics_events`, 30/10–27/11)

| Grupo | Entra a | Sesiones | Se van sin tocar nada | Llegan a subir el logo | Ven la muestra | Llegan al checkout |
|---|---|---|---|---|---|---|
| Anuncios Meta (`utm_medium=paid`) | `/buy` (100 %) | 4.089 | 64 % | 6,5 % | 5,0 % | 0,39 % (16) |
| IG/FB sin pago | `/` home | 322 | 28 % | 15,5 % | 14,6 % | **4,97 % (16)** |
| IG/FB sin pago | `/buy` | 80 | 1 % | 7,5 % | 7,5 % | 0 % |
| Google/Bing | varias | 316 | — | — | — | ~1,6 % |

- Con 12 veces menos visitas, el tráfico orgánico que entra al home llega al checkout la misma cantidad de veces que todo el tráfico pago. El orgánico que entra directo a `/buy` se comporta como el pago, lo que apunta a la página de entrada y no solo al tipo de público (con la salvedad de que es una muestra chica, 80 sesiones).
- El 64 % del tráfico pago ve la primera pantalla del generador ("elegí material") y se va sin tocar nada.
- Por origen del anuncio: Instagram, 3.158 sesiones y 16 checkouts. Facebook, 818 y 1. Audience Network, 113 y 0, con 85 % de rebote.
- Propuesta: un test A/B en Meta con el mismo anuncio, una mitad a `/buy` y la otra al home o a la página del uso (`/sellos/para-…`), midiendo checkout y compra. Mientras tanto, sacar Audience Network.

## 🟠 Sin cambios desde el 11/11

- **Merchant Center, feed**: `google-merchant-products.tsv` sigue con 1 producto, subido el 11/06, y marcado "Requiere actualización". 51 de 54 productos los sigue infiriendo Google. `/feeds/google-merchant-products.tsv` da 404 en la web, así que todavía no existe la fuente programada.
- **Merchant Center**: calidad de tienda MX/AR/CL con "Faltan señales"; sin seguimiento de eventos clave (vincular GA4); sin promociones; canales de atención sin validar; "varias cuentas de Google Ads vinculadas" (las 2 canceladas siguen).
- **Search Console, "Error de redirección" (7)**: la validación sigue en "No iniciada". Apretar *Validar corrección*.
- **Soft 404 en diseños estándar**: `/sellos/estandar/madera-nudos` sigue respondiendo **200**. Falta `notFound()` en `src/app/sellos/estandar/[slug]`.
- **Escudos de clubes en el feed**: sin revisar cambios.

## 🟡 SEO: tendencia

- Las impresiones suben (+24 %) y la posición se mantiene cerca de 7. Los clics de marca bajaron un poco (alcohn sellos 15 → 8), pero aparecen clics en genéricas que antes tenían 0: "sellos para cuero personalizados", "cuños personalizados", "sellos para pan", "sello caliente para pan", "sello de hamburguesas".
- "Duplicada sin canónica" bajó de 4 a 1. Indexadas: 117. Sin indexar: 84 (29 son redirecciones, que es normal).
- "AI Assistant" en GA4: 25 sesiones (antes 19), con 1,5 min de interacción.

## ✅ Correcciones del 26/11 (noche)

- **Feed por URL pública:** `/feeds/google-merchant-products.tsv` y `-cl/-pe/-co/-mx.tsv` se generan desde los datos de la web (`src/lib/merchantFeed.ts`, ruta `src/app/feeds/[file]/route.ts`). Probado en local: responde 200, y un nombre inexistente da 404. Commit `2411fae`, publicado el 26/11: en producción responde 200 con 21 productos y sin escudos.
- **Escudos fuera del feed:** se excluye la colección `futbol` (Boca, River, Independiente, Racing, Central, Newell's, AFA). El feed AR queda con 21 productos. En la web siguen a la venta.
- **Feed AR subido a mano a Merchant Center** (fuente `google-merchant-products.tsv`): pasó de 1 a 22 productos (21 nuevos + 1 viejo que Merchant vence en 3 días).
- **Soft 404:** `/sellos/estandar/<inexistente>` ahora devuelve 404 (`notFound()` en el layout). Probado en local con user-agent de Googlebot: `madera-nudos` da 404 y `mate` da 200. Entra en el mismo commit.
- **Search Console:** se inició la validación de "Error de redirección" (7 URLs). Antes verifiqué que las 7 redirigen en un salto a una página 200.
- **Merchant Center:**
  - Desvinculadas las cuentas de Google Ads canceladas 983-698-7507 y 750-141-1778. Queda solo 413-654-6460.
  - GA4 quedó vinculado con Merchant Center, con etiquetado automático.
  - Atención al cliente cargada: `https://www.alcohnsellos.com/contacto`, el email y el WhatsApp de la web, con chat en directo.
- **No se cargó** el umbral de envío gratis: Merchant pide un monto y la regla real es por cantidad (3 sellos).

### Para después del push
1. Hacer push (deploy) y comprobar que `https://www.alcohnsellos.com/feeds/google-merchant-products.tsv` responde con 21 productos.
2. ✅ 27/11: creada la fuente **"Feed web AR (URL diaria)"** (Archivo por URL, Argentina, etiqueta AR, todos los días a las 0:00), que lee `https://www.alcohnsellos.com/feeds/google-merchant-products.tsv`. Se borró la fuente manual `google-merchant-products.tsv` y la nueva quedó a cargo de los 21 productos. Faltan crear las fuentes CL/PE/CO/MX.
3. En Search Console, validar la corrección de los soft 404 / 404 una vez publicado.
4. Borrar los 2 productos "Añadidos en Merchant Center" (cuero y madera, con la URL que no coincide): el feed ya los cubre (`sello-para-cuero`, `sello-para-madera`).
5. Los escudos siguen apareciendo como "encontrados por Google" (rastreo de la web). Para sacarlos del todo, excluir esas URLs del rastreo de Merchant o agregar una regla de exclusión.
6. Hay una integración **Nuvemshop** vinculada a Merchant Center ("Gestión de los datos de producto"). Si ya no se usa, desvincularla.

## Notas
- Los conectores de GA4 y Google Ads de Claude tienen el token vencido: hay que reautorizarlos para consultarlos sin el navegador.
- En Chrome, GA4/Search Console abren con la cuenta fundascorteza; los datos están en `authuser=1` (alcohn.cnc).
