# Generador de muestras: hielo, cáscara de fruta, cerámica y pan

Fecha: 11/11/2026 · Estado: **primera versión programada** (ver sección 10)

Objetivo: que el cliente que elige hielo, fruta, cerámica o pan vea **su logo marcado en ese material, de forma tan real que parezca una foto de un trabajo hecho**. Hoy esos materiales se muestran como madera o cuero (`mapWizardMaterialToMockup` en `src/lib/mockupGenerator.ts`).

---

## 1. Por qué no alcanza con lo que hay hoy

El generador actual (cuero y madera) hace esto:
1. Toma una foto de textura **plana** que ocupa todo el cuadro (`cuero.jpg`, `madera.jpg`).
2. Pone el logo centrado, siempre al ~63 % del ancho, sin importar la medida del sello.
3. Aplica un efecto (quemado o bajorrelieve) con una luz fija desde arriba a la izquierda.
4. Le suma perspectiva, desenfoque y viñeta "de cámara" a toda la imagen.

Para cuero y madera funciona porque son superficies planas y grandes. Para los materiales nuevos no:

| Problema | Por qué importa |
|---|---|
| Hielo, fruta y pan son **objetos**, no superficies infinitas. | El logo tiene que quedar **dentro** del cubo, la naranja o el pan, con fondo alrededor. |
| Son **curvos** (naranja, pan, base de un bowl). | Un sello plano apoyado sobre algo curvo marca fuerte en el centro y menos en los bordes. Si el logo queda parejo, se nota falso. |
| El **tamaño real** importa. | Un sello de 6 cm en una naranja se ve ridículo; uno de 2 cm en un pan se pierde. El logo tiene que dibujarse a escala real. |
| La **luz** tiene que coincidir con la foto. | Si la foto está iluminada desde la derecha y el relieve desde la izquierda, el ojo lo detecta enseguida. |
| Cada material **reacciona distinto**. | El hielo se derrite (brillo, transparencia), el pan y la fruta se tuestan (color), la arcilla se hunde y levanta un borde. |

---

## 2. Cómo lo voy a hacer: "escenas calibradas" + simulación del marcado

### 2.1 Escenas en lugar de texturas
Cada material tiene 1 o 2 **escenas**: una foto real (de ustedes) del objeto sin marcar, más un archivo de datos que preparo yo:

```
public/mockup-scenes/pan-brioche-45/
  foto.jpg            ← foto original, sin marca
  escena.json         ← datos de la escena (abajo)
  superficie.png      ← mapa de alturas del objeto (domo del pan, esfera de la naranja…)
  zona.png            ← dónde se puede marcar (máscara del objeto)
  semillas.png        ← (solo pan con sésamo) dónde hay semillas
```

`escena.json` guarda:
- **Escala**: cuántos píxeles son 1 mm (se toma de la medida típica del objeto: cubo de bar ~5 cm, pan ~10 cm). Así el logo se dibuja **del tamaño real del sello**.
- **Centro de marcado** y **orientación** (en una foto a 45° el logo se inclina con el objeto).
- **Forma de la superficie**: plana, domo (pan), esfera (naranja), cilindro (vaso), con su radio en mm.
- **Luz**: de qué lado viene y qué tan alta está (se calibra con la foto marcada de verdad).
- **Foco**: cuánto desenfoque tiene la foto en esa zona, y el grano/ruido de la cámara, para que el logo no se vea "más nítido" que el resto.

Estos mapas se preparan **una sola vez** por escena (script `scripts/mockup-scene-prepare.mjs`). En el momento de generar la muestra solo se leen, así que la muestra sigue tardando 1–2 segundos.

### 2.2 Simulación del marcado (común a los 4 materiales)
Para cada muestra:

1. **Logo → máscara** (se reutiliza lo actual: `prepareLogoForStamp`, `buildMockupMaskFromRgba`).
2. **Escala real**: el logo se dibuja con la medida elegida (en el paso de Vista previa todavía no hay medida, así que se usa la recomendada para ese material, ver sección 4).
3. **Contacto del sello**: el sello es plano y el objeto es curvo. Calculo cuánto se hunde el sello en cada punto según la curvatura y la "blandura" del material:
   - Naranja de 7 cm con sello de 3 cm: los bordes del logo quedan ~3 mm más arriba que el centro → se marcan más suave o se cortan. Eso pasa en la realidad y es lo que hace creíble la muestra.
   - Pan (blando): se aplasta, el contacto es más parejo pero el borde del logo pierde fuerza.
   - Hielo y cerámica cruda planos: contacto completo.
4. **Mapa de profundidad del marcado**: a partir del contacto, armo el relieve del hundimiento. El perfil del borde cambia por material: redondeado (hielo derretido, pan), nítido (arcilla), suave (cáscara).
5. **Luz**: con el relieve calculo sombras y brillos usando **la luz de esa escena** (hoy la luz es fija).
6. **Respuesta del material** (cambia el color, el brillo o la transparencia, ver sección 3).
7. **Proyección**: el logo se "pega" a la superficie curva y a la perspectiva de la foto (en el pan a 45° el logo se achica arriba y se curva en los bordes).
8. **Micro-detalle**: el efecto se modula con la textura propia de la foto: poros de la naranja, miga y grietas del pan, escarcha del hielo, marcas de torno de la arcilla. Así el marcado "toma" la superficie y no queda como un sticker.
9. **Igualar la foto**: mismo desenfoque y mismo grano que la zona de la foto. **No** se agregan viñeta ni perspectiva artificial (la foto ya es real).
10. **Recorte final** con la máscara del objeto: nada se dibuja fuera del cubo, la naranja o el pan.

