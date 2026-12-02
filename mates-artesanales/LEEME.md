# Amora Mate: cómo actualizar la página

La página muestra los mates, los precios, las promos y los talleres que cargues en una
**planilla de Google**. Cuando cambiás algo en la planilla, la página se actualiza sola
(puede tardar unos minutos; recargá la página para verlo).

## 1. Crear la planilla (una sola vez)

1. Entrá a [Google Sheets](https://sheets.google.com) y creá una planilla nueva llamada *Amora Mate*.
2. Creá tres pestañas con estos nombres exactos, en minúscula: `productos`, `promos` y `talleres`.
3. En la fila 1 de cada pestaña, escribí los títulos de las columnas (están abajo).
   También podés importar los archivos de la carpeta `plantilla/`, que ya traen ejemplos:
   **Archivo > Importar > Subir**, elegí el archivo y la opción *Reemplazar hoja actual*.
4. Tocá **Compartir** y en *Acceso general* elegí **Cualquier persona con el enlace: Lector**.
5. Copiá el código largo del link de la planilla: es lo que está entre `/d/` y `/edit`.
   Ejemplo: `https://docs.google.com/spreadsheets/d/`**`1AbC...xyz`**`/edit`
6. Pegalo en el archivo `data.js`, en `SHEET`, donde dice `id: ""`.

En `data.js` también cambiá el número de WhatsApp y el link de Instagram.

## 2. Pestaña `productos`

| Columna | Qué poner | Ejemplo |
|---|---|---|
| nombre | Nombre del mate | Jardín de primavera |
| categoria | Para los filtros | Flores, Dibujos, Personalizados |
| precio | Solo el número (o vacío para "Consultar precio") | 18000 |
| nota precio | Opcional: "Desde", "Set", "Precio por unidad" | Desde |
| descripcion | Una línea corta para la tarjeta | Margaritas sobre fondo crema |
| detalles | Texto más largo para la ficha | Mate de calabaza, sellado… |
| foto, foto 2, foto 3 | Links de las fotos | (ver abajo) |
| disponible | `si` o `no` (con `no` aparece como agotado) | si |

El orden de las filas es el orden en que aparecen en la página. Para sacar un mate, borrá la fila.
Las categorías que contengan "Personalizados" o "a medida" muestran un botón para ir a **Armá tu mate**.

### Fotos

1. Subí la foto a Google Drive.
2. Clic derecho > **Compartir** > *Cualquier persona con el enlace*.
3. Copiá el link y pegalo en la columna `foto`. La página lo convierte sola.

Consejo: fotos cuadradas, con luz natural y fondo liso. Con dos o tres fotos por mate
(frente, detalle de la pintura, en uso) la ficha se ve mucho mejor.

## 3. Pestaña `promos`

| Columna | Qué poner |
|---|---|
| tipo | `propia` (tus promos, arriba de todo) o `aliado` (sección *Negocios amigos*) |
| titulo | Título corto |
| texto | Una línea |
| boton | Texto del botón, por ejemplo *Consultar* |
| link | A dónde lleva. Si lo dejás vacío en una promo propia, abre WhatsApp con la promo |
| imagen | Logo del negocio aliado (link de Drive), opcional |

Si no hay promos propias, la franja no aparece. Lo mismo con los negocios amigos.

## 4. Pestaña `talleres`

Columnas: `titulo`, `fecha`, `horario`, `lugar`, `precio`, `cupos`, `descripcion`.
La sección de talleres **solo aparece si hay al menos un taller cargado**.

## 5. Armá tu mate

Las opciones (tipos de mate, colores y diseños) se cambian en `data.js`, en `BUILDER`.
El mensaje que llega por WhatsApp incluye todo lo que eligió la persona.

---

## Para quien mantenga el código

- Sitio estático: `index.html`, `app.js` (lógica) y `data.js` (configuración).
- Estilos con Tailwind. Si cambiás clases en el HTML o en `app.js`, regenerá el CSS:

  ```bash
  npm install
  npm run build
  ```

- Para probar la página con la planilla, servila con cualquier servidor (`npx serve .`):
  al abrir `index.html` como archivo, el navegador puede bloquear la lectura de la planilla.
