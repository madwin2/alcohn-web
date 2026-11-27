# Abecedarios: qué hay hoy en Google y cómo aparecer — 27/11/2026

Etapa de análisis: **no se tocó la web.** Las mejoras quedan anotadas al final (M18–M30).

Fuentes:
- Google Argentina (google.com.ar, sin sesión, 27/11): "abecedario de bronce para cuero" leída completa en pantalla, más un rastreo automático de otras 7 búsquedas. Google cortó el rastreo con un captcha a mitad de camino: esas otras búsquedas valen como orientación, no como posición exacta.
- GA4 "Alcohn Sellos Web", últimos 90 días.
- Páginas de Hanko, Distylo y GR Máquinas (leídas el 27/11).
- Código de la web y feed de Merchant Center en producción.
- Search Console y Merchant Center (cuenta de Alcohn, últimos 90 días, 26/08–25/11).

### Línea base de Search Console (90 días)

| Filtro | Clics | Impresiones | Posición media |
|---|---:|---:|---:|
| Todas las búsquedas que muestran `/abecedarios` | 18 | 340 | 7,2 |
| └ de esas, "alcohn" (búsquedas de marca) | 0 | 21 | — |
| Búsquedas que contienen "abeced" (todo el sitio) | **0** | **7** | 35,4 |
| Búsquedas que contienen "letra" (todo el sitio) | **0** | **4** | 26 |

Las pocas búsquedas genéricas que aparecen son de a 1 impresión: "sellos abecedario", "abecedario personalizado", "letras de bronce", "letras en bronce", y otras de otra intención ("abecedarios para imprimir", "punto cruz", "letras parisina"). **En la práctica, Google no muestra la página para ninguna búsqueda de abecedarios.** Los 18 clics y la posición 7 vienen de búsquedas de marca o de consultas que Google anonimiza.

### Merchant Center

Los dos productos están **aprobados**, pero con el precio equivocado y **0 clics**:
- "Abecedario de bronce completo A-Z y 0-9": $85.000
- "Abecedario de números en bronce 0-9": $35.000

Que esté aprobado hoy no garantiza nada: el precio no coincide con la página, y Google puede rechazarlo cuando lo detecte. Además, si alguien hace clic esperando $85.000, encuentra $517.500.

Nivel de evidencia de cada recomendación: **A** documentación oficial de Google · **B** estudio o experimento · **C** observación o hipótesis razonable a validar.

---

## 1. Resumen

1. **La página `/abecedarios` de la web no aparece en la primera página de Google** para ninguna búsqueda de abecedarios que probamos. En 90 días recibió **12 visitas desde Google** y ninguna venta.
2. Lo que sí aparece de Alcohn es la **publicación de Mercado Libre** (primer resultado orgánico, a $320.700), **un reel de Instagram de hace 4 años** y un pin de Pinterest.
3. Quien gana hoy es **Hanko**: aparece 2.º con precio y estrellas en el resultado, sale en el carrusel de productos y **la respuesta de IA de Google lo cita como fuente**.
4. **Alcohn tiene el abecedario de bronce más barato del mercado** y más opciones (8 tamaños, 5 tipografías, caja, mango y muestra en cuero), pero ni Google ni el cliente lo ven.
5. Hay un **error en el feed de Google Shopping**: publica el abecedario completo a **$85.000**, cuando cuesta **$450.000 / $517.500**. Merchant lo tiene aprobado, pero con 0 clics. Google puede rechazarlo en cuanto detecte que el precio no coincide.
6. **Search Console lo confirma:** en 90 días, las búsquedas que contienen "abecedario" mostraron el sitio **7 veces**, con **0 clics**.

---

## 2. Qué muestra Google hoy

### "abecedario de bronce para cuero" (leída completa en pantalla)