### 2.3 Lo que no voy a usar
**Generar la muestra con IA de imágenes** (como `api/mockups/generate-ai`). Se ve linda, pero **cambia el logo** (letras deformadas, detalles inventados), y para un sello eso es lo peor que puede pasar: el cliente aprueba algo que no es su sello. Todo lo de arriba es cálculo sobre fotos reales: el logo que se ve es exactamente el que se fabrica.

---

## 3. Cada material en detalle

### 3.1 Hielo (transparente de bar)
**Qué se muestra:** cubo grande de **hielo transparente de bar**.

**Cómo se ve de verdad:** el bronce caliente derrite el hielo. El logo queda **hundido, liso y más transparente** que el resto del cubo (la escarcha desaparece donde tocó el sello). En los bordes del hueco hay **brillos blancos** finos y a veces gotitas de agua. No hay ningún cambio de color.

**Efecto:**
- Hundimiento de bordes muy redondeados (el agua derretida suaviza todo).
- Dentro del hueco: se quita la escarcha (menos blanco, más contraste) y se **refracta** el fondo: la imagen de abajo se desplaza un poco según la pendiente del hueco, como una lupa.
- Brillos especulares fuertes en los bordes, según la luz de la escena.
- Película de agua: un brillo suave extra en el hueco y 2 o 3 gotitas cerca de los bordes (con posición fija por logo, no al azar en cada muestra).
- Detalles muy finos (menos de ~0,8 mm) se "funden": en la realidad tampoco se ven.

**Riesgo principal:** que se vea como un logo "pintado de blanco". Por eso necesito sí o sí una foto de un cubo marcado de verdad para calibrar.

### 3.2 Cáscara de fruta (pedazo de piel de cítrico cortado)
**Qué se marca:** un **pedazo de piel de cítrico cortado** (naranja, limón), como el que se usa de decoración en tragos. No la fruta entera.

**Cómo se ve de verdad:** el sello caliente tuesta la cáscara: marca **marrón caramelo a casi negro**, con el interior del trazo más oscuro en los bordes. El aceite de la cáscara deja la zona **brillante**. Los **poros** de la cáscara siguen visibles dentro de la marca. Hundimiento leve. En los bordes del pedazo se ve el blanco (albedo) del corte.

**Efecto:**
- Contacto sobre una superficie **levemente curva** (el pedazo de piel se arquea un poco), así que los extremos de un logo largo marcan apenas más suave.
- El logo nunca se sale del pedazo de piel.
- Rampa de color: naranja/amarillo → caramelo → marrón oscuro, según la intensidad del contacto. Los trazos finos quedan más claros (transmiten menos calor), los anchos más oscuros.
- Poros: los hoyitos de la cáscara quedan un poco más claros (el sello no los alcanza).
- Brillo de aceite: un poco más de especular en la marca.
- Hundimiento de 0,3–0,5 mm con borde suave.

### 3.3 Cerámica (pieza ya horneada: el resultado final)
**Qué se muestra:** la pieza **ya horneada**, que es lo que el cliente termina teniendo. El sello se aplicó en crudo, así que la marca es un **hundimiento**, no una quemadura.

**Cómo se ve de verdad:** hundimiento **nítido** con bordes apenas suavizados por la cocción y un reborde muy leve alrededor. Sombra dentro de los trazos. Si la pieza está **esmaltada**, el esmalte se acumula en el hueco: el logo se ve **más oscuro o más intenso** que el resto y en los bordes el esmalte se adelgaza y aclara (el efecto típico de "esmalte que rompe en los relieves"). Si es **sin esmaltar**, el logo es solo relieve y sombra.

**Efecto:**
- Relieve hundido con bordes nítidos, sombra interna (oclusión) y reborde leve.
- Variante esmaltada: el hueco toma el color del esmalte más concentrado (más oscuro) y los bordes se aclaran. Brillo del esmalte encima.
- Las marcas de torno y la textura de la foto atraviesan el logo (se respetan, no se borran).
- Contacto sobre superficie plana o levemente curva (base de bowl/taza, plato).

### 3.4 Pan de hamburguesa
**Cómo se ve de verdad** (la foto real "BULLGUER" del sitio lo muestra bien): marca **marrón muy oscuro, casi negra**, pareja en el centro, con un borde tostado más claro. La corteza brillante del brioche sigue brillando alrededor. El pan se hunde un poco y el logo **sigue la curva del domo**. Las grietas de la corteza atraviesan la marca.

**Efecto:**
- Proyección sobre domo (el pan a 45° es la escena principal).
- Contacto: el pan se aplasta, así que el centro marca parejo y los extremos de un logo grande pierden intensidad.
- Rampa de color tostado (dorado → marrón → casi negro) con un halo tostado de 1–2 mm alrededor del trazo.
- Hundimiento suave (0,5–1 mm) con sombra leve.
- **Sésamo**: las semillas quedan **por encima** del logo; las que están dentro de la marca se tuestan un poco (no desaparecen).
- Las grietas y la textura de la corteza modulan la marca.

---

## 4. Medidas por material

