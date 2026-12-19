// App de las familias: todo lo que ven y hacen pasa por acá.
// - Entran con el código de su categoría (sin usuario ni contraseña).
// - Solo reciben datos de las categorías cuyos códigos tienen: nombres de los citados, nunca DNI ni otros datos.
// - Para responder una citación hay que poner los 3 últimos números del DNI del chico (con límite de intentos).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const error = (mensaje: string, status = 400) => responder({ error: mensaje }, status)

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

type Fila = { id: string; data: Record<string, any> }
const ESTADOS = ['micro', 'propio', 'no']

/** Fecha de hoy en Argentina (YYYY-MM-DD). */
function hoyAR(desplazarDias = 0) {
  const d = new Date(Date.now() + desplazarDias * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(d)
}

const normalizar = (c: unknown) => String(c ?? '').trim().toUpperCase().replace(/\s+/g, '')

async function todas(tabla: string): Promise<Fila[]> {
  const { data, error: e } = await admin.from(tabla).select('id, data').limit(5000)
  if (e) throw e
  return data as Fila[]
}

/** Límite de intentos fallidos: `max` en `minutos`. Devuelve true si está bloqueado. */
async function bloqueado(clave: string, max: number, minutos: number) {
  const { data } = await admin.from('intentos').select('fallos, desde').eq('clave', clave).maybeSingle()
  if (!data) return false
  if (Date.now() - new Date(data.desde).getTime() > minutos * 60000) return false
  return data.fallos >= max
}
async function anotarFallo(clave: string, minutos: number) {
  const { data } = await admin.from('intentos').select('fallos, desde').eq('clave', clave).maybeSingle()
  const vencido = !data || Date.now() - new Date(data.desde).getTime() > minutos * 60000
  await admin.from('intentos').upsert({ clave, fallos: vencido ? 1 : data!.fallos + 1, desde: vencido ? new Date().toISOString() : data!.desde })
}
const limpiar = (clave: string) => admin.from('intentos').delete().eq('clave', clave)

/** Códigos válidos → equipos. */
async function equiposDeCodigos(codigos: string[]) {
  const pedidos = [...new Set(codigos.map(normalizar).filter(Boolean))].slice(0, 6)
  if (!pedidos.length) return []
  const filas = await todas('codigos')
  return filas.filter((f) => pedidos.includes(normalizar(f.data.codigo))).map((f) => ({ equipoId: String(f.data.equipoId), codigo: normalizar(f.data.codigo), foto: f.data.foto as string | undefined, fixtures: (f.data.fixtures ?? []) as { id: string; titulo: string; imagen: string }[] }))
}

function nombreEquipo(divisiones: Fila[], equipoId: string) {
  const i = equipoId.lastIndexOf('-')
  const div = divisiones.find((d) => d.id === equipoId.slice(0, i))
  return `${div?.data.nombre ?? ''} ${equipoId.slice(i + 1)}`.trim()
}

/** Cambia las referencias `sb:ruta` por links temporales (24 h). */
async function firmar(refs: string[]) {
  const rutas = [...new Set(refs.filter((r) => typeof r === 'string' && r.startsWith('sb:')).map((r) => r.slice(3)))]
  const mapa = new Map<string, string>()
  for (let i = 0; i < rutas.length; i += 200) {
    const { data } = await admin.storage.from('fotos').createSignedUrls(rutas.slice(i, i + 200), 60 * 60 * 24)
    for (const x of data ?? []) if (x.signedUrl && x.path) mapa.set(x.path, x.signedUrl)
  }
  return (ref?: string) => (!ref ? undefined : ref.startsWith('sb:') ? mapa.get(ref.slice(3)) : ref.startsWith('data:') ? undefined : ref)
}

async function idDe(endpoint: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const paraEquipos = (equipos: string[] | undefined, mios: string[]) => !equipos?.length || equipos.some((e) => mios.includes(e))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return error('Método no permitido', 405)
  let body: Record<string, any>
  try {
    body = await req.json()
  } catch {
    return error('Pedido inválido')
  }
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sin-ip'

  try {
    // ---- Entrar con un código ----
    if (body.accion === 'entrar') {
      const claveIp = `ip:${ip}`
      if (await bloqueado(claveIp, 15, 15)) return error('Demasiados intentos. Esperá unos minutos y probá de nuevo.', 429)
      const [eq] = await equiposDeCodigos([body.codigo])
      if (!eq) {
        await anotarFallo(claveIp, 15)
        return error('Ese código no existe. Revisalo o pedíselo al entrenador.', 404)
      }
      const divisiones = await todas('divisiones')
      return responder({ equipoId: eq.equipoId, codigo: eq.codigo, nombre: nombreEquipo(divisiones, eq.equipoId) })
    }

    // ---- Todo lo que ve la familia ----
    if (body.accion === 'datos') {
      const validos = await equiposDeCodigos(Array.isArray(body.codigos) ? body.codigos : [])
      const mios = validos.map((v) => v.equipoId)
      const [config, divisiones, perfiles, asignaciones, canchas, comunicados, banners, citaciones, respuestas, eventos, prendas] = await Promise.all([
        admin.from('config').select('data').eq('id', 'club').maybeSingle(),
        todas('divisiones'),
        admin.from('perfiles').select('nombre, rol, equipos, activo, telefono'),
        todas('asignaciones'),
        todas('canchas'),
        todas('comunicados'),
        todas('banners'),
        mios.length ? admin.from('citaciones').select('id, data').in('equipo_id', mios) : Promise.resolve({ data: [] }),
        mios.length ? admin.from('respuestas').select('id, data').in('equipo_id', mios) : Promise.resolve({ data: [] }),
        todas('eventos'),
        todas('prendas'),
      ])
      const cfg = (config.data?.data ?? {}) as Record<string, any>
      const competicion = (id: string) => (cfg.competiciones ?? []).find((c: any) => c.id === id)?.nombre ?? ''
      const desde = hoyAR(-120)
      const hoy = hoyAR()

      const cits = ((citaciones.data ?? []) as Fila[]).map((f) => f.data).filter((c) => c.fecha >= desde)
      const idsCitados = [...new Set(cits.flatMap((c) => c.citados ?? []))]
      const jug = idsCitados.length ? (await admin.from('jugadores').select('id, data').in('id', idsCitados)).data as Fila[] : []
      const nombreJug = new Map(jug.map((j) => [j.id, `${j.data.apellido}, ${j.data.nombre}`]))
      const resp = new Map(((respuestas.data ?? []) as Fila[]).map((r) => [r.id, r.data]))

      const coms = comunicados.filter((f) => paraEquipos(f.data.equipos, mios)).map((f) => f.data)
        .sort((a, b) => Number(!!b.fijado) - Number(!!a.fijado) || String(b.fecha).localeCompare(String(a.fecha))).slice(0, 40)
      const bans = banners.map((f) => f.data).filter((b) => b.activo && paraEquipos(b.equipos, mios)).slice(0, 20)
      const prs = prendas.map((f) => f.data)
      const url = await firmar([
        ...coms.map((c) => c.imagen), ...bans.map((b) => b.imagen), ...prs.map((p) => p.foto),
        ...validos.flatMap((v) => [v.foto, ...v.fixtures.map((f) => f.imagen)]), ...cits.map((c) => c.fotoResultado),
      ])

      const { data: vapid } = await admin.rpc('leer_secreto', { nombre: 'vapid_publico' })
      const entrenadores = (perfiles.data ?? []).filter((p: any) => p.activo && p.rol === 'entrenador')
      return responder({
        club: { nombre: cfg.clubNombre ?? 'Club', escudo: url(cfg.escudo), temporada: cfg.temporada, contacto: cfg.contacto ?? {} },
        hoy,
        vapid: vapid ?? null,
        equipos: validos.map((v) => ({
          equipoId: v.equipoId,
          codigo: v.codigo,
          nombre: nombreEquipo(divisiones, v.equipoId),
          foto: url(v.foto),
          fixtures: v.fixtures.map((f) => ({ id: f.id, titulo: f.titulo, imagen: url(f.imagen) })).filter((f) => f.imagen),
          entrenadores: entrenadores.filter((p: any) => (p.equipos ?? []).includes(v.equipoId)).map((p: any) => ({ nombre: p.nombre, telefono: p.telefono ?? '' })),
          horarios: asignaciones.map((a) => a.data).filter((a) => a.equipoId === v.equipoId)
            .map((a) => ({ dia: a.dia, desde: a.desde, hasta: a.hasta, cancha: canchas.find((c) => c.id === a.canchaId)?.data.nombre ?? '' }))
            .sort((a, b) => a.dia - b.dia || a.desde.localeCompare(b.desde)),
        })),
        comunicados: coms.map((c) => ({ id: c.id, titulo: c.titulo, texto: c.texto, imagen: url(c.imagen), fecha: c.fecha, fijado: !!c.fijado, equipos: c.equipos ?? [], por: c.por })),
        citaciones: cits.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).map((c) => ({
          id: c.id, equipoId: c.equipoId, competicion: competicion(c.competicionId), fecha: c.fecha, hora: c.hora, presentacion: c.presentacion,
          rival: c.rival, condicion: c.condicion, lugar: c.lugar, micro: !!c.micro, microHora: c.microHora, microLugar: c.microLugar,
          microValor: c.microValor ?? '', llevar: c.llevar ?? '',
          esquema: c.publicarFormacion ? c.esquema : undefined, titulares: c.publicarFormacion ? (c.titulares ?? []).map((id: string | null) => (id && nombreJug.has(id) ? id : null)) : undefined,
          notas: c.notas, suspendida: !!c.suspendida, resultado: c.resultado ?? null, fotoResultado: url(c.fotoResultado),
          citados: (c.citados ?? []).filter((id: string) => nombreJug.has(id)).map((id: string) => ({ id, nombre: nombreJug.get(id), estado: resp.get(`${c.id}|${id}`)?.estado ?? null, dorsal: c.dorsales?.[id] }))
            .sort((a: any, b: any) => (a.dorsal ?? 999) - (b.dorsal ?? 999) || a.nombre.localeCompare(b.nombre)),
        })),
        eventos: eventos.map((f) => f.data).filter((e) => e.fecha >= hoyAR(-1) && paraEquipos(e.equipos, mios))
          .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 80)
          .map((e) => ({ id: e.id, fecha: e.fecha, hora: e.hora, horaFin: e.horaFin, tipo: e.tipo, titulo: e.titulo, rival: e.rival, condicion: e.condicion, lugar: e.lugar, notas: e.notas, equipos: (e.equipos ?? []).filter((x: string) => mios.includes(x)) })),
        banners: bans.map((b) => ({ id: b.id, imagen: url(b.imagen), titulo: b.titulo ?? '', link: b.link ?? '', equipos: b.equipos ?? [] })).filter((b) => b.imagen),
        tienda: prs.map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio, foto: url(p.foto) })),
      })
    }

    // ---- Verificar que la familia es de ese chico (3 últimos del DNI) y opcionalmente responder ----
    if (body.accion === 'verificar' || body.accion === 'responder') {
      const [eq] = await equiposDeCodigos([body.codigo])
      if (!eq) return error('El código de la categoría ya no es válido. Pedí el nuevo al entrenador.', 403)
      const jugadorId = String(body.jugadorId ?? '')
      const dni = String(body.dni ?? '').replace(/\D/g, '')
      const { data: cit } = await admin.from('citaciones').select('data').eq('id', String(body.citacionId ?? '')).maybeSingle()
      const c = cit?.data as Record<string, any> | undefined
      if (!c || c.equipoId !== eq.equipoId) return error('No se encontró la citación.', 404)
      if (!(c.citados ?? []).includes(jugadorId)) return error('Ese jugador no está citado a este partido.', 403)

      const clave = `dni:${jugadorId}`
      if (await bloqueado(clave, 5, 30)) return error('Demasiados intentos con este jugador. Esperá media hora o avisale al entrenador.', 429)
      const { data: j } = await admin.from('jugadores').select('data').eq('id', jugadorId).maybeSingle()
      const dniReal = String(j?.data?.dni ?? '').replace(/\D/g, '')
      if (dniReal.length < 3) return error('El club todavía no tiene cargado el DNI de este jugador. Avisale al entrenador.', 409)
      if (dni.length !== 3 || !dniReal.endsWith(dni)) {
        await anotarFallo(clave, 30)
        return error('Los números no coinciden con el DNI del jugador.', 403)
      }
      await limpiar(clave)
      if (body.accion === 'verificar') return responder({ ok: true })

      const estado = String(body.estado ?? '')
      if (!ESTADOS.includes(estado) || (estado === 'micro' && !c.micro)) return error('Respuesta inválida.')
      if (c.suspendida) return error('El partido está suspendido.')
      if (c.fecha < hoyAR()) return error('El partido ya se jugó.')
      const id = `${c.id}|${jugadorId}`
      const { error: e } = await admin.from('respuestas').upsert({
        id,
        data: { id, citacionId: c.id, jugadorId, equipoId: c.equipoId, estado, motivo: String(body.motivo ?? '').slice(0, 200), t: new Date().toISOString(), por: 'familia' },
      })
      if (e) throw e
      return responder({ ok: true })
    }

    // ---- Avisos (notificaciones) ----
    if (body.accion === 'suscribir' || body.accion === 'desuscribir') {
      const s = body.suscripcion ?? {}
      const endpoint = String(s.endpoint ?? '')
      if (!/^https:\/\/[^\s]{10,1000}$/.test(endpoint)) return error('Suscripción inválida.')
      const id = await idDe(endpoint)
      const validos = body.accion === 'suscribir' ? await equiposDeCodigos(Array.isArray(body.codigos) ? body.codigos : []) : []
      if (!validos.length) {
        await admin.from('suscripciones').delete().eq('id', id)
        return responder({ ok: true, equipos: [] })
      }
      const p256dh = String(s.keys?.p256dh ?? '')
      const auth = String(s.keys?.auth ?? '')
      if (!p256dh || !auth || p256dh.length > 200 || auth.length > 100) return error('Suscripción inválida.')
      const { error: e } = await admin.from('suscripciones').upsert({ id, endpoint, p256dh, auth, equipos: validos.map((v) => v.equipoId), actualizado: new Date().toISOString() })
      if (e) throw e
      return responder({ ok: true, equipos: validos.map((v) => v.equipoId) })
    }

    return error('Acción desconocida')
  } catch (e) {
    console.error(e)
    return error('Hubo un problema en el servidor. Probá de nuevo en un rato.', 500)
  }
})