| Orden | Bloque | Qué aparece | ¿Alcohn? |
|---:|---|---|---|
| 1 | Anuncios | Temu, AliExpress ("letras del alfabeto de latón"), Mercado Libre, Casa Natalia | — |
| 2 | Orgánico 1 | Listado de Mercado Libre "Sellos de bronce para cuero": el primer producto es *"Abecedario De Bronce Letras Mayusculas Para Cuero Y Madera $320.700"* | ✅ **Es la publicación de Alcohn en ML** |
| 3 | **Respuesta de IA de Google** | Define el abecedario de bronce ("set de letras en relieve invertido… presión, golpe, calor o hot stamping"). **Fuente citada: Hanko Sellos** y 3 más | ❌ |
| 4 | Orgánico 2 | **Hanko**: "Sellos de Letras A-Z de Bronce para Cuero", con **precio ARS 299.500 y disponibilidad en el resultado** | ❌ |
| 5 | Imágenes | Instagram (Edal Perú, Distylo), TikTok, Mercado Libre, Hanko | ❌ |
| 6 | **Carrusel de productos** | Hanko $299.500, Distylo 8 mm $360.000, kits importados de ML ($9.999–$58.911), eBay, y un **sello 3x3 de Alcohn** (de ML, no el abecedario) | ⚠️ solo un sello |
| 7 | Videos | TikTok de **Edal Grabados (Perú)**, reels de **Distylo** | ❌ |
| 8 | Orgánico | Instagram de Distylo, **Distylo "Abecedario 7 mm"** (agotado), Zizou Mates (letras para mates) | ❌ |
| 9 | Orgánico | **Reel de Alcohn en Instagram**: "Abecedario de bronce para estampar madera y cuero", 480 me gusta, **de hace 4 años** | ✅ (Instagram) |
| 10 | Orgánico | **Pinterest**: un pin con el título viejo "Abecedario de bronce completo A-Z \| Alcohn Argentina" | ✅ (Pinterest) |
| — | **alcohnsellos.com/abecedarios** | **No aparece** | ❌ |

### Otras búsquedas (rastreo automático, orientativo)

| Búsqueda | Quién domina | Web de Alcohn en top 20 |
|---|---|---|
| abecedario de bronce | Etsy (dijes), tiendas de mates (letras para mates), Distylo 7 mm (11.º) | No |
| letras de bronce para marcar cuero | Instagram, Mercado Libre, AliExpress. Alcohn aparece con su Instagram y con la ficha "Sello de bronce para cuero y PU" | Solo fichas de sellos, no `/abecedarios` |
| abecedario para hot stamping | YouTube, AliExpress, GR Máquinas, Facebook | No |
| letras para marcar cuero | Casi todo Mercado Libre: kits importados de acero de $16.000–$60.000 | No |
| juego de letras de bronce | Letras decorativas, letras para mates y lápidas | No |
| abecedario para marcar madera | Letras **de** madera (decoración), otra intención | No |

**Lectura:**
- Hay tres intenciones mezcladas bajo la palabra "abecedario":
  1. **La de Alcohn**: herramienta para marcar cuero y madera con calor o presión.
  2. **Kits importados de acero para marcar a golpe**, muy baratos en ML.
  3. **Letras decorativas** (dijes, mates, carteles).

  La web tiene que dejarle claro a Google que es la primera. Hoy el H1 dice "para marcar **textos variables**", que nadie busca.
- Google premia lo que tiene **precio, foto y producto identificable** (Hanko, ML, carrusel) y **video corto** (TikTok e Instagram). La página de Alcohn no tiene datos de producto para Google, ni video, ni una foto por variante.

---

## 3. Competencia directa (bronce, Argentina)

| | **Alcohn** | **Hanko** | **Distylo** |
|---|---|---|---|
| Producto comparable | Juego A–Z mayúsculas + soporte | Letras A–Z 1x1 cm + base | Abecedario 8 mm, 27 mayúsculas + guía 9 cm |
| Precio transferencia | **$237.000** (3–6 mm) · $245.000 (7–10 mm) | $269.550 | $288.150 |
| Precio lista / tarjeta | $272.550 | $299.500 | $339.000 |
| Completo (mayúsc. + minúsc. + números) | $450.000 / $517.500 | No ofrece | No ofrece (sí mayúsc. + vocales/consonantes extra) |
| Tamaños | **8 (3 a 10 mm)** | 1 (≈10 mm) | 3 (7, 8 y 10 mm), **7 y 10 mm agotados** |
| Tipografías | 5 (Arial, Verdana, Times, Georgia, Courier) | No informa | 2 a 5 según tamaño |
| Incluye | Letras, soporte, **caja, mango, muestra en cuero, guía** | Letras, base, mango "si se solicita" | Letras, guía; mango aparte |
| Profundidad | 3 mm (según la web; **verificar**) | 1,5–2 mm | No informa |
| Plazo | 10–14 días hábiles | No informa | No informa |
| FAQ, guía de tamaños, reseñas, video | No | No | No (botón de video sin video) |
| Datos de producto para Google (precio en el resultado) | **No** | **Sí** | Sí |