En el paso **Vista previa** todavía no se eligió la medida, así que se usa la recomendada. En el paso **Medida**, la muestra se vuelve a generar con la medida elegida para que el cliente vea si queda grande o chico sobre el objeto.

| Material | Objeto de la escena | Medida por defecto de la muestra | Medida máxima razonable |
|---|---|---|---|
| Hielo | Cubo de ~5–6 cm | 3,5–4 cm | ~5 cm (según el cubo) |
| Fruta | Naranja/limón de ~7 cm | 2,5 cm | ~3,5 cm (más grande no marca los bordes) |
| Cerámica | Base de bowl / placa | 2–3 cm | Sin límite fuerte |
| Pan | Pan de ~10 cm | 5–6 cm | ~8 cm |

Estas medidas las ajusto con ustedes; también sirven para limitar los tamaños que se ofrecen en la ficha (plan general, sección 4 paso 5).

Si el logo tiene detalles muy finos para ese material (hielo y pan sobre todo), se muestra un aviso honesto: *"En hielo los detalles muy finos se marcan menos. Te recomendamos la medida mediana."*

---

## 5. Calibración (cómo me aseguro de que sea realista)

No hace falta que Alcohn haga pruebas de marcado. La referencia de "cómo se ve de verdad" sale de:
- Las fotos reales de trabajos que ya están en la web (pan "BULLGUER", piezas de cerámica, etc.).
- Fotos de referencia públicas de cada material marcado (solo para mirar y ajustar, no se usan en la web).

Proceso:
1. Genero la muestra con 6 logos típicos: texto fino, texto grueso, logo circular, logo con mucho detalle, una sola letra, logo muy horizontal.
2. Armo una hoja de comparación (`scripts/mockup-calibrate.mjs`) con las muestras al lado de las referencias.
3. **Un material se publica solo cuando ustedes aprueban esa hoja.** Hasta entonces sigue mostrándose como hoy.

## 6. Cambios en el código

| Archivo | Cambio |
|---|---|
| `src/lib/mockupRender.ts` | `MockupMaterial` suma `'hielo' \| 'fruta' \| 'ceramica' \| 'pan'`. Nueva función `renderSceneMockup(logo, escena, medidaMm)` para los materiales con escena. Cuero y madera siguen igual. |
| `src/lib/mockupScenes/` (nuevo) | Carga de escenas, contacto, proyección sobre superficie, luz, igualación de foco y grano. |
| `src/lib/mockupMaterials/` (nuevo) | Un archivo por material: `hielo.ts`, `fruta.ts`, `ceramica.ts`, `pan.ts` con su efecto. |
| `src/lib/mockupGenerator.ts` | `mapWizardMaterialToMockup` usa el **uso** (`para-hielo`, `para-pan`, `para-fruta`, `para-ceramica`), no `alimentos`. |
| `src/app/api/mockups/generate/route.ts` | Recibe `uso` y `medida` (opcional). |
| `src/components/BuyWizard.tsx` | `resolveMockupGeneration` deja de mandar estos usos a madera/cuero; se regenera la muestra al cambiar la medida; miniatura del carrito correcta (`wizardCartImageUrl`). |
| `scripts/mockup-scene-prepare.mjs` (nuevo) | Prepara mapas de cada escena a partir de la foto y de los datos que marco. |
| `scripts/mockup-calibrate.mjs` (nuevo) | Hoja de comparación real vs. generado. |
| `scripts/test-mockup-ts.mjs` | Casos de prueba por material. |

Presupuesto de tiempo por muestra: ≤ 2 s en el servidor, igual que hoy.

---

## 7. Orden de trabajo

1. **Base de escenas** (carga, escala real, contacto, proyección, luz, igualar foco). Se prueba con cerámica. *Puedo arrancar esto con las fotos que ya hay en el sitio, sin esperar las nuevas.*
2. **Cerámica** → calibración → aprobación → publicar.
3. **Pan** → calibración → aprobación → publicar.
4. **Fruta** → ídem.
5. **Hielo** (el más difícil por la transparencia) → ídem.

Cada material, una vez que llegan sus fotos: 2–4 días hasta la hoja de comparación.

---

## 8. Imágenes: prompts para ChatGPT (versión 3: la marca es la protagonista)

**Regla principal:** la foto es para ver **la marca**, no el producto. La superficie donde va el logo es la protagonista; el negocio (bar, hamburguesería, taller) solo da contexto en los bordes de la foto.

En todos los prompts:
- Cámara **cenital o casi cenital**, de frente a la superficie que se marca (nunca de costado).
- La superficie a marcar ocupa **la mitad o más de la foto**, centrada, lisa, limpia y en foco.
- El contexto del negocio aparece **solo en los bordes**, cortado y desenfocado.
- Foto de celular en un local real, sin producción de estudio. Sin texto, sin logos, sin manos. Horizontal 3:2.

**Aprobada:** base de bowl en el taller (`public/mockup-scenes/ceramica-base-bowl.webp`).

### Hielo – vaso visto desde arriba
```
Foto cenital, tomada con celular directamente desde arriba, de un vaso old fashioned sobre la barra de madera gastada de un bar de coctelería de Buenos Aires. Adentro hay un negroni y un único cubo grande de hielo transparente de bar, con la cara superior plana, seca y paralela a la cámara, apenas por encima del líquido. La cara superior del cubo es la protagonista: está en el centro exacto de la foto, ocupa cerca de la mitad del alto de la imagen, se ve completa, cristalina, limpia y perfectamente enfocada. El borde del vaso rodea el cubo; alrededor solo se ve un poco de la barra de madera y, cortados en los bordes de la foto, un posavasos y un jigger. Luz cálida y real del bar. Foto real de bar, nada de estudio, de publicidad ni de render. Sin texto, sin logos, sin marcas en el hielo. Formato horizontal 3:2.
```

