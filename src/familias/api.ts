/**
 * Conexión de la app de familias con el servidor (función `familias` de Supabase).
 * Sin configuración de Supabase funciona en modo prueba con los datos de ejemplo de la app de gestión
 * (los mismos del dispositivo), así se puede probar todo sin tocar la nube.
 */
import type { DB, Transporte } from '../data/types'
import { crearSeed } from '../data/seed'
import { equipoPorId, nombreEquipo } from '../data/logic'

const URL_SB = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY_SB = import.meta.env.VITE_SUPABASE_KEY as string | undefined
export const modoPrueba = !(URL_SB && KEY_SB)

export interface CitadoF { id: string; nombre: string; estado: Transporte | null; dorsal?: number }
export interface CitacionF {
  id: string; equipoId: string; competicion: string; fecha: string; hora: string; presentacion: string
  rival: string; condicion: 'local' | 'visitante' | 'neutral'; lugar: string
  micro: boolean; microHora: string; microLugar: string; microValor?: string; llevar?: string; notas: string; suspendida: boolean
  esquema?: string; titulares?: (string | null)[] // solo si el club publicó la formación
  resultado: { favor: number; contra: number } | null
  fotoResultado?: string
  citados: CitadoF[]
}
export interface EventoF { id: string; fecha: string; hora: string; horaFin: string; tipo: string; titulo: string; rival: string; condicion: string; lugar: string; notas: string; equipos: string[] }
export interface EquipoF {
  equipoId: string; codigo: string; nombre: string
  foto?: string
  fixtures: { id: string; titulo: string; imagen: string }[]
  entrenadores: { nombre: string; telefono: string }[]
  horarios: { dia: number; desde: string; hasta: string; cancha: string }[]
}
export interface Datos {
  club: { nombre: string; escudo?: string; temporada?: number; contacto: { whatsapp?: string; direccion?: string; instagram?: string; facebook?: string } }
  hoy: string
  vapid?: string | null
  equipos: EquipoF[]
  comunicados: { id: string; titulo: string; texto: string; imagen?: string; fecha: string; fijado: boolean; equipos: string[]; por: string }[]
  citaciones: CitacionF[]
  eventos: EventoF[]
  banners: { id: string; imagen: string; titulo: string; link: string; equipos: string[] }[]
  tienda: { id: string; nombre: string; precio: number; foto?: string }[]
}

export class ErrorApi extends Error {}

async function llamar<T>(cuerpo: Record<string, unknown>): Promise<T> {
  if (modoPrueba) return demo(cuerpo) as T
  let res: Response
  try {
    res = await fetch(`${URL_SB}/functions/v1/familias`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY_SB! },
      body: JSON.stringify(cuerpo),
    })
  } catch {
    throw new ErrorApi('Sin conexión. Revisá internet y probá de nuevo.')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.error) throw new ErrorApi(json.error ?? 'Hubo un problema. Probá de nuevo.')
  return json as T
}

export const api = {
  entrar: (codigo: string) => llamar<{ equipoId: string; codigo: string; nombre: string }>({ accion: 'entrar', codigo }),
  datos: async (codigos: string[]) => normalizar(await llamar<Datos>({ accion: 'datos', codigos }))!,
  verificar: (codigo: string, citacionId: string, jugadorId: string, dni: string) => llamar<{ ok: true }>({ accion: 'verificar', codigo, citacionId, jugadorId, dni }),
  responder: (codigo: string, citacionId: string, jugadorId: string, dni: string, estado: Transporte, motivo: string) =>
    llamar<{ ok: true }>({ accion: 'responder', codigo, citacionId, jugadorId, dni, estado, motivo }),
  suscribir: (codigos: string[], suscripcion: PushSubscriptionJSON) => llamar<{ ok: true; equipos: string[] }>({ accion: 'suscribir', codigos, suscripcion }),
  desuscribir: (suscripcion: PushSubscriptionJSON) => llamar<{ ok: true }>({ accion: 'desuscribir', suscripcion }),
}

