import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Transporte } from '../data/types'
import { DIAS, fechaLarga, pesos } from '../lib/util'
import { api, ErrorApi, modoPrueba, normalizar, type CitacionF, type Datos, type EquipoF } from './api'
import { activarAvisos, desactivarAvisos, estadoAvisos, sincronizarAvisos, type EstadoAvisos } from './avisos'

// ---------- estado guardado en el celular ----------
interface Guardado {
  codigos: string[]
  activo?: string // equipoId elegido
  dni: Record<string, string> // jugadorId → 3 últimos del DNI ya verificados
  misChicos: string[] // jugadores que la familia marcó como propios
  cache?: Datos
}
const KEY = 'familias-v1'
const VERSION = 2 // subir cuando cambie el formato de los datos guardados
const leer = (): Guardado => {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const actual = g.version === VERSION
    return { codigos: Array.isArray(g.codigos) ? g.codigos : [], dni: g.dni ?? {}, misChicos: g.misChicos ?? [], activo: g.activo, cache: actual ? normalizar(g.cache) : undefined }
  } catch { return { codigos: [], dni: {}, misChicos: [] } }
}
const guardar = (g: Guardado) => { try { localStorage.setItem(KEY, JSON.stringify({ ...g, version: VERSION })) } catch { /* sin espacio: se pierde la copia */ } }
/** Borra la copia guardada de los datos (deja los códigos y los DNI verificados). */
export function borrarCopia() {
  try { const g = JSON.parse(localStorage.getItem(KEY) ?? '{}'); delete g.cache; localStorage.setItem(KEY, JSON.stringify(g)) } catch { try { localStorage.removeItem(KEY) } catch { /* nada */ } }
}

// ---------- utilidades ----------
const TRANSPORTE: Record<Transporte, { texto: string; icono: string }> = {
  micro: { texto: 'Va en el micro', icono: '🚌' },
  propio: { texto: 'Va por su cuenta', icono: '🚗' },
  no: { texto: 'No va', icono: '❌' },
}
const CONDICION: Record<string, string> = { local: 'Local', visitante: 'Visitante', neutral: 'Neutral' }