### Piel de cítrico – tabla de barra desde arriba
```
Foto cenital, tomada con celular directamente desde arriba, sobre una tabla de madera de barra gastada y con marcas de cuchillo, en un bar de coctelería de Buenos Aires. En el centro hay una tira ancha de piel de naranja recién sacada con pelador, con la cara exterior hacia arriba, plana: forma ovalada irregular, bordes desparejos con un poco de blanco, poros visibles y brillo del aceite. La piel es la protagonista: está en el centro de la foto, ocupa más de la mitad del ancho de la imagen, se ve completa y perfectamente enfocada. En los bordes de la foto, cortados: media naranja, la punta de un pelador y la base de un vaso. Luz real y cálida del bar. Foto real de trabajo detrás de la barra, nada de estudio. Sin texto, sin logos. Formato horizontal 3:2.
```

### Pan de hamburguesa – hamburguesa desde arriba
```
Foto cenital, tomada con celular directamente desde arriba, de una hamburguesa recién servida en una hamburguesería de barrio en Argentina. Se ve la tapa del pan de papa casero desde arriba: redonda, dorada, mate con apenas brillo, con algunas grietas finas solo cerca del borde y sin semillas. La tapa del pan es la protagonista: está en el centro de la foto, ocupa cerca de dos tercios del alto de la imagen, se ve completa, limpia y perfectamente enfocada. Por debajo del borde del pan asoman un poco de cheddar fundido y panceta. Alrededor, el papel manteca arrugado sobre una bandeja de metal y, cortadas en un borde de la foto, unas papas fritas. Luz natural de ventana del local. Comida real y casera, nada de publicidad de cadena ni producto plástico. Sin texto, sin logos, sin marcas en el pan. Formato horizontal 3:2.
```
Variante con sésamo: cambiar "sin semillas" por "con semillas de sésamo repartidas, no muy densas".

### Cerámica – taza, franja sin esmaltar de frente
```
Foto de primer plano, tomada con celular de frente y a la misma altura, de una taza de cerámica gres hecha a torno, ya horneada, en el taller de una ceramista argentina. La taza está esmaltada arriba (verde oliva con chorreaduras) y abajo sin esmaltar, con la arcilla horneada color arena tostado y marcas de torno. La franja de arcilla sin esmaltar es la protagonista: está en el centro de la foto, mirando de frente a la cámara, ocupa más de la mitad del ancho de la imagen, limpia y perfectamente enfocada. El borde superior de la taza y el asa quedan cortados o en los bordes de la foto. Atrás, muy desenfocado, el taller. Luz natural de ventana. Foto real de taller, nada de estudio. Sin texto, sin logos, sin sellos. Formato horizontal 3:2.
```

### Si ChatGPT no respeta el encuadre
- *"Misma imagen, pero tomada directamente desde arriba"*.
- *"Más cerca: que [la cara del hielo / la piel / la tapa del pan / la franja de arcilla] ocupe más de la mitad de la foto"*.
- *"Más real, como una foto de celular, menos producida"*.

## 9. Decisiones tomadas

- **Cerámica:** se muestra la pieza **ya horneada** (resultado final). Si es esmaltada, el esmalte se oscurece en el hueco del logo.
- **Fruta:** **pedazo de piel de cítrico cortado**, no la fruta entera.
- **Hielo:** **transparente de bar**.

## 10. Estado (11/11/2026)

Programado y probado en local (sin publicar, sin commit):
- Escenas en `public/mockup-scenes/`: pan cenital, hielo en negroni cenital, piel de naranja, base de bowl y franja de taza.
- Motor: `src/lib/mockupScenes/` (`scenes.ts` medidas de cada foto, `render.ts` escala real + curvatura + contacto + igualar foco/grano, `materials.ts` efecto por material, `raster.ts` utilidades).
- `mockupGenerator.ts` y `/api/mockups/generate` eligen la escena por uso (`para-hielo`, `para-pan`, `para-fruta`, `para-ceramica`). Cuero y madera no cambian.
- Generador (`BuyWizard.tsx`): manda el uso y si la medida es solo de referencia; deja de mostrar el aviso de "textura de referencia" para estos materiales; miniatura del carrito con la foto del material.
- Hoja de prueba: `npx tsx scripts/mockup-calibrate.ts <carpeta>`. Cada muestra tarda ~0,2–0,5 s.

Pendiente:
- Foto del pan: el papel tiene impresa una "M" (parece la marca de otro local). Regenerar con papel manteca liso.
- Regenerar la muestra al elegir la medida en el paso Medida (hoy se genera una vez, con la medida recomendada).
- Cerámica: se usa la base del bowl (logo centrado en el disco, en perspectiva, con zoom). La taza queda como escena alternativa.
- Aprobación de Alcohn de la hoja de prueba antes de publicar.
- Pan y piel usan texturas reales de quemado (`public/mockup-scenes/texturas/`) mezcladas con la foto.
- Lacre: escena `lacre-sobre.webp` (uso `para-lacre`). El logo queda en relieve hacia afuera, con reflejos de cera.