// ---------------- Modo prueba ----------------
const KEY_DEMO = 'club-db-v1'
function dbDemo(): DB {
  try {
    const r = localStorage.getItem(KEY_DEMO)
    if (r) {
      const d = JSON.parse(r) as DB
      d.citaciones ??= []; d.respuestas ??= []; d.comunicados ??= []; d.banners ??= []; d.codigos ??= []
      return d
    }
  } catch { /* datos de ejemplo */ }
  const d = crearSeed()
  try { localStorage.setItem(KEY_DEMO, JSON.stringify(d)) } catch { /* ignorar */ }
  return d
}
const hoyLocal = (dias = 0) => {
  const d = new Date(Date.now() + dias * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const norm = (c: unknown) => String(c ?? '').trim().toUpperCase().replace(/\s+/g, '')
const fotoDemo = (f?: string) => (f && !f.startsWith('sb:') ? f : undefined)

function demo(b: Record<string, unknown>): unknown {
  const db = dbDemo()
  const deCodigo = (c: unknown) => db.codigos.find((x) => norm(x.codigo) === norm(c))
  if (b.accion === 'entrar') {
    const c = deCodigo(b.codigo)
    if (!c) throw new ErrorApi('Ese código no existe. Revisalo o pedíselo al entrenador.')
    return { equipoId: c.equipoId, codigo: norm(c.codigo), nombre: nombreEquipo(db, c.equipoId) }
  }
  if (b.accion === 'datos') {
    const validos = (b.codigos as string[]).map(deCodigo).filter((c) => !!c)
    const mios = validos.map((c) => c.equipoId)
    const para = (eqs: string[]) => !eqs.length || eqs.some((e) => mios.includes(e))
    const nombreJ = (id: string) => { const j = db.jugadores.find((x) => x.id === id); return j ? `${j.apellido}, ${j.nombre}` : '' }
    const comp = (id: string) => db.config.competiciones?.find((c) => c.id === id)?.nombre ?? ''
    const datos: Datos = {
      club: { nombre: db.config.clubNombre, escudo: fotoDemo(db.config.escudo), temporada: db.config.temporada, contacto: db.config.contacto ?? {} },
      hoy: hoyLocal(),
      equipos: validos.filter((c) => equipoPorId(db, c.equipoId)).map((c) => ({
        equipoId: c.equipoId, codigo: norm(c.codigo), nombre: nombreEquipo(db, c.equipoId),
        foto: fotoDemo(c.foto), fixtures: (c.fixtures ?? []).map((f) => ({ ...f, imagen: fotoDemo(f.imagen) ?? '' })).filter((f) => f.imagen),
        entrenadores: db.usuarios.filter((u) => u.activo && u.rol === 'entrenador' && u.equipos.includes(c.equipoId)).map((u) => ({ nombre: u.nombre, telefono: u.telefono ?? '' })),
        horarios: db.asignaciones.filter((a) => a.equipoId === c.equipoId).map((a) => ({ dia: a.dia, desde: a.desde, hasta: a.hasta, cancha: db.canchas.find((x) => x.id === a.canchaId)?.nombre ?? '' }))
          .sort((x, y) => x.dia - y.dia || x.desde.localeCompare(y.desde)),
      })),
      comunicados: db.comunicados.filter((c) => para(c.equipos)).sort((x, y) => Number(y.fijado) - Number(x.fijado) || y.fecha.localeCompare(x.fecha))
        .map((c) => ({ ...c, imagen: fotoDemo(c.imagen) })),
      citaciones: db.citaciones.filter((c) => mios.includes(c.equipoId) && c.fecha >= hoyLocal(-120)).sort((x, y) => (x.fecha + x.hora).localeCompare(y.fecha + y.hora)).map((c) => ({
        id: c.id, equipoId: c.equipoId, competicion: comp(c.competicionId), fecha: c.fecha, hora: c.hora, presentacion: c.presentacion, rival: c.rival,
        condicion: c.condicion, lugar: c.lugar, micro: c.micro, microHora: c.microHora, microLugar: c.microLugar, microValor: c.microValor ?? '', llevar: c.llevar ?? '', notas: c.notas, suspendida: !!c.suspendida,
        esquema: c.publicarFormacion ? c.esquema : undefined, titulares: c.publicarFormacion ? c.titulares : undefined,
        resultado: c.resultado ?? null, fotoResultado: fotoDemo(c.fotoResultado),
        citados: c.citados.map((id) => ({ id, nombre: nombreJ(id), estado: db.respuestas.find((r) => r.id === `${c.id}|${id}`)?.estado ?? null, dorsal: c.dorsales?.[id] }))
          .filter((x) => x.nombre).sort((x, y) => (x.dorsal ?? 999) - (y.dorsal ?? 999) || x.nombre.localeCompare(y.nombre)),
      })),
      eventos: db.eventos.filter((e) => e.fecha >= hoyLocal(-1) && para(e.equipos)).sort((x, y) => (x.fecha + x.hora).localeCompare(y.fecha + y.hora))
        .map((e) => ({ ...e, equipos: e.equipos.filter((x) => mios.includes(x)) })),
      banners: db.banners.filter((b) => b.activo && para(b.equipos)).map((b) => ({ ...b, imagen: fotoDemo(b.imagen) ?? '' })).filter((b) => b.imagen),
      tienda: db.prendas.map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio, foto: fotoDemo(p.foto) })),
    }
    return datos
  }
  if (b.accion === 'suscribir' || b.accion === 'desuscribir') return { ok: true, equipos: [] }
  if (b.accion === 'verificar' || b.accion === 'responder') {
    const cod = deCodigo(b.codigo)
    const c = db.citaciones.find((x) => x.id === b.citacionId)
    if (!cod || !c || c.equipoId !== cod.equipoId) throw new ErrorApi('No se encontró la citación.')
    const jid = String(b.jugadorId)
    if (!c.citados.includes(jid)) throw new ErrorApi('Ese jugador no está citado a este partido.')
    const dniReal = (db.jugadores.find((j) => j.id === jid)?.dni ?? '').replace(/\D/g, '')
    if (dniReal.length < 3) throw new ErrorApi('El club todavía no tiene cargado el DNI de este jugador. Avisale al entrenador.')
    if (!dniReal.endsWith(String(b.dni))) throw new ErrorApi('Los números no coinciden con el DNI del jugador.')
    if (b.accion === 'verificar') return { ok: true }
    const id = `${c.id}|${jid}`
    db.respuestas = db.respuestas.filter((r) => r.id !== id)
    db.respuestas.push({ id, citacionId: c.id, jugadorId: jid, equipoId: c.equipoId, estado: b.estado as Transporte, motivo: String(b.motivo ?? ''), t: new Date().toISOString(), por: 'familia' })
    localStorage.setItem(KEY_DEMO, JSON.stringify(db))
    return { ok: true }
  }
  throw new ErrorApi('Acción desconocida')
}

/** Completa lo que falte (por ejemplo, datos guardados con una versión anterior de la app). */
export function normalizar(d: Partial<Datos> | undefined | null): Datos | undefined {
  if (!d || typeof d !== 'object' || !d.club) return undefined
  return {
    club: { nombre: d.club.nombre ?? 'Club', escudo: d.club.escudo, temporada: d.club.temporada, contacto: d.club.contacto ?? {} },
    hoy: d.hoy ?? new Date().toISOString().slice(0, 10),
    vapid: d.vapid ?? null,
    equipos: (d.equipos ?? []).map((e) => ({ ...e, fixtures: e.fixtures ?? [], entrenadores: e.entrenadores ?? [], horarios: e.horarios ?? [] })),
    comunicados: d.comunicados ?? [],
    citaciones: (d.citaciones ?? []).map((c) => ({ ...c, citados: c.citados ?? [] })),
    eventos: (d.eventos ?? []).map((e) => ({ ...e, equipos: e.equipos ?? [] })),
    banners: d.banners ?? [],
    tienda: d.tienda ?? [],
  }
}
