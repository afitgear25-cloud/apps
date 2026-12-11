# Prompt para rediseñar una web con las mismas skills

Copiá desde "PROMPT" hasta el final y completá lo que está entre [corchetes].

Antes de usarlo en otro lado, tené a mano:
- El archivo **design-taste-frontend.zip** (la "taste skill"). Subilo junto con el prompt.
- Las skills de **Emil Kowalski** instaladas: emil-design-eng, animate, improve-animations, find-animation-opportunities, choreograph, review-animations, remove-animations, animation-vocabulary, animation-performance, gestures, interrupt-ui, break-ui, fix-layout-shift, apple-design, learn-taste, pick-ui-library, prototype, ask-emil, ask-sonner, mobile-native, animate-expo, write-swift (las 22).
- La skill **Impeccable** instalada.
- Los conectores de **Figma** (para imágenes) y **Playwright** (para probar en el navegador).

---

PROMPT

Quiero rediseñar [la web / la página principal y el catálogo] de [nombre del negocio], que vende [qué vende] en [zona]. Quiero una web estética, profesional, llamativa y creativa.

**Skills que tenés que usar:**
1. **design-taste-frontend** (te paso el .zip): úsala para definir el tipo de sitio, la tipografía y la paleta, y corré sus chequeos (copy-lint y consistency) sobre la página terminada.
2. **Skills de Emil Kowalski**, sobre todo emil-design-eng para animaciones e interacciones: curvas ease-out propias, nada de ease-in, animar solo transform y opacity, botones con escala al presionar, respetar "movimiento reducido".
3. **Impeccable**: corré `impeccable detect` sobre la página en marcha y corregí lo que marque (etiquetas chicas sobre títulos, contrastes bajos, palabras sueltas al final de línea).
4. **Figma** (generate_image) solo si hacen falta imágenes de ambiente. Avisame antes, porque gasta créditos.
5. **Playwright**: sacá capturas en compu (1440 px) y celular (390 px), revisá que nada se salga de la pantalla y probá los flujos principales (por ejemplo, armar un pedido sin enviarlo).

**Cómo trabajar:**
- Primero mostrame una propuesta de qué vas a hacer y esperá mi aprobación. Tené lista una segunda propuesta por si no me gusta la primera.
- Cada cambio va en una rama nueva con su PR. No publiques (merge a main) sin que yo diga que sí.
- Mandame capturas de cómo queda antes de pedirme que publique.

**Datos del negocio (no inventes nada fuera de esto):**
- WhatsApp: [número y link wa.me con texto precargado]
- Instagram: [@usuario] · Otras redes: [links o "ninguna"]
- Forma de pago: [efectivo, transferencia, Mercado Pago…]
- Entrega: [retiro en…, envíos…]
- Precios: [cómo funcionan, por ejemplo precio por cantidad]
- Colores de la marca: [colores] · Logo: [archivo]

**Reglas:**
- No inventes testimonios, certificaciones, plazos de entrega, cuotas ni garantías.
- No cambies datos de productos, precios ni la lógica de pedidos sin preguntarme.
- Escribí en español rioplatense, con "vos".
- Las imágenes tienen que mostrar mis productos reales o productos iguales. Si no tenés fotos reales, usá las del catálogo.
- Botones importantes en un color que resalte y uno solo principal por sección. Botones de al menos 44 px de alto.
- Imágenes de menos de 300 KB.
- Respetar a quien tiene activado "movimiento reducido".