## 11. Actualización (12/11/2026): madera y cuero por escena, quemados más reales

- **Madera y cuero** pasan al motor de escenas con texturas nuevas: `madera-natural.webp` + `texturas/madera-quemada.webp`, `cuero-natural.webp` + `texturas/cuero-presionado.webp`. Efectos `applyMadera` (quemado con borde deshilachado por la veta, aro tostado, fibras claras) y `applyCuero` (bajorrelieve con fondo prensado, paredes y sombra por luz). Cuerina y cartón siguen con el generador anterior.
- **Pan y piel de naranja**: borde del trazo más negro, micro relieve con brillos dentro de la marca (corteza ampollada, poros), aro tostado más ancho. La piel usa un logo más grande (54 mm).
- Muestras con el logo de Tucci y comparación con las de IA: `muestras-prueba/tucci-v2/`.
- Para repetir: `npx tsx scripts/mockup-muestras.ts <logo> <carpeta>`.
- 12/11: cuero con bisel suave y luz irregular; pan, cerámica y madera con irregularidad mínima y forma del objeto. Probado contra `/api/mockups/generate` del servidor local con todos los materiales (OK). El recorrido completo del generador en el navegador no se probó (el paso de contacto guarda datos reales). `next.config.js` incluye las fotos de `public/mockup-scenes` en la función. Sin commit.

## 12. Medida en un producto (13/11/2026)

En el paso **Medida** del generador aparece "Así queda en un producto": el logo a la medida elegida sobre la foto de un objeto entero. El cliente elige el objeto con un botón; la posición se acomoda sola (esquina → centrado abajo → centro, según cuánto ocupa el sello) y el encuadre se acerca cuando el sello es chico. Si no entra, avisa.

- Datos de cada objeto: `src/lib/mockupScenes/products.ts` (tamaño real en mm, dónde está en la foto, margen, reglas de posición).
- Motor: `src/lib/mockupScenes/productRender.ts`. API: `POST /api/mockups/product` `{ logo, size, objeto }`.
- Pantalla: `src/components/buy/WizardProductPreview.tsx`, usada en `BuyWizard.tsx` (paso Medida). Deja listas las otras medidas para que el cambio sea instantáneo.
- Hoja de prueba: `npx tsx scripts/mockup-productos.ts <logo> <carpeta>`.
- **Fotos reales cargadas (13/11)** en `public/mockup-scenes/productos/`: madera (tabla de picada, tabla de asado, caja de vino) y cuero (billetera, etiqueta de jean, cinturón, llavero, etiqueta colgante, cartera, sobre). Cada una tiene su escala (`pxPerMm`) y su zona marcable (`area`), que evita costuras, ojal, hebilla, manijas y solapa. La tabla de picada se muestra sin el cuchillo (tiene una marca impresa).

### Prompts para las fotos de producto

Reglas para todas: foto **cenital** (desde arriba, sin perspectiva), el objeto **entero** y centrado ocupando cerca del 80 % del ancho, apoyado plano, **sin marcas, logos ni texto**, fondo liso y claro, luz suave y pareja desde arriba a la izquierda, sin manos ni otros objetos encima. Horizontal 3:2, la mayor resolución posible.

**Tabla de asado (madera, 40 × 25 cm)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de una tabla de asado de madera maciza de 40 por 25 centímetros, rectangular con las esquinas apenas redondeadas, sin canaleta ni mango, con la veta a lo largo. La tabla está entera dentro de la foto, centrada, y ocupa cerca del 80 % del ancho de la imagen. Superficie lisa, limpia y sin ninguna marca, grabado, logo ni texto. Apoyada sobre una mesada de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos, sin comida ni objetos encima. Formato horizontal 3:2.
```

**Tabla de picada (madera, 28 × 18 cm)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de una tabla de picada de madera clara de 28 por 18 centímetros, con esquinas bien redondeadas y sin mango. La tabla está entera dentro de la foto, centrada, y ocupa cerca del 80 % del ancho de la imagen. Superficie lisa, limpia y sin ninguna marca, grabado, logo ni texto. Apoyada sobre una mesada de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos, sin comida ni objetos encima. Formato horizontal 3:2.
```

**Caja de vino (madera, tapa de 35 × 11 cm)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de una caja de madera de pino para una botella de vino, cerrada, vista desde arriba: se ve la tapa lisa de 35 por 11 centímetros, con la veta a lo largo. La caja está entera dentro de la foto, centrada y horizontal, y ocupa cerca del 80 % del ancho de la imagen. Tapa lisa, limpia y sin ninguna marca, grabado, logo ni texto. Apoyada sobre una mesa de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos ni objetos encima. Formato horizontal 3:2.
```

**Billetera (cuero, 11 × 9 cm cerrada)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de una billetera de cuero vacuno color suela, cerrada, de 11 por 9 centímetros, con costura fina a lo largo del borde. La billetera está entera dentro de la foto, centrada, y ocupa cerca del 60 % del ancho de la imagen. Cuero liso de grano fino, limpio y sin ninguna marca, relieve, logo ni texto. Apoyada plana sobre una mesa de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos ni objetos encima. Formato horizontal 3:2.
```

