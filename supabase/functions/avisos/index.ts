// Envío de notificaciones (push) a los celulares de las familias.
// La llaman:
//  - la base de datos, cuando se publica o cambia un comunicado, una citación o un álbum (accion "cambio");
//  - la tarea diaria, para recordar los partidos de mañana (accion "recordatorios");
//  - coordinación o el entrenador desde la app de gestión (accion "recordar"), con su sesión.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import webpush from 'npm:web-push@3.6.7'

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
const LINK = 'https://club-atletico-familias.vercel.app/familias.html'

const secretos = new Map<string, string>()
async function secreto(nombre: string) {
  if (!secretos.has(nombre)) {
    const { data } = await admin.rpc('leer_secreto', { nombre })
    if (data) secretos.set(nombre, String(data))
  }
  return secretos.get(nombre) ?? ''
}

function hoyAR(dias = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(Date.now() + dias * 86400000))
}
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const fechaCorta = (f: string) => {
  const [y, m, d] = f.split('-').map(Number)
  return `${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d}/${m}`
}

type Datos = Record<string, any>
async function contexto() {
  const [{ data: cfg }, { data: divs }] = await Promise.all([
    admin.from('config').select('data').eq('id', 'club').maybeSingle(),
    admin.from('divisiones').select('id, data'),
  ])
  const config = (cfg?.data ?? {}) as Datos
  const equipo = (id: string) => {
    const i = id.lastIndexOf('-')
    const d = (divs ?? []).find((x: any) => x.id === id.slice(0, i))
    return `${d?.data.nombre ?? ''} ${id.slice(i + 1)}`.trim()
  }
  const competicion = (id: string) => (config.competiciones ?? []).find((c: any) => c.id === id)?.nombre ?? ''
  return { club: String(config.clubNombre ?? 'Club'), equipo, competicion }
}

/** Manda una notificación a los celulares que siguen esas categorías (null = todo el club). */
async function enviar(equipos: string[] | null, aviso: { title: string; body: string; tag?: string }) {
  const [pub, priv] = await Promise.all([secreto('vapid_publico'), secreto('vapid_privado')])
  if (!pub || !priv) return { enviados: 0, error: 'faltan claves' }
  webpush.setVapidDetails(LINK, pub, priv)
  let q = admin.from('suscripciones').select('id, endpoint, p256dh, auth').limit(5000)
  if (equipos) q = q.overlaps('equipos', equipos)
  const { data: subs } = await q
  const payload = JSON.stringify({ ...aviso, url: LINK })
  let enviados = 0
  const vencidas: string[] = []
  const lista = subs ?? []
  for (let i = 0; i < lista.length; i += 50) {
    await Promise.all(lista.slice(i, i + 50).map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: 'high' })
        enviados++
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) vencidas.push(s.id)
        else console.warn('push', e?.statusCode, e?.body ?? e?.message)
      }
    }))
  }
  if (vencidas.length) await admin.from('suscripciones').delete().in('id', vencidas)
  return { enviados, borradas: vencidas.length }
}

async function sinConfirmar(c: Datos) {
  const { data } = await admin.from('respuestas').select('id').like('id', `${c.id}|%`)
  const respondidos = new Set((data ?? []).map((r: any) => String(r.id).split('|')[1]))
  return (c.citados ?? []).filter((j: string) => !respondidos.has(j)).length
}