/** Link de WhatsApp. Acepta números argentinos como "11 5555-5555" o "+54 9 11…". */
export function linkWhatsApp(numero: string, texto: string) {
  let d = numero.replace(/\D/g, '')
  if (!d) return ''
  if (!d.startsWith('54')) d = '549' + d.replace(/^0/, '')
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`
}
const linkMapa = (dir: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir)}`
const linkInstagram = (x: string) => (x.startsWith('http') ? x : `https://instagram.com/${x.replace(/^@/, '')}`)
const linkFacebook = (x: string) => (x.startsWith('http') ? x : `https://${x.replace(/^\/+/, '')}`)

function Escudo({ src, className = '' }: { src?: string; className?: string }) {
  return <img src={src || './escudo.svg'} alt="Escudo del club" className={`object-contain ${className}`} />
}
function Boton({ v = 'rojo', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { v?: 'rojo' | 'oscuro' | 'blanco' }) {
  const c = { rojo: 'bg-rojo active:bg-rojo-osc text-white', oscuro: 'bg-panel-2 border border-borde text-white', blanco: 'bg-white text-negro' }[v]
  return <button {...p} className={`${c} rounded-xl px-4 py-3 font-semibold disabled:opacity-40 ${className}`} />
}
function Tarjeta({ children, className = '', ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={`bg-panel border border-borde rounded-2xl p-4 ${className}`}>{children}</div>
}
function Chip({ children, tono = 'gris' }: { children: ReactNode; tono?: 'gris' | 'rojo' | 'blanco' | 'amarillo' | 'verde' }) {
  const t = { gris: 'bg-panel-2 text-tenue border-borde', rojo: 'bg-rojo/20 text-rojo-claro border-rojo/50', blanco: 'bg-white text-negro border-white', amarillo: 'bg-amber-400/15 text-amber-300 border-amber-400/40', verde: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' }[tono]
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold ${t}`}>{children}</span>
}
function Hoja({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center" onClick={onClose}>
      <div className="bg-panel border-t border-borde w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="text-lg font-bold leading-tight">{titulo}</h2>
          <button onClick={onClose} className="text-tenue text-3xl leading-none -mt-1" aria-label="Cerrar">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ---------- App ----------
type Seccion = 'inicio' | 'agenda' | 'partidos' | 'tienda'

export default function App() {
  const [g, setG] = useState<Guardado>(leer)
  const [datos, setDatos] = useState<Datos | undefined>(g.cache)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [seccion, setSeccion] = useState<Seccion>('inicio')
  const [agregar, setAgregar] = useState(false)

  const actualizarG = useCallback((f: (x: Guardado) => Guardado) => setG((x) => { const n = f(x); guardar(n); return n }), [])

  const cargar = useCallback(async () => {
    const codigos = leer().codigos
    if (!codigos.length) return
    setCargando(true)
    try {
      const d = await api.datos(codigos)
      setDatos(d)
      setError('')
      // Códigos que dejaron de valer (el club los cambió).
      const validos = d.equipos.map((e) => e.codigo)
      actualizarG((x) => ({ ...x, cache: d, codigos: x.codigos.filter((c) => validos.includes(c.toUpperCase())), activo: d.equipos.some((e) => e.equipoId === x.activo) ? x.activo : d.equipos[0]?.equipoId }))
      if (!d.equipos.length) setError('El código de tu categoría cambió. Pedile el nuevo al entrenador.')
      void sincronizarAvisos(validos)
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se pudieron cargar las novedades.')
    } finally {
      setCargando(false)
    }
  }, [actualizarG])

  // Antes de entrar: nombre y escudo del club para la pantalla de ingreso.
  const [clubPublico, setClubPublico] = useState<Datos['club'] | undefined>()
  useEffect(() => {
    if (!leer().codigos.length) api.datos([]).then((d) => setClubPublico(d.club)).catch(() => {})
  }, [])

  useEffect(() => {
    void cargar()
    const alVolver = () => { if (document.visibilityState === 'visible') void cargar() }
    document.addEventListener('visibilitychange', alVolver)
    const mensaje = (e: MessageEvent) => { if (e.data === 'actualizar') void cargar() }
    navigator.serviceWorker?.addEventListener('message', mensaje)
    return () => { document.removeEventListener('visibilitychange', alVolver); navigator.serviceWorker?.removeEventListener('message', mensaje) }
  }, [cargar])

  const entrar = async (codigo: string) => {
    const r = await api.entrar(codigo)
    actualizarG((x) => ({ ...x, codigos: [...new Set([...x.codigos, r.codigo])], activo: r.equipoId }))
    setAgregar(false)
    await cargar()
  }

  if (!g.codigos.length || !datos) return <Ingreso club={datos?.club ?? g.cache?.club ?? clubPublico}onEntrar={entrar} error={error} cargando={cargando && !!g.codigos.length} />

  const equipo = datos.equipos.find((e) => e.equipoId === g.activo) ?? datos.equipos[0]
  return (
    <div className="min-h-screen flex flex-col max-w-lg mx-auto">
      <header className="bg-negro border-b-4 border-rojo sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center gap-3">
        <Escudo src={datos.club.escudo} className="w-11 h-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="font-black uppercase tracking-wide truncate leading-tight">{datos.club.nombre}</div>
          {datos.equipos.length > 1 ? (
            <select value={equipo?.equipoId} onChange={(e) => actualizarG((x) => ({ ...x, activo: e.target.value }))} className="!py-0.5 !px-2 !text-sm !w-auto mt-0.5" aria-label="Categoría">
              {datos.equipos.map((e) => <option key={e.equipoId} value={e.equipoId}>{e.nombre}</option>)}
            </select>
          ) : <div className="text-sm text-rojo-claro font-semibold truncate">{equipo?.nombre}</div>}
        </div>
        <button onClick={() => void cargar()} className={`text-tenue text-xl px-2 ${cargando ? 'animate-spin' : ''}`} aria-label="Actualizar">↻</button>
      </header>
      {modoPrueba && <div className="bg-amber-400/15 text-amber-200 text-xs text-center py-1">Modo prueba: datos de ejemplo</div>}
      {error && <div className="bg-amber-400/15 border-b border-amber-400/40 text-amber-200 text-sm px-4 py-2">{error}</div>}

      <main className="flex-1 px-4 py-4 pb-28">
        {equipo && seccion === 'inicio' && <Inicio d={datos} eq={equipo} g={g} irA={setSeccion} onAgregar={() => setAgregar(true)} onSalir={(codigo) => actualizarG((x) => ({ ...x, codigos: x.codigos.filter((c) => c !== codigo) }))} />}
        {equipo && seccion === 'agenda' && <Agenda d={datos} eq={equipo} g={g} actualizarG={actualizarG} recargar={cargar} />}
        {equipo && seccion === 'partidos' && <Partidos d={datos} eq={equipo} />}
        {seccion === 'tienda' && <Tienda d={datos} eq={equipo} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 bg-negro/95 backdrop-blur border-t border-borde z-40 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-lg mx-auto grid grid-cols-4">
          {([['inicio', '🏠', 'Inicio'], ['agenda', '📅', 'Agenda'], ['partidos', '🏆', 'Partidos'], ['tienda', '🛍️', 'Tienda']] as const).map(([id, icono, texto]) => (
            <button key={id} onClick={() => { setSeccion(id); window.scrollTo(0, 0) }} className={`py-2 flex flex-col items-center text-[11px] font-semibold ${seccion === id ? 'text-rojo-claro' : 'text-tenue'}`} aria-current={seccion === id ? 'page' : undefined}>
              <span className="text-xl leading-none mb-0.5" aria-hidden>{icono}</span>{texto}
            </button>
          ))}
        </div>
      </nav>

      {agregar && <Hoja titulo="Agregar otra categoría" onClose={() => setAgregar(false)}><FormCodigo onEntrar={entrar} /></Hoja>}
    </div>
  )
}

// ---------- Ingreso ----------
function Ingreso({ club, onEntrar, error, cargando }: { club?: Datos['club']; onEntrar: (c: string) => Promise<void>; error: string; cargando: boolean }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-10 max-w-sm mx-auto text-center">
      <Escudo src={club?.escudo} className="w-28 h-28 mb-4" />
      <h1 className="text-2xl font-black uppercase tracking-wide">{club?.nombre ?? 'Club'}</h1>
      <p className="text-tenue mb-8">App para las familias</p>
      {cargando ? <p className="text-tenue">Cargando…</p> : <div className="w-full text-left">
        {error && <p className="text-amber-300 text-sm mb-3">{error}</p>}
        <FormCodigo onEntrar={onEntrar} />
      </div>}
      <p className="text-xs text-tenue mt-8">El código de tu categoría te lo pasa el entrenador por el grupo de WhatsApp.</p>
    </div>
  )
}

function FormCodigo({ onEntrar }: { onEntrar: (c: string) => Promise<void> }) {
  const [codigo, setCodigo] = useState('')
  const [msg, setMsg] = useState('')
  const [enviando, setEnviando] = useState(false)
  return (
    <form onSubmit={async (e) => {
      e.preventDefault()
      setEnviando(true)
      setMsg('')
      try { await onEntrar(codigo) } catch (err) { setMsg(err instanceof Error ? err.message : 'No se pudo entrar.') } finally { setEnviando(false) }
    }}>
      <label htmlFor="codigo">Código de la categoría</label>
      <input id="codigo" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Ej.: 2014-K7P2Q" autoCapitalize="characters" autoComplete="off" className="text-center text-lg tracking-wider font-bold" />
      {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
      <Boton type="submit" className="w-full mt-3" disabled={codigo.trim().length < 4 || enviando}>{enviando ? 'Entrando…' : 'Entrar'}</Boton>
    </form>
  )
}

// ---------- Inicio ----------
function Inicio({ d, eq, g, irA, onAgregar, onSalir }: { d: Datos; eq: EquipoF; g: Guardado; irA: (s: Seccion) => void; onAgregar: () => void; onSalir: (codigo: string) => void }) {
  const proxima = d.citaciones.find((c) => c.equipoId === eq.equipoId && c.fecha >= d.hoy && !c.suspendida)
  const coms = d.comunicados.filter((c) => !c.equipos.length || c.equipos.includes(eq.equipoId))
  return (
    <div className="flex flex-col gap-4">
      {eq.foto && <Portada eq={eq} />}
      <Avisos d={d} codigos={g.codigos} />
      <Carrusel d={d} eq={eq} />
      {proxima && (
        <button onClick={() => irA('agenda')} className="text-left">
          <Tarjeta className="border-rojo! bg-gradient-to-br from-rojo/25 to-panel">
            <div className="text-xs font-bold text-rojo-claro uppercase tracking-wide mb-1">Próximo partido</div>
            <div className="text-lg font-black">{eq.nombre.split(' ').pop()} vs {proxima.rival}</div>
            <div className="text-sm">{fechaLarga(proxima.fecha)} · {proxima.hora} h · {proxima.competicion}</div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Chip tono={proxima.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[proxima.condicion]}</Chip>
              {proxima.micro && <Chip>🚌 Hay micro</Chip>}
              {proxima.citados.filter((c) => g.misChicos.includes(c.id)).map((c) => (
                <Chip key={c.id} tono={c.estado ? 'verde' : 'amarillo'}>{c.nombre.split(',')[1]?.trim() ?? c.nombre}: {c.estado ? TRANSPORTE[c.estado].texto : 'falta confirmar'}</Chip>
              ))}
            </div>
            <div className="text-sm text-rojo-claro font-semibold mt-2">Ver citación y confirmar →</div>
          </Tarjeta>
        </button>
      )}

      <section>
        <h2 className="font-bold text-lg mb-2">📢 Comunicados</h2>
        {!coms.length && <p className="text-tenue text-sm">Todavía no hay comunicados.</p>}
        <div className="flex flex-col gap-2">{coms.map((c) => <ComunicadoF key={c.id} c={c} d={d} />)}</div>
      </section>

      <InfoClub d={d} eq={eq} />

      <section className="text-center text-sm text-tenue">
        <div className="mb-2">Categorías en este celular: {d.equipos.map((e) => e.nombre).join(', ')}</div>
        <div className="flex justify-center gap-2">
          <Boton v="oscuro" className="text-sm py-2!" onClick={onAgregar}>+ Agregar otra categoría</Boton>
          <Boton v="oscuro" className="text-sm py-2!" onClick={() => { if (confirm(`¿Quitar ${eq.nombre} de este celular?`)) onSalir(eq.codigo) }}>Quitar {eq.nombre.split(' ').pop()}</Boton>
        </div>
      </section>
    </div>
  )
}

function Portada({ eq }: { eq: EquipoF }) {
  const [ver, setVer] = useState(false)
  return (
    <>
      <button onClick={() => setVer(true)} className="relative rounded-2xl overflow-hidden border border-borde -mx-1">
        <img src={eq.foto} alt={`Plantel ${eq.nombre}`} className="w-full aspect-[16/9] object-cover" />
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 to-transparent px-3 pt-10 pb-2 text-left">
          <div className="text-xs text-rojo-claro font-bold uppercase tracking-wide">Nuestro plantel</div>
          <div className="text-xl font-black">{eq.nombre}</div>
        </div>
      </button>
      {ver && <Visor src={eq.foto!} titulo={`Plantel ${eq.nombre}`} onClose={() => setVer(false)} />}
    </>
  )
}

function ComunicadoF({ c, d }: { c: Datos['comunicados'][number]; d: Datos }) {
  const [abierto, setAbierto] = useState(false)
  const largo = c.texto.length > 220
  return (
    <Tarjeta className={c.fijado ? 'border-rojo/60!' : ''}>
      <div className="flex flex-wrap gap-1.5 items-center text-xs text-tenue mb-1">
        {c.fijado && <Chip tono="rojo">📌 Importante</Chip>}
        <span>{new Date(c.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}</span>
        <span>· {c.equipos.length ? c.equipos.map((x) => d.equipos.find((e) => e.equipoId === x)?.nombre).filter(Boolean).join(', ') : 'Todo el club'}</span>
      </div>
      <h3 className="font-bold text-base leading-snug">{c.titulo}</h3>
      {c.texto && <p className={`text-sm text-zinc-300 whitespace-pre-line mt-1 ${!abierto && largo ? 'line-clamp-4' : ''}`}>{c.texto}</p>}
      {largo && <button className="text-rojo-claro text-sm font-semibold mt-1" onClick={() => setAbierto(!abierto)}>{abierto ? 'Ver menos' : 'Ver más'}</button>}
      {c.imagen && <img src={c.imagen} alt="" className="w-full rounded-xl mt-2" loading="lazy" />}
    </Tarjeta>
  )
}

function InfoClub({ d, eq }: { d: Datos; eq: EquipoF }) {
  const c = d.club.contacto
  return (
    <Tarjeta>
      <h2 className="font-bold text-lg mb-2">ℹ️ {eq.nombre}</h2>
      {eq.horarios.length > 0 && <>
        <div className="text-xs text-tenue uppercase font-bold mb-1">Entrenamientos</div>
        <ul className="text-sm mb-3">{eq.horarios.map((h, i) => <li key={i}><b>{DIAS[h.dia]}</b> {h.desde} a {h.hasta} h · <span className="text-tenue">{h.cancha}</span></li>)}</ul>
      </>}
      {eq.entrenadores.length > 0 && <>
        <div className="text-xs text-tenue uppercase font-bold mb-1">Entrenadores</div>
        <ul className="text-sm mb-3 flex flex-col gap-1">
          {eq.entrenadores.map((e, i) => (
            <li key={i} className="flex items-center justify-between gap-2">
              <span>{e.nombre}</span>
              {e.telefono && <a href={linkWhatsApp(e.telefono, `Hola ${e.nombre}, soy familia de la categoría ${eq.nombre}.`)} target="_blank" rel="noreferrer" className="text-emerald-300 font-semibold text-sm">WhatsApp</a>}
            </li>
          ))}
        </ul>
      </>}
      <div className="text-xs text-tenue uppercase font-bold mb-1">El club</div>
      <div className="flex flex-wrap gap-2">
        {c.whatsapp && <a className="bg-emerald-600 rounded-xl px-3 py-2 text-sm font-semibold" href={linkWhatsApp(c.whatsapp, 'Hola, quería hacer una consulta.')} target="_blank" rel="noreferrer">WhatsApp del club</a>}
        {c.direccion && <a className="bg-panel-2 border border-borde rounded-xl px-3 py-2 text-sm font-semibold" href={linkMapa(c.direccion)} target="_blank" rel="noreferrer">📍 {c.direccion}</a>}
        {c.instagram && <a className="bg-panel-2 border border-borde rounded-xl px-3 py-2 text-sm font-semibold" href={linkInstagram(c.instagram)} target="_blank" rel="noreferrer">Instagram</a>}
        {c.facebook && <a className="bg-panel-2 border border-borde rounded-xl px-3 py-2 text-sm font-semibold" href={linkFacebook(c.facebook)} target="_blank" rel="noreferrer">Facebook</a>}
        {!c.whatsapp && !c.direccion && !c.instagram && !c.facebook && <span className="text-sm text-tenue">Pronto vas a ver acá los datos de contacto.</span>}
      </div>
    </Tarjeta>
  )
}

// ---------- Avisos ----------
function Avisos({ d, codigos }: { d: Datos; codigos: string[] }) {
  const [estado, setEstado] = useState<EstadoAvisos | null>(null)
  const [ayuda, setAyuda] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { estadoAvisos().then(setEstado).catch(() => setEstado('no-soportado')) }, [])
  if (!estado || estado === 'no-soportado') return null
  if (estado === 'activos') {
    return (
      <div className="flex items-center justify-between text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
        <span>🔔 Avisos activados</span>
        <button className="text-tenue text-xs underline" onClick={async () => { if (confirm('¿Dejar de recibir avisos en este celular?')) { await desactivarAvisos(); setEstado('pendiente') } }}>Desactivar</button>
      </div>
    )
  }
  return (
    <Tarjeta className="border-amber-400/50! bg-amber-400/10">
      <div className="font-bold">🔔 Recibí los avisos del club</div>
      <p className="text-sm text-zinc-300 mt-1">Citaciones nuevas, partidos suspendidos, resultados y comunicados, directo en tu celular.</p>
      {estado === 'instalar-iphone' && <>
        <p className="text-sm mt-2">En iPhone, primero agregá la app a la pantalla de inicio y abrila desde ahí:</p>
        <ol className="text-sm list-decimal pl-5 mt-1 text-zinc-300">
          <li>Tocá <b>Compartir</b> (el cuadrado con la flecha ↑) abajo en Safari.</li>
          <li>Elegí <b>“Agregar a pantalla de inicio”</b>.</li>
          <li>Abrí la app desde el ícono nuevo y tocá acá <b>Activar avisos</b>.</li>
        </ol>
      </>}
      {estado === 'bloqueados' && <>
        <p className="text-sm mt-2">Los avisos están bloqueados para esta app. Para habilitarlos:</p>
        <button className="text-sm underline text-amber-200" onClick={() => setAyuda(!ayuda)}>{ayuda ? 'Ocultar' : 'Ver cómo'}</button>
        {ayuda && <ul className="text-sm list-disc pl-5 mt-1 text-zinc-300">
          <li><b>Android:</b> mantené apretado el ícono de la app → Información de la app → Notificaciones → Permitir.</li>
          <li><b>iPhone:</b> Ajustes → Notificaciones → buscá la app del club → Permitir notificaciones.</li>
        </ul>}
      </>}
      {estado === 'pendiente' && <Boton className="w-full mt-3" disabled={ocupado || (!d.vapid && !modoPrueba)} onClick={async () => {
        setOcupado(true); setMsg('')
        try { setEstado(await activarAvisos(codigos, d.vapid ?? '')) } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudieron activar los avisos.') } finally { setOcupado(false) }
      }}>{ocupado ? 'Activando…' : 'Activar avisos'}</Boton>}
      {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
    </Tarjeta>
  )
}

// ---------- Agenda ----------
function Agenda({ d, eq, g, actualizarG, recargar }: { d: Datos; eq: EquipoF; g: Guardado; actualizarG: (f: (x: Guardado) => Guardado) => void; recargar: () => Promise<void> }) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const items = useMemo(() => {
    const cits = d.citaciones.filter((c) => c.equipoId === eq.equipoId && c.fecha >= d.hoy).map((c) => ({ tipo: 'cit' as const, fecha: c.fecha, hora: c.hora, c }))
    const evs = d.eventos.filter((e) => e.fecha >= d.hoy && (!e.equipos.length || e.equipos.includes(eq.equipoId))).map((e) => ({ tipo: 'ev' as const, fecha: e.fecha, hora: e.hora, e }))
    return [...cits, ...evs].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
  }, [d, eq])
  const cit = d.citaciones.find((c) => c.id === abierta)
  let ultimaFecha = ''
  return (
    <>
      <h1 className="text-xl font-black mb-3">Agenda · {eq.nombre}</h1>
      <Carrusel d={d} eq={eq} compacto />
      {!items.length && <p className="text-tenue mt-3">No hay actividades próximas.</p>}
      <div className="flex flex-col gap-2">
        {items.map((it) => {
          const titulo = it.fecha !== ultimaFecha ? <div className="text-sm font-bold text-rojo-claro mt-2">{fechaLarga(it.fecha)}{it.fecha === d.hoy ? ' · HOY' : ''}</div> : null
          ultimaFecha = it.fecha
          if (it.tipo === 'cit') {
            const c = it.c
            const mios = c.citados.filter((x) => g.misChicos.includes(x.id))
            return (
              <div key={c.id}>
                {titulo}
                <button className="w-full text-left" onClick={() => setAbierta(c.id)}>
                  <Tarjeta className={`p-3! ${c.suspendida ? 'opacity-60' : 'border-rojo/50!'}`}>
                    <div className="flex flex-wrap gap-1.5 items-center text-xs mb-1">
                      <span className="font-bold">{c.hora} h</span>
                      <Chip tono="rojo">{c.competicion || 'Partido'}</Chip>
                      <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
                      {c.micro && <Chip>🚌 Micro</Chip>}
                      {c.suspendida && <Chip tono="amarillo">Suspendido</Chip>}
                    </div>
                    <div className="font-bold">vs {c.rival}</div>
                    <div className="text-sm text-tenue">{c.citados.length} citados{c.lugar ? ` · ${c.lugar}` : ''}</div>
                    {mios.map((m) => <div key={m.id} className={`text-sm mt-1 ${m.estado ? 'text-emerald-300' : 'text-amber-300'}`}>{m.nombre}: {m.estado ? `${TRANSPORTE[m.estado].icono} ${TRANSPORTE[m.estado].texto}` : 'falta confirmar'}</div>)}
                    {!c.suspendida && <div className="text-sm text-rojo-claro font-semibold mt-1">Ver citación →</div>}
                  </Tarjeta>
                </button>
              </div>
            )
          }
          const e = it.e
          return (
            <div key={e.id}>
              {titulo}
              <Tarjeta className="p-3!">
                <div className="text-xs text-tenue mb-0.5"><b className="text-white">{e.hora}{e.horaFin ? `–${e.horaFin}` : ''} h</b> · {e.tipo === 'partido' ? 'Partido' : e.tipo === 'torneo' ? 'Torneo' : e.tipo === 'reunion' ? 'Reunión' : 'Actividad'}</div>
                <div className="font-semibold">{e.tipo === 'partido' ? `vs ${e.rival}` : e.titulo || 'Actividad'}</div>
                {(e.lugar || e.notas) && <div className="text-sm text-tenue">{[e.lugar, e.notas].filter(Boolean).join(' · ')}</div>}
              </Tarjeta>
            </div>
          )
        })}
      </div>
      {cit && <DetalleCitacion c={cit} eq={eq} g={g} actualizarG={actualizarG} onClose={() => setAbierta(null)} recargar={recargar} />}
    </>
  )
}

function DetalleCitacion({ c, eq, g, actualizarG, onClose, recargar }: { c: CitacionF; eq: EquipoF; g: Guardado; actualizarG: (f: (x: Guardado) => Guardado) => void; onClose: () => void; recargar: () => Promise<void> }) {
  const [elegido, setElegido] = useState<string | null>(null)
  const jugador = c.citados.find((x) => x.id === elegido)
  const contar = (e: Transporte) => c.citados.filter((x) => x.estado === e).length
  const profe = eq.entrenadores.find((e) => e.telefono)
  return (
    <Hoja titulo={`${eq.nombre} vs ${c.rival}`} onClose={onClose}>
      <div className="flex flex-wrap gap-1.5 mb-2">
        <Chip tono="rojo">{c.competicion || 'Partido'}</Chip>
        <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
        {c.suspendida && <Chip tono="amarillo">Suspendido</Chip>}
      </div>
      <p><b>{fechaLarga(c.fecha)}</b> · partido {c.hora} h</p>
      {c.presentacion && <p className="text-sm">Presentarse a las <b>{c.presentacion} h</b></p>}
      {c.lugar && <a href={linkMapa(c.lugar)} target="_blank" rel="noreferrer" className="block text-sm text-rojo-claro underline mt-1">📍 {c.lugar}</a>}
      {c.micro && <p className="text-sm mt-1">🚌 Micro del club{c.microHora ? ` · sale ${c.microHora} h` : ''}{c.microLugar ? ` de ${c.microLugar}` : ''}</p>}
      {c.notas && <p className="text-sm text-zinc-300 bg-panel-2 rounded-xl p-3 mt-2 whitespace-pre-line">{c.notas}</p>}

      {!c.suspendida && <>
        <h3 className="font-bold mt-4 mb-1">Citados ({c.citados.length})</h3>
        <p className="text-xs text-tenue mb-2">Tocá el nombre de tu hijo para confirmar si va {c.micro ? 'en el micro, por su cuenta' : 'por su cuenta'} o si no va.</p>
        <div className="text-xs text-tenue mb-2 flex gap-3">{c.micro && <span>🚌 {contar('micro')}</span>}<span>🚗 {contar('propio')}</span><span>❌ {contar('no')}</span></div>
        <div className="border border-borde rounded-2xl divide-y divide-borde mb-3">
          {c.citados.map((x) => (
            <button key={x.id} onClick={() => setElegido(x.id)} className={`w-full flex items-center gap-2 px-3 py-3 text-left ${g.misChicos.includes(x.id) ? 'bg-rojo/10' : ''}`}>
              <span className="flex-1 font-medium">{x.nombre}{g.misChicos.includes(x.id) && <span className="text-rojo-claro text-xs font-bold"> · TU HIJO</span>}</span>
              <span className="text-sm">{x.estado ? TRANSPORTE[x.estado].icono : <span className="text-tenue text-xs">sin confirmar</span>}</span>
            </button>
          ))}
        </div>
        {profe && <a href={linkWhatsApp(profe.telefono, `Hola ${profe.nombre}, te aviso por el partido de ${eq.nombre} del ${fechaLarga(c.fecha).toLowerCase()} contra ${c.rival}: `)} target="_blank" rel="noreferrer" className="block text-center bg-emerald-600 rounded-xl px-4 py-3 font-semibold">💬 Avisar al entrenador por WhatsApp</a>}
      </>}
      {jugador && <Responder c={c} eq={eq} jugador={jugador} g={g} actualizarG={actualizarG} onClose={() => setElegido(null)} recargar={recargar} profe={profe} />}
    </Hoja>
  )
}

function Responder({ c, eq, jugador, g, actualizarG, onClose, recargar, profe }: {
  c: CitacionF; eq: EquipoF; jugador: CitacionF['citados'][number]; g: Guardado; actualizarG: (f: (x: Guardado) => Guardado) => void
  onClose: () => void; recargar: () => Promise<void>; profe?: EquipoF['entrenadores'][number]
}) {
  const [dni, setDni] = useState(g.dni[jugador.id] ?? '')
  const [verificado, setVerificado] = useState(!!g.dni[jugador.id])
  const [estado, setEstado] = useState<Transporte | null>(jugador.estado)
  const [motivo, setMotivo] = useState('')
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [listo, setListo] = useState(false)
  const nombre = jugador.nombre.split(',')[1]?.trim() ?? jugador.nombre

  const verificar = async () => {
    setOcupado(true); setMsg('')
    try {
      await api.verificar(eq.codigo, c.id, jugador.id, dni)
      actualizarG((x) => ({ ...x, dni: { ...x.dni, [jugador.id]: dni }, misChicos: [...new Set([...x.misChicos, jugador.id])] }))
      setVerificado(true)
    } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo verificar.') } finally { setOcupado(false) }
  }
  const enviar = async () => {
    if (!estado) return
    setOcupado(true); setMsg('')
    try {
      await api.responder(eq.codigo, c.id, jugador.id, dni, estado, motivo)
      setListo(true)
      await recargar()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'No se pudo guardar.')
      if (e instanceof ErrorApi && /no coinciden/.test(e.message)) { setVerificado(false); actualizarG((x) => { const n = { ...x.dni }; delete n[jugador.id]; return { ...x, dni: n } }) }
    } finally { setOcupado(false) }
  }

  return (
    <Hoja titulo={jugador.nombre} onClose={onClose}>
      {listo ? (
        <div className="text-center">
          <div className="text-5xl mb-2">✅</div>
          <p className="mb-4">Listo, quedó confirmado: <b>{estado && TRANSPORTE[estado].texto}</b>.</p>
          {estado === 'no' && profe && <a href={linkWhatsApp(profe.telefono, `Hola ${profe.nombre}, ${nombre} no va a poder ir al partido del ${fechaLarga(c.fecha).toLowerCase()} contra ${c.rival}.${motivo ? ` Motivo: ${motivo}.` : ''}`)} target="_blank" rel="noreferrer" className="block bg-emerald-600 rounded-xl px-4 py-3 font-semibold mb-2">💬 Avisarle también al entrenador</a>}
          <Boton v="oscuro" className="w-full" onClick={onClose}>Cerrar</Boton>
        </div>
      ) : !verificado ? (
        <>
          <p className="text-sm mb-3">Para confirmar por {nombre}, poné los <b>3 últimos números de su DNI</b>. Lo pedimos una sola vez en este celular, así nadie más puede responder por tu hijo.</p>
          <input inputMode="numeric" maxLength={3} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="• • •" className="text-center text-2xl tracking-[0.5em] font-bold" autoFocus />
          {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
          <Boton className="w-full mt-3" disabled={dni.length !== 3 || ocupado} onClick={() => void verificar()}>{ocupado ? 'Verificando…' : 'Continuar'}</Boton>
        </>
      ) : (
        <>
          <p className="text-sm mb-3">¿Cómo va {nombre} al partido?</p>
          <div className="flex flex-col gap-2">
            {(Object.keys(TRANSPORTE) as Transporte[]).filter((t) => c.micro || t !== 'micro').map((t) => (
              <button key={t} onClick={() => setEstado(t)} className={`text-left rounded-xl border px-4 py-3 font-semibold ${estado === t ? 'bg-rojo border-rojo' : 'bg-panel-2 border-borde'}`}>{TRANSPORTE[t].icono} {TRANSPORTE[t].texto}</button>
            ))}
          </div>
          {estado === 'no' && <div className="mt-3"><label htmlFor="motivo">Motivo (opcional)</label><input id="motivo" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: está enfermo" /></div>}
          {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
          <Boton className="w-full mt-3" disabled={!estado || ocupado} onClick={() => void enviar()}>{ocupado ? 'Guardando…' : 'Confirmar'}</Boton>
        </>
      )}
    </Hoja>
  )
}

// ---------- Partidos ----------
function Partidos({ d, eq }: { d: Datos; eq: EquipoF }) {
  const [vista, setVista] = useState<'fixture' | 'resultados'>('fixture')
  const propias = d.citaciones.filter((c) => c.equipoId === eq.equipoId)
  const fixture = [
    ...propias.filter((c) => c.fecha >= d.hoy).map((c) => ({ id: c.id, fecha: c.fecha, hora: c.hora, rival: c.rival, condicion: c.condicion, comp: c.competicion, suspendido: c.suspendida })),
    ...d.eventos.filter((e) => e.tipo === 'partido' && e.fecha >= d.hoy && e.equipos.includes(eq.equipoId) && !propias.some((c) => c.fecha === e.fecha && c.rival === e.rival))
      .map((e) => ({ id: e.id, fecha: e.fecha, hora: e.hora, rival: e.rival, condicion: e.condicion, comp: '', suspendido: false })),
  ].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
  const resultados = propias.filter((c) => c.resultado).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const corto = eq.nombre.split(' ').pop()
  const [ver, setVer] = useState<{ src: string; titulo: string } | null>(null)
  return (
    <>
      <h1 className="text-xl font-black mb-3">Partidos · {eq.nombre}</h1>
      <div className="grid grid-cols-2 gap-1 bg-panel border border-borde rounded-xl p-1 mb-3">
        {(['fixture', 'resultados'] as const).map((v) => <button key={v} onClick={() => setVista(v)} className={`py-2 rounded-lg text-sm font-semibold ${vista === v ? 'bg-rojo' : 'text-tenue'}`}>{v === 'fixture' ? 'Fixture' : 'Resultados'}</button>)}
      </div>
      {vista === 'fixture' && <div className="flex flex-col gap-2">
        {eq.fixtures.length > 0 && <div className="grid grid-cols-2 gap-2 mb-1">
          {eq.fixtures.map((f) => (
            <button key={f.id} onClick={() => setVer({ src: f.imagen, titulo: f.titulo })} className="text-left bg-panel border border-borde rounded-2xl overflow-hidden">
              <img src={f.imagen} alt={f.titulo} loading="lazy" className="w-full aspect-[4/3] object-cover object-top" />
              <div className="p-2 text-sm font-semibold leading-tight">📋 {f.titulo}</div>
            </button>
          ))}
        </div>}
        {!fixture.length && <p className="text-tenue">No hay partidos programados.</p>}
        {fixture.map((p) => (
          <Tarjeta key={p.id} className={`p-3! flex items-center gap-3 ${p.suspendido ? 'opacity-60' : ''}`}>
            <div className="text-center w-14 shrink-0"><div className="text-xs text-tenue">{DIAS[new Date(p.fecha + 'T12:00').getDay()].slice(0, 3)}</div><div className="text-xl font-black">{Number(p.fecha.slice(8))}/{Number(p.fecha.slice(5, 7))}</div></div>
            <div className="min-w-0">
              <div className="font-bold truncate">{p.condicion === 'visitante' ? `${p.rival} vs ${corto}` : `${corto} vs ${p.rival}`}</div>
              <div className="text-xs text-tenue">{p.hora} h · {CONDICION[p.condicion] ?? ''}{p.comp ? ` · ${p.comp}` : ''}{p.suspendido ? ' · SUSPENDIDO' : ''}</div>
            </div>
          </Tarjeta>
        ))}
      </div>}
      {vista === 'resultados' && <div className="flex flex-col gap-2">
        {!resultados.length && <p className="text-tenue">Todavía no hay resultados cargados.</p>}
        {resultados.map((c) => {
          const r = c.resultado!
          const tono = r.favor > r.contra ? 'text-emerald-300' : r.favor < r.contra ? 'text-rojo-claro' : 'text-white'
          return (
            <Tarjeta key={c.id} className="p-3!">
              <div className="text-xs text-tenue mb-1">{fechaLarga(c.fecha)} · {c.competicion} · {CONDICION[c.condicion]}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold truncate">{corto}</span>
                <span className={`text-2xl font-black ${tono}`}>{r.favor} - {r.contra}</span>
                <span className="font-bold truncate text-right">{c.rival}</span>
              </div>
              {c.fotoResultado && <button onClick={() => setVer({ src: c.fotoResultado!, titulo: `${corto} ${r.favor}-${r.contra} ${c.rival}` })} className="block w-full mt-2">
                <img src={c.fotoResultado} alt="Foto del partido" loading="lazy" className="w-full aspect-[16/9] object-cover rounded-xl" />
              </button>}
            </Tarjeta>
          )
        })}
      </div>}
      <div className="mt-4"><Carrusel d={d} eq={eq} compacto /></div>
      {ver && <Visor src={ver.src} titulo={ver.titulo} onClose={() => setVer(null)} />}
    </>
  )
}

// ---------- Imágenes ----------
/** Imagen a pantalla completa (fixture, resultado, plantel). */
function Visor({ src, titulo, onClose }: { src: string; titulo?: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col" onClick={onClose}>
      <div className="flex justify-between items-center p-3 text-sm text-tenue pt-[max(0.75rem,env(safe-area-inset-top))]"><span className="truncate">{titulo}</span><button className="text-3xl leading-none text-white" aria-label="Cerrar">×</button></div>
      <div className="flex-1 overflow-auto flex items-center justify-center"><img src={src} alt={titulo ?? ''} className="max-w-full max-h-full object-contain" /></div>
      <p className="text-center text-xs text-tenue pb-[max(0.75rem,env(safe-area-inset-bottom))]">Para agrandar, usá dos dedos</p>
    </div>
  )
}

/** Propaganda del club que va rotando. */
function Carrusel({ d, eq, compacto }: { d: Datos; eq?: EquipoF; compacto?: boolean }) {
  const lista = d.banners.filter((b) => !b.equipos.length || (eq && b.equipos.includes(eq.equipoId)))
  const [i, setI] = useState(() => Math.floor(Math.random() * 1000))
  useEffect(() => {
    if (lista.length < 2) return
    const t = setInterval(() => setI((x) => x + 1), 5000)
    return () => clearInterval(t)
  }, [lista.length])
  if (!lista.length) return null
  const b = lista[i % lista.length]
  const img = <img src={b.imagen} alt={b.titulo || 'Propaganda del club'} className={`w-full object-cover ${compacto ? 'aspect-[3/1]' : 'aspect-[2/1]'}`} />
  return (
    <div className="rounded-2xl overflow-hidden border border-borde bg-panel relative">
      {b.link ? <a href={b.link} target="_blank" rel="noreferrer">{img}</a> : img}
      {b.titulo && !compacto && <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-6 pb-2 text-sm font-semibold">{b.titulo}</div>}
      {lista.length > 1 && <div className="absolute top-2 right-2 flex gap-1">{lista.map((x, k) => <span key={x.id} className={`w-1.5 h-1.5 rounded-full ${k === i % lista.length ? 'bg-white' : 'bg-white/40'}`} />)}</div>}
    </div>
  )
}

// ---------- Tienda ----------
function Tienda({ d, eq }: { d: Datos; eq?: EquipoF }) {
  const wa = d.club.contacto.whatsapp
  return (
    <>
      <h1 className="text-xl font-black mb-1">Tienda del club</h1>
      <p className="text-sm text-tenue mb-3">Consultá talles y disponibilidad por WhatsApp.</p>
      <div className="mb-3"><Carrusel d={d} eq={eq} compacto /></div>
      {!d.tienda.length && <p className="text-tenue">Todavía no hay productos.</p>}
      <div className="grid grid-cols-2 gap-2">
        {d.tienda.map((p) => (
          <Tarjeta key={p.id} className="p-0! overflow-hidden flex flex-col">
            {p.foto ? <img src={p.foto} alt={p.nombre} loading="lazy" className="w-full aspect-square object-cover" /> : <div className="w-full aspect-square bg-panel-2 flex items-center justify-center text-4xl">👕</div>}
            <div className="p-2.5 flex-1 flex flex-col">
              <div className="font-semibold text-sm leading-tight">{p.nombre}</div>
              <div className="text-lg font-black mt-0.5">{pesos(p.precio)}</div>
              {wa ? <a href={linkWhatsApp(wa, `Hola, quería consultar por: ${p.nombre} (${pesos(p.precio)}).`)} target="_blank" rel="noreferrer" className="mt-auto pt-2 text-center bg-emerald-600 rounded-lg py-2 text-sm font-semibold">Consultar</a>
                : <span className="mt-auto pt-2 text-xs text-tenue">Consultá en el club</span>}
            </div>
          </Tarjeta>
        ))}
      </div>
    </>
  )
}