**Cartera (cuero, frente de 30 × 22 cm)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de una cartera sobre de cuero vacuno color suela apoyada plana, de 30 por 22 centímetros, de frente liso, sin herrajes, cierres ni correas a la vista, con costura fina en el borde. La cartera está entera dentro de la foto, centrada, y ocupa cerca del 75 % del ancho de la imagen. Cuero liso de grano fino, limpio y sin ninguna marca, relieve, logo ni texto. Apoyada sobre una mesa de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos ni objetos encima. Formato horizontal 3:2.
```

**Cinturón (cuero, tramo de 26 × 3,8 cm)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de la punta de un cinturón de cuero vacuno color suela de 3,8 centímetros de ancho, estirado y horizontal: se ven unos 26 centímetros de largo, sin la hebilla, con la punta redondeada a la derecha. El tramo de cinturón está centrado y ocupa cerca del 85 % del ancho de la imagen. Cuero liso, limpio y sin ninguna marca, relieve, logo, agujeros ni texto. Apoyado sobre una mesa de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos ni objetos encima. Formato horizontal 3:2.
```

**Llavero o etiqueta (cuero, 8 × 3 cm)**
```
Foto cenital, tomada exactamente desde arriba y sin perspectiva, de una etiqueta rectangular de cuero vacuno color suela de 8 por 3 centímetros, con las esquinas redondeadas y un ojal metálico chico en el extremo izquierdo. La etiqueta está entera dentro de la foto, centrada y horizontal, y ocupa cerca del 55 % del ancho de la imagen. Cuero liso, limpio y sin ninguna marca, relieve, logo ni texto. Apoyada sobre una mesa de color claro y liso. Luz natural suave desde arriba a la izquierda, sombra corta y suave. Foto real de producto, sin manos ni objetos encima. Formato horizontal 3:2.
```

Si la imagen no respeta el encuadre: *"Misma imagen, pero tomada exactamente desde arriba, sin perspectiva, con el objeto entero y centrado"*.

### Elegí el tamaño en un producto (14/11/2026)

`src/components/buy/ProductSizeStudio.tsx`: el paso de medida con el logo sobre un producto real, en versión web y celular (`layout="web" | "mobile" | "auto"`).
- Barra de tamaño (lado más largo del logo, 1 a 15 cm) con botones − / + de medio centímetro. La pista marca en rojo el tramo que no entra en el objeto elegido; si se pasa, aparece "Usar X cm".
- Mientras se mueve la barra se ve al instante una vista rápida (foto + logo a la medida exacta); al soltar, en ~1 s llega la muestra real (`POST /api/mockups/product` con `ladoMayorMm`), que devuelve el producto entero y el detalle de la marca.
- Web: producto grande a la izquierda y objetos debajo; a la derecha, el detalle de cerca, la medida, el precio (cotizador) y el botón.
- Celular: producto grande con una miniatura del detalle (tocarla intercambia las vistas; se ubica en la esquina que no tapa el logo), barra debajo de la imagen, objetos en miniatura y barra fija abajo con medida, precio y botón.
- Demo: `/demo-medida` (solo en desarrollo), con selector Web / Celular.
- Segundo servidor de desarrollo sin pisar el principal: `node scripts/dev-alt.mjs` (puerto 3005, carpeta `.next-alt`).

## 13. Materiales que faltan: jabón, chocolate, cuerina, cartón (17/11/2026)

Hoy jabón, packaging y chocolate se muestran como madera y la cuerina usa el generador viejo. Colmenas queda como madera (es el mismo marcado); el cajón de colmena es opcional.

| Material | Foto | Efecto |
|---|---|---|
| Jabón | Pan de jabón artesanal | Hundimiento blando, sin quemado |
| Chocolate | Tapa de alfajor bañado (alt.: tableta) | Hundimiento con el chocolate fundido: brillo en el hueco, borde suave |
| Cuerina | Tapa de agenda / etiqueta de cuerina | Bajorrelieve prensado, brillo plástico |
| Cartón gris | Tapa de caja de cartón gris | Dos opciones: **presión** (bajorrelieve sin color) y **calor** (quemado marrón) |
| Cartón kraft | Tapa de caja kraft | Las mismas dos opciones: presión y calor |
| Cajón de colmena (opcional) | Lateral de un alza de pino | Madera quemada (efecto actual) |

Mismas reglas que la sección 8: cenital, la superficie a marcar ocupa la mitad o más de la foto, contexto solo en los bordes, sin texto ni logos, horizontal 3:2.


### Jabón
```
Foto cenital, tomada con celular directamente desde arriba, de un pan de jabón artesanal rectangular de unos 9 por 6 centímetros, color crema claro, con la cara superior plana, lisa y mate, cortado a mano con los bordes apenas irregulares. La cara superior del jabón es la protagonista: está en el centro de la foto, ocupa más de la mitad del ancho de la imagen, se ve completa, limpia y perfectamente enfocada. Apoyado sobre una tabla de madera clara del taller; en los bordes de la foto, cortados y desenfocados, otros jabones apilados, una ramita de lavanda y papel de seda. Luz natural de ventana, suave. Foto real de un taller de jabonería, nada de estudio. Sin texto, sin logos, sin sellos ni marcas en el jabón. Formato horizontal 3:2.
```