const detalle = (c: Datos) => [`${fechaCorta(c.fecha)} ${c.hora} h`, c.lugar, c.micro ? `micro ${c.microHora ? `sale ${c.microHora} h` : 'del club'}` : ''].filter(Boolean).join(' · ')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return error('Método no permitido', 405)
  let body: Datos
  try { body = await req.json() } catch { return error('Pedido inválido') }

  try {
    // ---- Pedido desde la app de gestión (con sesión de coordinación o del entrenador) ----
    if (body.accion === 'recordar') {
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      const { data: quien } = await admin.auth.getUser(token)
      if (!quien?.user) return error('Sesión vencida. Volvé a ingresar.', 401)
      const { data: yo } = await admin.from('perfiles').select('rol, equipos, activo').eq('id', quien.user.id).single()
      const { data: fila } = await admin.from('citaciones').select('data').eq('id', String(body.citacionId ?? '')).maybeSingle()
      const c = fila?.data as Datos | undefined
      if (!c) return error('No se encontró la citación.', 404)
      const permitido = yo?.activo && (yo.rol === 'coordinacion' || (yo.rol === 'entrenador' && (yo.equipos ?? []).includes(c.equipoId)))
      if (!permitido) return error('No tenés permiso para esta categoría.', 403)
      const ctx = await contexto()
      const faltan = await sinConfirmar(c)
      const r = await enviar([c.equipoId], {
        title: `⏰ ${ctx.equipo(c.equipoId)}: confirmá el transporte`,
        body: `${ctx.competicion(c.competicionId)} vs ${c.rival} · ${detalle(c)}. ${faltan ? `Faltan ${faltan} por confirmar.` : ''}`.trim(),
        tag: `cit-${c.id}`,
      })
      return responder(r)
    }

    // ---- El resto lo llama el propio servidor (base de datos o tarea diaria) ----
    const esperado = await secreto('avisos_secreto')
    if (!esperado || req.headers.get('x-avisos') !== esperado) return error('No autorizado', 401)
    const ctx = await contexto()

    if (body.accion === 'recordatorios') {
      const manana = hoyAR(1)
      const { data } = await admin.from('citaciones').select('data').filter('data->>fecha', 'eq', manana)
      const resultados = []
      for (const f of data ?? []) {
        const c = f.data as Datos
        if (c.suspendida) continue
        const faltan = await sinConfirmar(c)
        if (!faltan) continue
        resultados.push(await enviar([c.equipoId], {
          title: `⏰ Mañana juega ${ctx.equipo(c.equipoId)}`,
          body: `${ctx.competicion(c.competicionId)} vs ${c.rival} · ${detalle(c)}. ¿Ya confirmaste cómo va tu hijo?`,
          tag: `cit-${c.id}`,
        }))
      }
      return responder({ citaciones: resultados.length, resultados })
    }

    if (body.accion === 'cambio') {
      const n = body.nuevo as Datos | null
      const v = body.viejo as Datos | null
      if (!n) return responder({ ok: true })
      const para = (eqs: string[] | undefined) => (eqs?.length ? eqs : null)

      if (body.tabla === 'comunicados' && body.op === 'INSERT') {
        return responder(await enviar(para(n.equipos), { title: `📢 ${n.titulo}`, body: String(n.texto ?? '').slice(0, 160) || ctx.club, tag: `com-${n.id}` }))
      }
      if (body.tabla === 'albumes' && body.op === 'INSERT') {
        return responder(await enviar(para(n.equipos), { title: '📸 Fotos nuevas', body: `${n.titulo} (${(n.fotos ?? []).length} fotos)`, tag: `alb-${n.id}` }))
      }
      if (body.tabla === 'citaciones') {
        const eq = ctx.equipo(n.equipoId)
        const tag = `cit-${n.id}`
        if (body.op === 'INSERT') {
          if (n.fecha < hoyAR()) return responder({ ok: true })
          return responder(await enviar([n.equipoId], {
            title: `📋 Citación ${eq} · ${ctx.competicion(n.competicionId)}`,
            body: `vs ${n.rival} · ${detalle(n)}. Entrá para ver la lista${n.micro ? ' y confirmar el transporte' : ''}.`,
            tag,
          }))
        }
        if (!v) return responder({ ok: true })
        if (!v.suspendida && n.suspendida) {
          return responder(await enviar([n.equipoId], { title: `⚠️ Partido suspendido`, body: `${eq} vs ${n.rival} del ${fechaCorta(n.fecha)}.`, tag }))
        }
        if (v.suspendida && !n.suspendida) {
          return responder(await enviar([n.equipoId], { title: `✅ Se juega: ${eq} vs ${n.rival}`, body: detalle(n), tag }))
        }
        if (n.resultado && JSON.stringify(n.resultado) !== JSON.stringify(v.resultado)) {
          return responder(await enviar([n.equipoId], { title: `🏆 Resultado ${eq}`, body: `${eq} ${n.resultado.favor} - ${n.resultado.contra} ${n.rival} (${ctx.competicion(n.competicionId)})`, tag: `res-${n.id}` }))
        }
        const campos = ['fecha', 'hora', 'presentacion', 'lugar', 'micro', 'microHora', 'microLugar']
        if (n.fecha >= hoyAR() && !n.suspendida && campos.some((k) => v[k] !== n[k])) {
          return responder(await enviar([n.equipoId], { title: `🔄 Cambió la citación de ${eq}`, body: `vs ${n.rival} · ${detalle(n)}`, tag }))
        }
      }
      return responder({ ok: true })
    }

    return error('Acción desconocida')
  } catch (e) {
    console.error(e)
    return error('Error del servidor', 500)
  }
})