**Conclusión:** en abecedarios Alcohn es **más barato, tiene más tamaños y tipografías, e incluye más cosas** que los dos competidores serios. Es lo contrario de los sellos personalizados, donde es el más caro. Ninguno tiene una página buena: ni FAQ, ni guía de tamaños, ni reseñas, ni video. **El primero que publique esa página completa tiene el lugar libre.**

Los kits importados de acero de Mercado Libre ($16.000–$60.000) son otro producto: punzones de acero para marcar a golpe, con letra genérica y sin calor. Hay que explicar la diferencia en la página, porque el cliente los ve juntos en el carrusel.

En Latinoamérica, **Edal Grabados (Perú)** publica abecedarios de 5, 7 y 9 mm con 9 tipografías y aparece en Google Argentina con videos de TikTok. Es el modelo de contenido a mirar.

---

## 4. Diagnóstico de la página `/abecedarios`

| Punto | Estado | Comentario |
|---|---|---|
| Responde 200, canonical, en el sitemap, hreflang AR/CL/PE/CO/MX | ✅ | La base técnica está bien |
| Texto en el HTML inicial | ✅ 989 palabras | Pero es genérico: casi no habla de tamaños, tipografías ni usos |
| Title | ⚠️ "Abecedarios de bronce personalizados \| Letras y números CNC \| Alcohn" (68 car.) | Largo, y "personalizados" y "CNC" no son cómo se busca |
| H1 | ❌ "Abecedario de bronce para marcar textos variables" | Debería decir **cuero y madera** |
| Datos de producto (Product/Offer) | ❌ Falta | Por eso no sale precio en el resultado, como en Hanko. Ya estaba anotado en la auditoría de mayo |
| Imagen para compartir (OG) | ❌ Imagen genérica del sitio | |
| Fotos | ❌ Una sola foto (`abecedario.webp`) para todo | No hay fotos de minúsculas, números, tipografías ni marcas en cuero |
| Video | ❌ Pendiente (`videoSrc` vacío en el código) | Google muestra un bloque de videos para esta búsqueda |
| FAQ | ❌ No hay | |
| Una URL por producto | ❌ Todo en `/abecedarios`. Las URLs viejas `/productos/abecedario-bronce-*` redirigen ahí | El feed manda 2 productos a la misma URL |
| Enlaces internos con el texto "abecedario de bronce" | ⚠️ Pocos | Hay que revisar desde home, `/productos`, `/sellos/para-cuero` y las guías |
| **Feed de Merchant Center** | ❌ **Completo a $85.000** (real: $450.000 / $517.500). Números a $35.000 | Precio que no coincide con la página: motivo de rechazo en Merchant |
| Visitas desde Google (90 días) | 12 orgánicas, 4 desde asistentes de IA, 0 compras | |

---

## 5. Plan para aparecer

En orden de impacto. Ninguna práctica garantiza una posición: esto es lo que Google documenta que usa, más lo que hoy ponen los que ganan.

### Etapa 1 — Arreglos (rápidos, sin contenido nuevo)

1. **Corregir el precio del abecedario en el feed de Merchant** para que coincida con la página. Separar los productos reales con su precio y foto: mayúsculas A–Z, minúsculas, números 0–9 y completo. **(A)** Google exige que el precio del feed coincida con la página. Sin esto, la web no entra al carrusel de productos, que es donde están Hanko y Distylo.
2. **Agregar datos de producto (Product + Offer)** a la página, con el precio real "desde" y la disponibilidad. Solo lo que se ve en la página: ni reseñas ni estrellas inventadas. **(A)** Es lo que hace que Hanko muestre precio en el resultado.
3. **Title y H1 con las palabras con que se busca.** Por ejemplo:
   - Title: *"Abecedario de bronce para cuero y madera | Alcohn"*
   - H1: *"Abecedario de bronce para marcar cuero y madera"*
   - Sacar "textos variables" del H1 y dejarlo en el texto.

   **(A)** title y encabezados descriptivos · **(C)** la frase exacta, a validar con Search Console.