### Chocolate (alfajor)
```
Foto cenital, tomada con celular directamente desde arriba, de un alfajor artesanal bañado en chocolate semiamargo, redondo, de unos 7 centímetros, con la tapa superior plana, lisa, de brillo satinado y sin marcas de rejilla. La tapa del alfajor es la protagonista: está en el centro de la foto, ocupa cerca de dos tercios del alto de la imagen, se ve completa, limpia y perfectamente enfocada. Apoyado sobre papel manteca liso en una mesada de mármol claro de una chocolatería; en los bordes de la foto, cortados y desenfocados, otros alfajores y una espátula. Luz natural de ventana, suave. Foto real de chocolatería artesanal, nada de publicidad. Sin texto, sin logos, sin sellos ni marcas en el chocolate. Formato horizontal 3:2.
```
Variante tableta: cambiar el alfajor por "una tableta de chocolate con leche lisa, sin divisiones, de 15 por 8 centímetros, con la cara superior plana y satinada".

### Cuerina
```
Foto cenital, tomada con celular directamente desde arriba, de la tapa de una agenda forrada en cuerina color negro (variante: marrón chocolate), de 15 por 21 centímetros, con la superficie lisa, grano sintético muy fino y parejo, brillo leve y una costura fina en el borde. La tapa es la protagonista: está en el centro de la foto, ocupa más de la mitad del ancho de la imagen, se ve completa, limpia y perfectamente enfocada. Apoyada sobre un escritorio de madera clara; en los bordes de la foto, cortados y desenfocados, una lapicera y la punta de un cuaderno. Luz natural de ventana, suave. Foto real, nada de estudio. Sin texto, sin logos, sin relieves ni marcas en la tapa. Formato horizontal 3:2.
```

### Cartón gris
```
Foto cenital, tomada con celular directamente desde arriba, de la tapa de una caja de cartón gris (cartón chip gris sin forrar) de unos 20 por 15 centímetros, con la superficie plana, mate, color gris medio parejo, con la fibra del cartón apenas visible y los cantos cortados a la vista. La tapa es la protagonista: está en el centro de la foto, ocupa más de la mitad del ancho de la imagen, se ve completa, limpia y perfectamente enfocada. Apoyada sobre una mesa de trabajo de un taller de encuadernación; en los bordes de la foto, cortados y desenfocados, una regla metálica, un cúter y recortes de cartón. Luz natural de ventana, suave. Foto real de taller, nada de estudio. Sin texto, sin logos, sin sellos ni marcas en el cartón. Formato horizontal 3:2.
```

### Cartón kraft
```
Foto cenital, tomada con celular directamente desde arriba, de la tapa de una caja de cartón kraft marrón natural de unos 20 por 15 centímetros, con la superficie plana, mate, color marrón claro con la fibra del papel kraft visible y pareja. La tapa es la protagonista: está en el centro de la foto, ocupa más de la mitad del ancho de la imagen, se ve completa, limpia y perfectamente enfocada. Apoyada sobre la mesa de empaque de un emprendimiento; en los bordes de la foto, cortados y desenfocados, un rollo de hilo de algodón, papel de seda y otra caja. Luz natural de ventana, suave. Foto real, nada de estudio. Sin texto, sin logos, sin sellos, cintas ni marcas en la caja. Formato horizontal 3:2.
```

### Cajón de colmena (opcional)
```
Foto de frente, tomada con celular a la misma altura y sin perspectiva, del lateral de un alza de colmena de madera de pino sin pintar, gastada por el sol, con la veta horizontal y una manija calada cortada en el borde de la foto. La tabla lateral es la protagonista: está en el centro de la foto, ocupa más de la mitad del ancho de la imagen, plana, limpia y perfectamente enfocada. Atrás, muy desenfocado, un apiario en el campo con otras colmenas y pasto. Luz natural de día. Foto real de apicultor, nada de estudio. Sin texto, sin números, sin logos ni marcas en la madera. Formato horizontal 3:2.
```

### Estado (17/11/2026)

Fotos cargadas en `public/mockup-scenes/`: `jabon-artesanal`, `chocolate-alfajor`, `cuerina-agenda` (azul), `carton-gris`, `carton-kraft`.

- Escenas en `scenes.ts`: `jabon-artesanal`, `chocolate-alfajor`, `cuerina-agenda`, y el cartón en cuatro variantes con la misma foto: `carton-gris-presion`, `carton-gris-calor`, `carton-kraft-presion`, `carton-kraft-calor`.
- Efectos en `materials.ts` (`applyPressed`, un marcado prensado común con parámetros por material):
  - Jabón: hundimiento blando de ~0,75 mm, pared redondeada y un reborde mínimo del jabón empujado.
  - Chocolate: hundimiento de 0,8 mm, fondo liso y brillo en los bordes (el chocolate se funde).
  - Cuerina: bajorrelieve con el fondo más oscuro y brillo plástico.
  - Cartón a presión: bajorrelieve sin color, con la fibra aplastada apenas más oscura. Las líneas muy finas se marcan poco (como en la realidad).
  - Cartón con calor: quemado marrón con la fibra a la vista, borde más oscuro y un aro tostado leve.
- Usos: `para-jabon` → jabón, `para-chocolate` → alfajor, `para-packaging` → **kraft con calor** por defecto, material `cuerina` → agenda.
- Probado con `/api/mockups/generate` del servidor local (jabón y packaging OK). Muestras: `muestras-prueba/nuevos-v1` a `nuevos-v3`.

Pendiente:
- El generador no tiene dónde elegir cartón gris o kraft, ni presión o calor: hoy siempre muestra kraft con calor.
- Cuerina no tiene uso propio en el generador (la escena queda lista).
- Cajón de colmena: opcional, sin foto.
- Aprobación de Alcohn de las muestras.

