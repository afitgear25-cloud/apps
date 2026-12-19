/**
 * Formaciones y la imagen de citados "por puesto" (cancha + suplentes al costado).
 * La misma imagen se genera en la app de gestión y en la de familias.
 */

export interface GrupoEsquemas { titulo: string; esquemas: string[] }
export const ESQUEMAS: GrupoEsquemas[] = [
  { titulo: 'Fútbol 11', esquemas: ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-3-1-2', '3-4-3', '5-3-2'] },
  { titulo: 'Fútbol 9', esquemas: ['3-3-2', '3-2-3', '4-3-1', '3-4-1'] },
  { titulo: 'Fútbol 7', esquemas: ['2-3-1', '3-2-1', '3-1-2', '2-1-2-1'] },
]
export const ESQUEMA_DEFECTO = '4-4-2'

/** Cantidad de jugadores de campo + arquero. */
export const cantidadTitulares = (esquema: string) => 1 + esquema.split('-').reduce((a, n) => a + Number(n || 0), 0)

/** Posición de cada puesto: x de 0 (izquierda) a 1, y de 0 (arco rival) a 1 (arco propio). El puesto 0 es el arquero. */
export function posiciones(esquema: string): { x: number; y: number }[] {
  const lineas = esquema.split('-').map(Number).filter((n) => n > 0)
  const out = [{ x: 0.5, y: 0.93 }]
  const arriba = 0.16, abajo = 0.72
  lineas.forEach((n, k) => {
    const y = lineas.length === 1 ? 0.45 : abajo - (k * (abajo - arriba)) / (lineas.length - 1)
    const xs = n === 1 ? [0.5] : n === 2 ? [0.3, 0.7] : n === 3 ? [0.17, 0.5, 0.83] : Array.from({ length: n }, (_, i) => 0.08 + (0.84 * i) / (n - 1))
    xs.forEach((x) => out.push({ x, y }))
  })
  return out
}

export interface JugadorImagen { apellido: string; nombre: string; dorsal?: number }
export interface DatosImagen {
  club: string
  escudo?: string
  etiqueta: string // "CITACIÓN · AFA"
  titulo: string // "2014 vs Valentín Alsina"
  lineas: string[] // fecha, lugar, micro…
  esquema: string
  titulares: (JugadorImagen | null)[]
  suplentes: JugadorImagen[]
  pie?: string
}

/** "Pérez, Juan Ignacio" → { apellido: 'Pérez', nombre: 'Juan Ignacio' } */
export function separarNombre(n: string): { apellido: string; nombre: string } {
  const [a, ...r] = n.split(',')
  return { apellido: a.trim(), nombre: r.join(',').trim() }
}

const ROJO = '#d6001c'
const W = 1080, H = 1350

function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image()
    if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous'
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = src
  })
}

/** Achica la letra hasta que el texto entra en el ancho. */
function ajustar(ctx: CanvasRenderingContext2D, texto: string, ancho: number, peso: string, tam: number, familia: string, min = 12) {
  let t = tam
  ctx.font = `${peso} ${t}px ${familia}`
  while (t > min && ctx.measureText(texto).width > ancho) { t -= 1; ctx.font = `${peso} ${t}px ${familia}` }
  return t
}

const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif'
const SANS = '"Inter Variable", Inter, Arial, sans-serif'

function camiseta(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, arquero: boolean, vacia: boolean) {
  // s = ancho total de la camiseta
  const u = s / 100
  ctx.save()
  ctx.translate(cx - s / 2, cy - s * 0.45)
  const forma = new Path2D()
  forma.moveTo(30 * u, 4 * u)
  forma.quadraticCurveTo(50 * u, 16 * u, 70 * u, 4 * u)
  forma.lineTo(96 * u, 16 * u)
  forma.lineTo(100 * u, 40 * u)
  forma.lineTo(82 * u, 44 * u)
  forma.lineTo(82 * u, 90 * u)
  forma.lineTo(18 * u, 90 * u)
  forma.lineTo(18 * u, 44 * u)
  forma.lineTo(0, 40 * u)
  forma.lineTo(4 * u, 16 * u)
  forma.closePath()
  ctx.shadowColor = 'rgba(0,0,0,.45)'
  ctx.shadowBlur = 14 * u
  ctx.shadowOffsetY = 5 * u
  if (vacia) {
    ctx.fillStyle = 'rgba(255,255,255,.12)'
    ctx.fill(forma)
    ctx.shadowColor = 'transparent'
    ctx.setLineDash([6 * u, 5 * u])
    ctx.strokeStyle = 'rgba(255,255,255,.6)'
    ctx.lineWidth = 2.5 * u
    ctx.stroke(forma)
  } else if (arquero) {
    ctx.fillStyle = '#f5b301'
    ctx.fill(forma)
  } else {
    ctx.fillStyle = '#ffffff'
    ctx.fill(forma)
    ctx.shadowColor = 'transparent'
    ctx.save()
    ctx.clip(forma)
    ctx.fillStyle = ROJO
    for (let x = 6; x < 100; x += 22) ctx.fillRect(x * u, 0, 11 * u, 100 * u)
    ctx.restore()
  }
  ctx.shadowColor = 'transparent'
  if (!vacia) {
    ctx.strokeStyle = 'rgba(0,0,0,.35)'
    ctx.lineWidth = 1.5 * u
    ctx.setLineDash([])
    ctx.stroke(forma)
  }
  ctx.restore()
}