4. **Imagen OG propia** y **nombres y textos alternativos de imagen** que describan lo que se ve. **(A)**

### Etapa 2 — Contenido que nadie más tiene (lo que define el ranking)

5. **Fotos reales por variante.** Mayúsculas, minúsculas y números sueltos, y armados en el soporte. Una foto de cada tipografía marcada en cuero, la misma palabra en las 5. **(A)** Google Imágenes es un bloque grande de esta búsqueda. **(C)** Es lo que más ayuda a decidir.
6. **Tabla "qué tamaño elegir"**: cuántas letras entran en el soporte en cada tamaño (3 a 10 mm) y para qué sirve cada uno (billetera, cinturón, etiqueta, caja de madera). `TODO:` datos reales del taller.
7. **Preguntas frecuentes visibles**, con respuestas cortas y verificables:
   - ¿Calor o presión? ¿Sirve para prensa de hot stamping?
   - ¿Qué temperatura y cuánto tiempo?
   - ¿Funciona en cuero vegetal, cromo, PU o ecocuero?
   - ¿Cuántas letras entran en el soporte?
   - ¿Se pueden pedir letras sueltas o repetidas (ñ, tildes)?
   - ¿En qué se diferencia de los kits de acero de $20.000?
   - ¿Cuánto tarda (10–14 días)?

   **(A)** contenido útil y propio · **(C)** las respuestas cortas son las que más se citan en las respuestas de IA.
8. **Video corto del abecedario en uso** (armar la palabra, calentar, marcar), en la página y también en Instagram, TikTok y YouTube Shorts. **(A)** Google muestra un bloque de videos en esta búsqueda, hoy ocupado por Edal y Distylo. **(C)** El reel de Alcohn de hace 4 años sigue apareciendo: uno nuevo tiene lugar.
9. **Una guía: "Cómo marcar nombres y fechas en cuero con un abecedario de bronce"**, paso a paso con fotos del taller, enlazada a `/abecedarios` y enlazada desde ella. Apunta a la respuesta de IA de Google, que hoy cita a Hanko. **(C)**
10. **Enlaces internos** con el texto "abecedario de bronce" desde la home, `/productos`, `/sellos/para-cuero`, `/sellos/para-madera`, la guía y los artículos de uso. **(A)**

### Etapa 3 — Autoridad y reseñas

11. **Reseñas de producto reales**: pedirlas a quienes compraron abecedarios (Reseñas de Clientes de Google o un feed de reseñas en Merchant). Nada inventado ni incentivado. **(A)**
12. **Mercado Libre y Pinterest**: ya aparecen arriba. Actualizar la foto de minúsculas en ML (pendiente desde el 09/11) y crear 5–10 pines con fotos reales que lleven a `/abecedarios`. **(C)**
13. **Menciones fuera de la web**: talleres y marroquineros que usen el abecedario y lo muestren o etiqueten. Es lo que más pesa para que una IA recomiende una marca. **(C)**

### Latinoamérica

14. Las páginas `/mx`, `/co`, `/cl` y `/pe/abecedarios` ya existen. Hay que sumar las palabras de cada país (por ejemplo "alfabeto de latón", "letras para estampar en caliente", "cuños de letras" en Chile) en el texto, sin crear una página por cada variante. Validar primero los términos con datos reales (Keyword Planner o Search Console por país). **(C)**

---

## 6. Qué falta medir (antes de ejecutar)

- ✅ Search Console y Merchant Center: ver la línea base al principio. Se compara contra esos números.
- **Volumen de búsqueda** de cada variante en Keyword Planner. No se inventaron volúmenes en este informe.
- **Profundidad real de grabado** de las letras (la web dice 3 mm; Hanko publica 1,5–2 mm). Si es real, es un dato a favor para mostrar.

Revisar los resultados en 6–8 semanas después de cada etapa: posición y clics en Search Console, presencia en el carrusel de productos y visitas orgánicas a `/abecedarios` en GA4.

---

## 7. Mejoras anotadas (pendientes, sin aplicar)