### Comparación con muestras hechas con IA (17/11/2026)

Referencias en `muestras-prueba/referencias-ia/` (jabón, cartón gris y kraft a presión y con calor, cuerina). Se comparan con `npx tsx scripts/mockup-compare-ia.ts <carpeta>`: arriba la foto entera, abajo el detalle; la IA a la izquierda. Resultado: `muestras-prueba/comparacion-ia/antes` (primera versión) y `final`.

Cambios:
- **Logos chicos agrandados** (`render.ts`): el contorno salía en escalones. Ahora se suaviza a la escala del píxel original y se vuelve a afilar (sirve para todos los materiales).
- **Borde exacto** (`applyPressed`): la distancia al borde se afina a subpíxel y se corrige el medio píxel que dejaba una línea oscura alrededor de la letra.
- **Pared en chaflán** para jabón, cartón a presión y cuerina: se lee como un bisel con una banda en sombra suave y otra iluminada más marcada, como en la IA. Sin sombra proyectada (era la línea fina).
- **Quemado del cartón**: tuesta la foto en lugar de pintar un marrón fijo; la fibra queda a la vista, el borde algo más oscuro y un aro anaranjado alrededor. El cartón gris se quema más oscuro que el kraft.
- Cuerina: fondo más oscuro, brillo apenas visible. Jabón: sombra más suave y cálida.

Lo que la IA sigue haciendo mejor: más resolución (nuestras fotos de cartón y cuerina tienen 4,5 a 5,7 px por mm) y las fibras sueltas que cruzan el fondo de la letra.

### Ajustes pedidos (17/11/2026, tarde)

- Cartón con calor (gris y kraft): quemado **25 % más oscuro** (`darkness: 0.75`).
- Cuerina y cartón a presión: aprobados, sin cambios.
- **Jabón, rehecho**: el bisel en chaflán con luz de costado dejaba solo las paredes en sombra a la vista y la letra se leía cortada. Ahora:
  - Perfil con **canto vivo arriba** y pared que se redondea al llegar al fondo (`sharpTop`), como un sello sobre material blando.
  - **Oclusión** suave junto a todas las paredes (`aoK`, `aoMm`) y fondo apenas más oscuro: se lee la letra entera.
  - Sombra cálida y de poco contraste; sin brillo.
  - Menos inclinación y presión despareja del sello (sin muescas en las letras).
- Pendiente: con logos de trazo muy fino (Cheval) el jabón se ve algo empastado, porque la pared (1,1 mm) es más ancha que el trazo.
- Jabón, segunda pasada: el marcado se veía demasiado perfecto. Ahora el borde se corre un poco (`edgeNoiseMm` 0,06), la pared cambia de ancho a lo largo del contorno (`wallVar`), el fondo ondula apenas (`floorBumpMm`) y la sombra es más difusa (`reliefBlurMm` 0,18, menos contraste).

### Chocolate: variante tipo lacre (17/11/2026)

Alternativa al logo hundido: el sello es un **disco** con el logo grabado. Al apoyarlo, el chocolate queda con un hueco redondo y el logo **en sobrerrelieve** adentro, como en el lacre. La foto trae el hueco redondo **liso, sin logo**; el logo en relieve lo agrega el generador (como en `applyLacre`, adaptado al chocolate).

Prompt (mismo encuadre que la foto actual del alfajor, para que se puedan usar las dos):
```
Foto cenital, tomada con celular directamente desde arriba, de un alfajor artesanal bañado en chocolate semiamargo, redondo, de unos 7 centímetros, sobre papel manteca liso en una mesada de mármol claro de una chocolatería. En el centro de la tapa hay una marca redonda hecha con un sello metálico caliente: un hueco circular de unos 4 centímetros de diámetro, poco profundo (1 milímetro), con el borde bien definido y apenas redondeado, y el fondo completamente liso, plano y brillante, como chocolate fundido que volvió a endurecer. Dentro del círculo no hay nada: sin logo, sin letras, sin dibujo. Alrededor del círculo, la tapa del alfajor sigue satinada y sin marcas de rejilla. La tapa es la protagonista: está en el centro de la foto, ocupa cerca de dos tercios del alto de la imagen, completa y perfectamente enfocada. En los bordes de la foto, cortados y desenfocados, otros alfajores y una espátula. Luz natural de ventana, suave, desde arriba a la izquierda. Foto real de chocolatería artesanal, nada de publicidad. Sin texto, sin logos. Formato horizontal 3:2.
```
Si sale con algo adentro del círculo: *"Misma imagen, pero el fondo del círculo completamente liso y vacío, sin ningún dibujo"*.

Estado (17/11/2026): foto cargada (`public/mockup-scenes/chocolate-alfajor-sello.webp`). Escena `chocolate-alfajor-sello` (disco de ~34 mm, logo hasta ~26 mm adentro) con material `chocolate-relieve`: usa el mismo relieve que el lacre (`applyLacre`, ahora con parámetros) con un relieve más bajo y redondeado y luz y brillo marrón cálido. Se elige con el uso o material `chocolate-sello`. `para-chocolate` sigue mostrando el logo hundido hasta que decidan cuál ofrecer (o las dos). Muestras: `muestras-prueba/nuevos-materiales/chocolate-sello/` (arriba la versión con sello de disco, abajo la de logo hundido).