/** Dibuja la imagen completa y devuelve el canvas (1080 × 1350, formato ideal para WhatsApp e Instagram). */
export async function dibujarFormacion(d: DatosImagen): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([
      document.fonts.load(`800 60px "Barlow Condensed"`), document.fonts.load(`700 30px "Barlow Condensed"`),
      document.fonts.load(`600 20px "Inter Variable"`), document.fonts.load(`800 20px "Inter Variable"`),
    ])
  } catch { /* usa la letra del sistema */ }
  const escudo = (d.escudo && (await cargarImagen(d.escudo))) || (await cargarImagen('./escudo.svg'))

  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d')!
  ctx.textBaseline = 'alphabetic'

  // Fondo
  ctx.fillStyle = '#0b0b0e'
  ctx.fillRect(0, 0, W, H)
  const luz = ctx.createRadialGradient(W / 2, -120, 40, W / 2, -120, 900)
  luz.addColorStop(0, 'rgba(214,0,28,.55)')
  luz.addColorStop(1, 'rgba(214,0,28,0)')
  ctx.fillStyle = luz
  ctx.fillRect(0, 0, W, 700)
  // Filete de bastones arriba
  for (let x = 0; x < W; x += 36) { ctx.fillStyle = (x / 36) % 2 ? '#ffffff' : ROJO; ctx.fillRect(x, 0, 36, 12) }

  // Encabezado
  const altoEscudo = 190
  let xt = 44
  if (escudo) {
    const r = escudo.naturalWidth && escudo.naturalHeight ? escudo.naturalWidth / escudo.naturalHeight : 0.88
    const w = altoEscudo * r
    ctx.drawImage(escudo, 40, 44, w, altoEscudo)
    xt = 40 + w + 30
  }
  const anchoTexto = W - xt - 40
  ctx.fillStyle = '#ff4a5c'
  ctx.font = `800 26px ${SANS}`
  ctx.fillText(d.etiqueta.toUpperCase().split('').join(String.fromCharCode(8202)), xt, 82)
  ctx.fillStyle = '#ffffff'
  ajustar(ctx, d.titulo.toUpperCase(), anchoTexto, '800', 78, DISPLAY, 36)
  ctx.fillText(d.titulo.toUpperCase(), xt, 156)
  ctx.fillStyle = '#d4d4d8'
  d.lineas.slice(0, 3).forEach((l, i) => {
    ajustar(ctx, l, anchoTexto, '600', 25, SANS, 15)
    ctx.fillText(l, xt, 198 + i * 34)
  })

  // Cancha
  const cx = 34, cy = 300, cw = 742, ch = 1000
  ctx.save()
  const rr = new Path2D()
  rr.roundRect(cx, cy, cw, ch, 26)
  ctx.clip(rr)
  const bandas = 12
  for (let i = 0; i < bandas; i++) { ctx.fillStyle = i % 2 ? '#22924a' : '#1d8642'; ctx.fillRect(cx, cy + (ch / bandas) * i, cw, ch / bandas + 1) }
  ctx.strokeStyle = 'rgba(255,255,255,.65)'
  ctx.lineWidth = 3
  const m = 20
  ctx.strokeRect(cx + m, cy + m, cw - 2 * m, ch - 2 * m)
  ctx.beginPath(); ctx.moveTo(cx + m, cy + ch / 2); ctx.lineTo(cx + cw - m, cy + ch / 2); ctx.stroke()
  ctx.beginPath(); ctx.arc(cx + cw / 2, cy + ch / 2, 88, 0, Math.PI * 2); ctx.stroke()
  const area = { w: cw * 0.58, h: ch * 0.15 }, chica = { w: cw * 0.28, h: ch * 0.06 }
  for (const arriba of [true, false]) {
    const y0 = arriba ? cy + m : cy + ch - m
    const s = arriba ? 1 : -1
    ctx.strokeRect(cx + (cw - area.w) / 2, Math.min(y0, y0 + s * area.h), area.w, area.h)
    ctx.strokeRect(cx + (cw - chica.w) / 2, Math.min(y0, y0 + s * chica.h), chica.w, chica.h)
    ctx.beginPath(); ctx.arc(cx + cw / 2, y0 + s * area.h, 60, arriba ? 0.2 * Math.PI : 1.2 * Math.PI, arriba ? 0.8 * Math.PI : 1.8 * Math.PI); ctx.stroke()
  }
  ctx.restore()

  // Jugadores
  const pos = posiciones(d.esquema)
  const tam = pos.length > 9 ? 92 : 104
  const anchoNombre = pos.length > 9 ? 176 : 210
  pos.forEach((p, i) => {
    const j = d.titulares[i] ?? null
    const px = cx + 70 + p.x * (cw - 140)
    const py = cy + 30 + p.y * (ch - 120)
    camiseta(ctx, px, py, tam, i === 0, !j)
    ctx.textAlign = 'center'
    if (j?.dorsal != null) {
      ctx.font = `800 ${Math.round(tam * 0.42)}px ${DISPLAY}`
      ctx.lineWidth = 7
      ctx.strokeStyle = 'rgba(0,0,0,.75)'
      ctx.lineJoin = 'round'
      ctx.strokeText(String(j.dorsal), px, py + tam * 0.2)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(String(j.dorsal), px, py + tam * 0.2)
    }
    if (j) {
      ctx.shadowColor = 'rgba(0,0,0,.8)'
      ctx.shadowBlur = 8
      ctx.fillStyle = '#ffffff'
      ajustar(ctx, j.apellido, anchoNombre, '800', 36, DISPLAY, 18)
      ctx.fillText(j.apellido, px, py + tam * 0.5 + 34)
      if (j.nombre) {
        ctx.fillStyle = '#ecfdf3'
        ajustar(ctx, j.nombre, anchoNombre, '600', 21, SANS, 12)
        ctx.fillText(j.nombre, px, py + tam * 0.5 + 60)
      }
      ctx.shadowColor = 'transparent'
    }
    ctx.textAlign = 'left'
  })

  // Suplentes
  const sx = 796, sy = 300, sw = W - sx - 34, sh = 1000
  ctx.fillStyle = 'rgba(255,255,255,.05)'
  const panel = new Path2D()
  panel.roundRect(sx, sy, sw, sh, 26)
  ctx.fill(panel)
  ctx.strokeStyle = 'rgba(255,255,255,.08)'
  ctx.lineWidth = 2
  ctx.stroke(panel)
  ctx.fillStyle = ROJO
  ctx.fillRect(sx + 22, sy + 30, 8, 34)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 42px ${DISPLAY}`
  ctx.fillText('SUPLENTES', sx + 42, sy + 63)
  const n = d.suplentes.length
  const fila = Math.min(84, n ? (sh - 100) / n : 84)
  d.suplentes.forEach((j, i) => {
    const y = sy + 96 + i * fila
    const b = Math.min(52, fila - 10)
    ctx.fillStyle = ROJO
    const caja = new Path2D()
    caja.roundRect(sx + 20, y, b, b, 10)
    ctx.fill(caja)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = `800 ${Math.round(b * 0.62)}px ${DISPLAY}`
    ctx.fillText(j.dorsal != null ? String(j.dorsal) : '–', sx + 20 + b / 2, y + b * 0.74)
    ctx.textAlign = 'left'
    const tx = sx + 20 + b + 12, tw = sw - (b + 52)
    ajustar(ctx, j.apellido, tw, '700', Math.min(32, b * 0.62), DISPLAY, 14)
    ctx.fillText(j.apellido, tx, y + b * 0.52)
    if (j.nombre) {
      ctx.fillStyle = '#a1a1aa'
      ajustar(ctx, j.nombre, tw, '600', Math.min(19, b * 0.38), SANS, 10)
      ctx.fillText(j.nombre, tx, y + b * 0.95)
    }
  })
  if (!n) { ctx.fillStyle = '#71717a'; ctx.font = `600 22px ${SANS}`; ctx.fillText('Sin suplentes', sx + 26, sy + 120) }

  // Pie
  ctx.fillStyle = '#71717a'
  ctx.font = `700 20px ${SANS}`
  ctx.fillText((d.pie ?? d.club).toUpperCase(), 40, H - 18)
  ctx.textAlign = 'right'
  ctx.fillText(d.esquema, W - 40, H - 18)
  ctx.textAlign = 'left'
  return cv
}

const aBlob = (cv: HTMLCanvasElement) => new Promise<Blob>((ok, mal) => cv.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo crear la imagen'))), 'image/png'))

/** Comparte la imagen (WhatsApp, etc.) si el celular lo permite; si no, la descarga. */
export async function compartirImagen(cv: HTMLCanvasElement, archivo: string, texto?: string) {
  const blob = await aBlob(cv)
  const f = new File([blob], archivo, { type: 'image/png' })
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f], text: texto }); return 'compartida' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelada' }
  }
  descargarBlob(blob, archivo)
  return 'descargada'
}
export async function descargarImagen(cv: HTMLCanvasElement, archivo: string) { descargarBlob(await aBlob(cv), archivo) }
function descargarBlob(blob: Blob, archivo: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = archivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
export const nombreArchivo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() + '.png'