| # | Mejora | Evidencia | Dónde |
|---|---|---|---|
| M18 | Corregir el precio del abecedario en el feed ($85.000 → precio real) | A | `src/lib/merchantFeed.ts` (usa `productPriceFrom` de `products.ts`, con precios viejos) |
| M19 | Separar el feed en productos reales (mayúsculas, minúsculas, números, completo) con su precio y foto | A | Feed + fotos |
| M20 | Datos de producto Product/Offer en `/abecedarios` | A | `src/app/abecedarios/page.tsx` y `[market]` |
| M21 | Title y H1 con "abecedario de bronce para cuero y madera" | A/C | `src/app/abecedarios/page.tsx` |
| M22 | Imagen OG propia; nombres y textos alternativos de imágenes | A | idem |
| M23 | Fotos reales: minúsculas, números, cada tipografía marcada en cuero | A/C | `public/images/abecedario/` |
| M24 | Tabla de tamaños: letras que entran en el soporte y uso recomendado | C | Página |
| M25 | Preguntas frecuentes del abecedario | A/C | Página + `src/data/faq.ts` |
| M26 | Video del abecedario en uso (página + redes) | A/C | `VideoShowcasePanel` (`videoSrc` pendiente) |
| M27 | Guía "cómo marcar nombres y fechas en cuero con abecedario" | C | Nueva guía |
| M28 | Enlaces internos con el texto "abecedario de bronce" | A | Home, `/productos`, fichas de cuero y madera |
| M29 | Reseñas de producto de compradores de abecedarios | A | Merchant / Reseñas de Clientes de Google |
| M30 | Revisar `products.ts`: precios "desde" viejos de abecedarios ($85.000 / $35.000) que no coinciden con el configurador | A | `src/data/products.ts` |

### Avance 27/11 (en local, sin publicar)

Datos del taller: profundidad de grabado de 3 mm y soporte con 9 cm útiles.

- ✅ **M18, M19, M30 — precios.** Fuente única en `getAbecedarioJuegos()` (`src/lib/abecedarioConfigurator.ts`).
  - Feed AR: completo $517.500, mayúsculas $272.550 y números $125.350 (precio con tarjeta, letras de 3 a 6 mm; es lo que muestra la tabla de la página). Minúsculas queda afuera hasta tener una foto propia.
  - Feeds CL, PE, CO y MX con la misma conversión que la página. Sus ids cambian (`{país}-prod-abecedario-completo/-mayusculas/-numeros`); los viejos `-bronce-` salen del feed.
  - `/productos` y las páginas de cada país mostraban el abecedario "desde $35.000". Ahora muestran "desde $73.600", lo mismo que el configurador.
- ✅ **M20 — datos de producto.** Product con rango de precios ($73.600 a $595.700, o el equivalente en la moneda de cada país) y sus características. También las preguntas frecuentes en datos estructurados.
- ✅ **M21 — title y H1.** Title: "Abecedario de bronce para cuero y madera | Alcohn". H1: "Abecedario de bronce para marcar cuero y madera". Nueva descripción para Google. También en las páginas de cada país.
- ✅ **M22 — imagen para compartir.** `abecedario-de-bronce-og.jpg` (1200x630, recorte de la foto actual).
- ✅ **M24 — sección nueva en la página**, en el HTML del servidor:
  - tabla de precios por juego y tamaño;
  - tabla de tamaños con las letras que entran en los 9 cm del soporte;
  - muestra de las 5 tipografías.

  ⚠️ **Las cantidades por línea son una estimación** con el ancho medio de las mayúsculas en Arial (≈0,95 del alto). **Hay que confirmarlas con un soporte real antes de publicar.** El factor está en `ANCHO_MEDIO_MAYUSCULA_SOBRE_ALTO`.
- ✅ **M25 — 10 preguntas frecuentes**, solo con datos confirmados (`src/data/abecedarioFaq.ts`).
- ✅ **M28 — enlaces internos.** Las fichas de cuero y madera enlazan a `/abecedarios` con el texto "abecedario de bronce". Las especificaciones suman alto de letra, tipografías y soporte.
- ⏳ **M23 — fotos reales.** Falta una foto real de cada juego y de cada tipografía marcada en cuero. **La foto actual parece un render: las letras están al derecho, cuando en un sello real van espejadas.**
- ⏳ **M26** (video), **M27** (guía con fotos del taller) y **M29** (reseñas reales) necesitan material de ustedes.
