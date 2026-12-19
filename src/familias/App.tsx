import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Transporte } from '../data/types'
import { DIAS, DIAS_CORTO, MESES, fechaLarga, pesos } from '../lib/util'
import { Icono, IconoWhatsApp, type NombreIcono } from '../components/Icono'
import { compartirImagen, dibujarFormacion, nombreArchivo, separarNombre } from '../lib/formacion'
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
const TRANSPORTE: Record<Transporte, { texto: string; icono: NombreIcono }> = {
  micro: { texto: 'Va en el micro', icono: 'micro' },
  propio: { texto: 'Va por su cuenta', icono: 'auto' },
  no: { texto: 'No va', icono: 'no' },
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
const nombrePila = (n: string) => n.split(',')[1]?.trim() ?? n
const fechaDe = (f: string) => new Date(f + 'T12:00')
/** "Infantiles 2014" → "2014"; si no hay año, el nombre completo. */
const corto = (eq: EquipoF) => eq.nombre.match(/\d{4}/)?.[0] ?? eq.nombre
const iniciales = (s: string) => s.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter((w) => w.length > 2 || /\d/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || s.slice(0, 2).toUpperCase()

/** Cuánto falta para el partido, en palabras cortas. */
function faltan(fecha: string, hora: string, ahora: number) {
  const t = new Date(`${fecha}T${hora || '12:00'}`).getTime()
  const min = Math.round((t - ahora) / 60000)
  if (min <= -120) return { texto: 'Jugado', vivo: false }
  if (min <= 0) return { texto: 'En juego', vivo: true }
  if (min < 60) return { texto: `En ${min} min`, vivo: true }
  const hoy = new Date(ahora); hoy.setHours(12, 0, 0, 0)
  const dias = Math.round((fechaDe(fecha).getTime() - hoy.getTime()) / 86400000)
  if (dias === 0) return { texto: `Hoy · en ${Math.floor(min / 60)} h ${min % 60} min`, vivo: true }
  if (dias === 1) return { texto: 'Mañana', vivo: false }
  return { texto: `En ${dias} días`, vivo: false }
}
function useAhora(cada = 30000) {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => { const i = setInterval(() => setT(Date.now()), cada); return () => clearInterval(i) }, [cada])
  return t
}

// ---------- piezas visuales ----------
function Escudo({ src, className = '' }: { src?: string; className?: string }) {
  return <img src={src || './escudo.svg'} alt="Escudo del club" className={`object-contain ${className}`} />
}
function Boton({ v = 'rojo', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { v?: 'rojo' | 'oscuro' | 'blanco' }) {
  const c = {
    rojo: 'bg-gradient-to-b from-rojo to-rojo-osc text-white shadow-[0_8px_24px_-8px_rgb(212_17_47/.7)] active:scale-[.98]',
    oscuro: 'bg-panel-2 border border-borde text-white active:bg-borde',
    blanco: 'bg-white text-negro active:bg-zinc-200',
  }[v]
  return <button {...p} className={`${c} rounded-xl px-4 py-3 font-bold tracking-wide transition disabled:opacity-40 disabled:shadow-none ${className}`} />
}
function Tarjeta({ children, className = '', ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={`bg-panel border border-borde rounded-2xl p-4 ${className}`}>{children}</div>
}
function Chip({ children, tono = 'gris' }: { children: ReactNode; tono?: 'gris' | 'rojo' | 'blanco' | 'amarillo' | 'verde' }) {
  const t = { gris: 'bg-white/5 text-zinc-300 border-white/10', rojo: 'bg-rojo/15 text-rojo-claro border-rojo/40', blanco: 'bg-white text-negro border-white', amarillo: 'bg-amber-400/15 text-amber-300 border-amber-400/40', verde: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' }[tono]
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase tracking-wide ${t}`}>{children}</span>
}
function Bloque({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="entrar">
      <div className="flex items-end justify-between mb-2.5">
        <h2 className="titular text-[22px] flex items-center gap-2"><span className="w-1.5 h-5 bg-rojo -skew-x-12 inline-block" />{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  )
}
function Hoja({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end justify-center" onClick={onClose}>
      <div className="bg-panel border-t border-white/10 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[28px] px-5 pt-3 pb-8 entrar" onClick={(e) => e.stopPropagation()}>
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3" />
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="titular text-2xl">{titulo}</h2>
          <button onClick={onClose} className="w-8 h-8 shrink-0 rounded-full bg-white/10 flex items-center justify-center text-zinc-300" aria-label="Cerrar"><Icono n="no" className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
/** Escudo genérico del rival con sus iniciales. */
function EscudoRival({ nombre, className = 'w-14 h-14' }: { nombre: string; className?: string }) {
  return (
    <div className={`${className} relative flex items-center justify-center`}>
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full"><path d="M50 3 L95 15 V56 C95 89 74 106 50 117 C26 106 5 89 5 56 V15 Z" fill="#26262d" stroke="#3a3a44" strokeWidth="4" /></svg>
      <span className="relative titular text-zinc-200 text-[1.05em]">{iniciales(nombre)}</span>
    </div>
  )
}
function FechaBloque({ fecha, rojo }: { fecha: string; rojo?: boolean }) {
  const d = fechaDe(fecha)
  return (
    <div className={`w-14 shrink-0 rounded-xl text-center overflow-hidden border ${rojo ? 'border-rojo/60' : 'border-borde'}`}>
      <div className={`text-[10px] font-bold uppercase tracking-widest py-0.5 ${rojo ? 'bg-rojo text-white' : 'bg-panel-2 text-tenue'}`}>{DIAS_CORTO[d.getDay()]}</div>
      <div className="titular text-[26px] pt-1 num">{d.getDate()}</div>
      <div className="text-[10px] uppercase text-tenue font-semibold pb-1">{MESES[d.getMonth()].slice(0, 3)}</div>
    </div>
  )
}
function Vacio({ icono, texto }: { icono: NombreIcono; texto: string }) {
  return (
    <div className="flex flex-col items-center text-center gap-2 py-10 text-tenue">
      <div className="w-14 h-14 rounded-2xl bg-panel border border-borde flex items-center justify-center"><Icono n={icono} className="w-7 h-7" grosor={1.6} /></div>
      <p className="text-sm">{texto}</p>
    </div>
  )
}

// ---------- App ----------
type Seccion = 'inicio' | 'agenda' | 'partidos' | 'tienda'
const NAV: [Seccion, NombreIcono, string][] = [['inicio', 'inicio', 'Inicio'], ['agenda', 'agenda', 'Agenda'], ['partidos', 'trofeo', 'Partidos'], ['tienda', 'tienda', 'Tienda']]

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

  if (!g.codigos.length || !datos) return <Ingreso club={datos?.club ?? g.cache?.club ?? clubPublico} onEntrar={entrar} error={error} cargando={cargando && !!g.codigos.length} />

  const equipo = datos.equipos.find((e) => e.equipoId === g.activo) ?? datos.equipos[0]
  return (
    <div className="min-h-screen flex flex-col max-w-lg mx-auto">
      <header className="sticky top-0 z-40 bg-negro/85 backdrop-blur-xl rayas pt-[max(0.6rem,env(safe-area-inset-top))]">
        <div className="px-4 pb-2.5 flex items-center gap-3">
          <Escudo src={datos.club.escudo} className="w-10 h-11 shrink-0 drop-shadow-[0_2px_10px_rgb(212_17_47/.45)]" />
          <div className="min-w-0 flex-1">
            <div className="titular text-xl truncate">{datos.club.nombre}</div>
            {datos.equipos.length > 1 ? (
              <select value={equipo?.equipoId} onChange={(e) => actualizarG((x) => ({ ...x, activo: e.target.value }))} className="!py-0.5 !pl-2 !pr-6 !text-xs !w-auto mt-0.5 !rounded-md !bg-rojo/15 !border-rojo/40 !text-rojo-claro font-bold uppercase tracking-wide" aria-label="Categoría">
                {datos.equipos.map((e) => <option key={e.equipoId} value={e.equipoId}>{e.nombre}</option>)}
              </select>
            ) : <div className="text-[11px] text-rojo-claro font-bold uppercase tracking-[.14em] truncate">{equipo?.nombre}</div>}
          </div>
          <button onClick={() => void cargar()} className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300" aria-label="Actualizar">
            <Icono n="actualizar" className={`w-4.5 h-4.5 ${cargando ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="h-1 filete" />
      </header>
      {modoPrueba && <div className="bg-amber-400/15 text-amber-200 text-[11px] font-semibold uppercase tracking-wider text-center py-1">Modo prueba · datos de ejemplo</div>}
      {error && <div className="bg-amber-400/15 border-b border-amber-400/40 text-amber-200 text-sm px-4 py-2">{error}</div>}

      <main className="flex-1 px-4 py-4 pb-28" key={seccion + (equipo?.equipoId ?? '')}>
        {equipo && seccion === 'inicio' && <Inicio d={datos} eq={equipo} g={g} irA={setSeccion} onAgregar={() => setAgregar(true)} onSalir={(codigo) => actualizarG((x) => ({ ...x, codigos: x.codigos.filter((c) => c !== codigo) }))} />}
        {equipo && seccion === 'agenda' && <Agenda d={datos} eq={equipo} g={g} actualizarG={actualizarG} recargar={cargar} />}
        {equipo && seccion === 'partidos' && <Partidos d={datos} eq={equipo} />}
        {seccion === 'tienda' && <Tienda d={datos} eq={equipo} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-negro/90 backdrop-blur-xl border-t border-white/10">
        <div className="max-w-lg mx-auto grid grid-cols-4">
          {NAV.map(([id, icono, texto]) => {
            const activo = seccion === id
            return (
              <button key={id} onClick={() => { setSeccion(id); window.scrollTo(0, 0) }} className={`relative pt-2.5 pb-2 flex flex-col items-center gap-1 text-[10px] font-bold uppercase tracking-[.12em] transition ${activo ? 'text-white' : 'text-zinc-500'}`} aria-current={activo ? 'page' : undefined}>
                {activo && <span className="absolute top-0 h-[3px] w-10 rounded-b bg-rojo shadow-[0_0_14px_2px_rgb(212_17_47/.7)]" />}
                <Icono n={icono} className={`w-6 h-6 ${activo ? 'text-rojo-claro' : ''}`} grosor={activo ? 2.2 : 1.8} />
                {texto}
              </button>
            )
          })}
        </div>
      </nav>

      {agregar && <Hoja titulo="Agregar categoría" onClose={() => setAgregar(false)}><FormCodigo onEntrar={entrar} /></Hoja>}
    </div>
  )
}

// ---------- Ingreso ----------
function Ingreso({ club, onEntrar, error, cargando }: { club?: Datos['club']; onEntrar: (c: string) => Promise<void>; error: string; cargando: boolean }) {
  return (
    <div className="min-h-screen estadio relative overflow-hidden">
      <div className="absolute inset-0 rayas pointer-events-none" />
      <div className="relative min-h-screen flex flex-col items-center justify-center px-6 py-10 max-w-sm mx-auto text-center">
        <div className="relative mb-5 entrar">
          <div className="absolute inset-0 blur-3xl bg-rojo/40 rounded-full scale-110" />
          <Escudo src={club?.escudo} className="relative w-32 h-36 drop-shadow-[0_12px_30px_rgba(0,0,0,.6)]" />
        </div>
        <div className="text-[11px] font-bold uppercase tracking-[.3em] text-rojo-claro mb-1 entrar">App oficial de familias</div>
        <h1 className="titular text-5xl entrar">{club?.nombre ?? 'Club'}</h1>
        {club?.temporada && <div className="text-tenue text-sm mt-1 entrar">Temporada {club.temporada}</div>}

        <div className="grid grid-cols-3 gap-2 w-full my-7 entrar">
          {([['silbato', 'Citaciones'], ['trofeo', 'Resultados'], ['campana', 'Avisos']] as const).map(([i, t]) => (
            <div key={t} className="vidrio rounded-xl py-3 flex flex-col items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
              <Icono n={i} className="w-5 h-5 text-rojo-claro" />{t}
            </div>
          ))}
        </div>

        {cargando ? <p className="text-tenue latido">Cargando…</p> : <div className="w-full text-left vidrio rounded-2xl p-4 entrar">
          {error && <p className="text-amber-300 text-sm mb-3">{error}</p>}
          <FormCodigo onEntrar={onEntrar} />
        </div>}
        <p className="text-xs text-tenue mt-6 max-w-[16rem]">El código de tu categoría te lo pasa el entrenador por el grupo de WhatsApp.</p>
      </div>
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
      <input id="codigo" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="2014-K7P2Q" autoCapitalize="characters" autoComplete="off" className="text-center !text-2xl tracking-[.18em] !py-3 font-display font-bold !bg-black/40" />
      {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
      <Boton type="submit" className="w-full mt-3 uppercase" disabled={codigo.trim().length < 4 || enviando}>{enviando ? 'Entrando…' : 'Entrar'}</Boton>
    </form>
  )
}

// ---------- Inicio ----------
function Inicio({ d, eq, g, irA, onAgregar, onSalir }: { d: Datos; eq: EquipoF; g: Guardado; irA: (s: Seccion) => void; onAgregar: () => void; onSalir: (codigo: string) => void }) {
  const proxima = d.citaciones.find((c) => c.equipoId === eq.equipoId && c.fecha >= d.hoy && !c.suspendida)
  const coms = d.comunicados.filter((c) => !c.equipos.length || c.equipos.includes(eq.equipoId))
  const jugados = d.citaciones.filter((c) => c.equipoId === eq.equipoId && c.resultado).sort((a, b) => b.fecha.localeCompare(a.fecha))
  return (
    <div className="flex flex-col gap-6">
      <Portada d={d} eq={eq} />
      <Avisos d={d} codigos={g.codigos} />
      {proxima && <ProximoPartido c={proxima} d={d} eq={eq} g={g} onClick={() => irA('agenda')} />}
      {jugados.length > 0 && <Forma jugados={jugados} eq={eq} d={d} onClick={() => irA('partidos')} />}
      <Carrusel d={d} eq={eq} />

      <Bloque titulo="Comunicados">
        {!coms.length && <Vacio icono="megafono" texto="Todavía no hay comunicados." />}
        <div className="flex flex-col gap-3">{coms.map((c) => <ComunicadoF key={c.id} c={c} d={d} />)}</div>
      </Bloque>

      <InfoClub d={d} eq={eq} />

      <section className="text-center text-sm text-tenue border-t border-borde pt-5">
        <div className="text-[11px] uppercase tracking-widest font-semibold mb-2">En este celular: {d.equipos.map((e) => e.nombre).join(' · ')}</div>
        <div className="flex justify-center gap-2">
          <Boton v="oscuro" className="text-xs py-2! flex items-center gap-1.5" onClick={onAgregar}><Icono n="mas" className="w-4 h-4" />Agregar categoría</Boton>
          <Boton v="oscuro" className="text-xs py-2! text-tenue!" onClick={() => { if (confirm(`¿Quitar ${eq.nombre} de este celular?`)) onSalir(eq.codigo) }}>Quitar {corto(eq)}</Boton>
        </div>
      </section>
    </div>
  )
}

/** Cabecera de la categoría: foto del plantel o, si no hay, un cartel con el nombre. */
function Portada({ d, eq }: { d: Datos; eq: EquipoF }) {
  const [ver, setVer] = useState(false)
  const anio = eq.nombre.match(/\d{4}/)?.[0]
  const nombre = anio ? eq.nombre.replace(anio, '').trim() : eq.nombre
  return (
    <>
      <button onClick={() => eq.foto && setVer(true)} className="relative rounded-3xl overflow-hidden -mx-1 text-left border border-white/10 entrar">
        {eq.foto
          ? <img src={eq.foto} alt={`Plantel ${eq.nombre}`} className="w-full aspect-[16/10] object-cover" />
          : <div className="w-full aspect-[16/8] bg-gradient-to-br from-rojo via-rojo-osc to-[#3b0510] rayas-rojas" />}
        {!eq.foto && <Escudo src={d.club.escudo} className="absolute -right-6 -top-4 w-44 h-48 opacity-20 rotate-12" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        <div className="absolute bottom-0 inset-x-0 p-4">
          <div className="text-[10px] font-bold uppercase tracking-[.25em] text-white/75 mb-1">{eq.foto ? 'Nuestro plantel' : `Temporada ${d.club.temporada ?? ''}`}</div>
          <div className="titular text-[44px] leading-[.85]">{nombre || eq.nombre}</div>
          {anio && <div className="titular italic text-6xl text-transparent [-webkit-text-stroke:1.5px_rgb(255_255_255/.85)] leading-[.9]">{anio}</div>}
        </div>
      </button>
      {ver && eq.foto && <Visor src={eq.foto} titulo={`Plantel ${eq.nombre}`} onClose={() => setVer(false)} />}
    </>
  )
}

/** Tarjeta tipo marcador del próximo partido, con cuenta regresiva. */
function ProximoPartido({ c, d, eq, g, onClick }: { c: CitacionF; d: Datos; eq: EquipoF; g: Guardado; onClick: () => void }) {
  const ahora = useAhora()
  const f = faltan(c.fecha, c.hora, ahora)
  const mios = c.citados.filter((x) => g.misChicos.includes(x.id))
  const visitante = c.condicion === 'visitante'
  const nosotros = <div className="flex flex-col items-center gap-1.5 w-24"><Escudo src={d.club.escudo} className="w-14 h-16" /><span className="titular text-base text-center leading-tight">{corto(eq)}</span></div>
  const ellos = <div className="flex flex-col items-center gap-1.5 w-24"><EscudoRival nombre={c.rival} className="w-14 h-16 text-xl" /><span className="titular text-base text-center leading-tight line-clamp-2">{c.rival}</span></div>
  return (
    <button onClick={onClick} className="text-left entrar">
      <div className="relative rounded-3xl overflow-hidden border border-rojo/50 bg-[radial-gradient(120%_90%_at_50%_0%,rgb(212_17_47/.38),transparent_65%),linear-gradient(180deg,#17080b,#0d0d10)] brillo">
        <div className="absolute inset-0 rayas" />
        <div className="relative flex items-center justify-between px-4 pt-3.5">
          <span className="text-[10px] font-bold uppercase tracking-[.22em] text-rojo-claro">Próximo partido</span>
          <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${f.vivo ? 'text-white' : 'text-zinc-300'}`}>
            {f.vivo && <span className="w-2 h-2 rounded-full bg-rojo-claro latido" />}{f.texto}
          </span>
        </div>
        <div className="relative flex items-center justify-between px-3 pt-4 pb-3">
          {visitante ? ellos : nosotros}
          <div className="flex flex-col items-center">
            <div className="titular text-5xl num tracking-tight">{c.hora}</div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-300 font-semibold mt-1">{DIAS_CORTO[fechaDe(c.fecha).getDay()]} {fechaDe(c.fecha).getDate()} {MESES[fechaDe(c.fecha).getMonth()].slice(0, 3)}</div>
            {c.competicion && <div className="mt-1.5 text-[10px] font-bold uppercase tracking-widest bg-white/10 rounded px-1.5 py-0.5">{c.competicion}</div>}
          </div>
          {visitante ? nosotros : ellos}
        </div>
        <div className="relative flex flex-wrap justify-center gap-1.5 px-4 pb-3">
          <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
          {c.presentacion && <Chip><Icono n="reloj" className="w-3 h-3" />Vestuario {c.presentacion}</Chip>}
          {c.micro && <Chip><Icono n="micro" className="w-3 h-3" />Micro{c.microHora ? ` ${c.microHora}` : ''}</Chip>}
        </div>
        {mios.length > 0 && <div className="relative px-4 pb-3 flex flex-col gap-1">
          {mios.map((m) => (
            <div key={m.id} className={`flex items-center gap-2 text-sm rounded-lg px-3 py-1.5 ${m.estado ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-400/10 text-amber-300'}`}>
              <Icono n={m.estado ? TRANSPORTE[m.estado].icono : 'info'} className="w-4 h-4" />
              <b>{nombrePila(m.nombre)}</b><span className="text-xs opacity-80">{m.estado ? TRANSPORTE[m.estado].texto : 'falta confirmar'}</span>
            </div>
          ))}
        </div>}
        <div className="relative bg-rojo flex items-center justify-between px-4 py-2.5 text-sm font-bold uppercase tracking-wider">
          <span>Ver citación y confirmar</span><Icono n="flecha" className="w-5 h-5" />
        </div>
      </div>
    </button>
  )
}

/** Racha de los últimos resultados (G / E / P). */
function Forma({ jugados, eq, d, onClick }: { jugados: CitacionF[]; eq: EquipoF; d: Datos; onClick: () => void }) {
  const ult = jugados[0]
  const r = ult.resultado!
  const res = (c: CitacionF) => (c.resultado!.favor > c.resultado!.contra ? 'G' : c.resultado!.favor < c.resultado!.contra ? 'P' : 'E')
  const color = { G: 'bg-emerald-500 text-negro', E: 'bg-zinc-400 text-negro', P: 'bg-rojo text-white' }
  return (
    <Bloque titulo="Último resultado" extra={<button onClick={onClick} className="text-xs font-bold uppercase tracking-wider text-rojo-claro flex items-center">Todos<Icono n="flecha" className="w-4 h-4" /></button>}>
      <button onClick={onClick} className="w-full text-left">
        <Tarjeta className="p-0! overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-3">
            <Escudo src={d.club.escudo} className="w-8 h-9" />
            <span className="titular text-lg shrink-0">{corto(eq)}</span>
            <span className="titular text-4xl num px-1">{r.favor}<span className="text-tenue mx-1.5">-</span>{r.contra}</span>
            <span className="titular text-lg flex-1 truncate text-right">{ult.rival}</span>
            <EscudoRival nombre={ult.rival} className="w-8 h-9 text-xs" />
          </div>
          <div className="flex items-center justify-between bg-panel-2 px-4 py-2 border-t border-borde">
            <span className="text-[10px] uppercase tracking-widest text-tenue font-bold">Racha</span>
            <div className="flex gap-1">
              {jugados.slice(0, 5).reverse().map((c) => <span key={c.id} className={`w-6 h-6 rounded-md titular text-sm flex items-center justify-center ${color[res(c)]}`}>{res(c)}</span>)}
            </div>
          </div>
        </Tarjeta>
      </button>
    </Bloque>
  )
}

function ComunicadoF({ c, d }: { c: Datos['comunicados'][number]; d: Datos }) {
  const [abierto, setAbierto] = useState(false)
  const largo = c.texto.length > 220
  const f = new Date(c.fecha)
  return (
    <article className={`bg-panel border rounded-2xl overflow-hidden ${c.fijado ? 'border-rojo/50' : 'border-borde'}`}>
      {c.imagen && <img src={c.imagen} alt="" className="w-full max-h-80 object-cover" loading="lazy" />}
      <div className={`p-4 ${c.fijado ? 'border-l-4 border-rojo' : ''}`}>
        <div className="flex flex-wrap gap-1.5 items-center mb-2">
          {c.fijado && <Chip tono="rojo"><Icono n="pin" className="w-3 h-3" />Importante</Chip>}
          <span className="text-[11px] uppercase tracking-wider font-semibold text-tenue">{f.getDate()} {MESES[f.getMonth()].slice(0, 3)} · {c.equipos.length ? c.equipos.map((x) => d.equipos.find((e) => e.equipoId === x)?.nombre).filter(Boolean).join(', ') : 'Todo el club'}</span>
        </div>
        <h3 className="font-bold text-[17px] leading-snug">{c.titulo}</h3>
        {c.texto && <p className={`text-sm text-zinc-300 leading-relaxed whitespace-pre-line mt-1.5 ${!abierto && largo ? 'line-clamp-4' : ''}`}>{c.texto}</p>}
        {largo && <button className="text-rojo-claro text-xs font-bold uppercase tracking-wider mt-2" onClick={() => setAbierto(!abierto)}>{abierto ? 'Ver menos' : 'Leer más'}</button>}
      </div>
    </article>
  )
}

function InfoClub({ d, eq }: { d: Datos; eq: EquipoF }) {
  const c = d.club.contacto
  const boton = 'flex items-center gap-2 bg-panel-2 border border-borde rounded-xl px-3 py-2.5 text-sm font-semibold'
  return (
    <Bloque titulo={eq.nombre}>
      <Tarjeta className="flex flex-col gap-4">
        {eq.horarios.length > 0 && <div>
          <div className="text-[11px] text-tenue uppercase tracking-widest font-bold mb-2">Entrenamientos</div>
          <div className="flex flex-col gap-1.5">
            {eq.horarios.map((h, i) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <span className="w-11 shrink-0 text-center titular text-base bg-rojo/15 text-rojo-claro rounded-md py-0.5">{DIAS_CORTO[h.dia]}</span>
                <span className="font-semibold num">{h.desde} – {h.hasta}</span>
                <span className="text-tenue truncate">{h.cancha}</span>
              </div>
            ))}
          </div>
        </div>}
        {eq.entrenadores.length > 0 && <div>
          <div className="text-[11px] text-tenue uppercase tracking-widest font-bold mb-2">Cuerpo técnico</div>
          <div className="flex flex-col gap-2">
            {eq.entrenadores.map((e, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-zinc-600 to-zinc-800 flex items-center justify-center titular text-sm">{iniciales(e.nombre)}</span>
                <span className="flex-1 font-semibold text-sm">{e.nombre}</span>
                {e.telefono && <a href={linkWhatsApp(e.telefono, `Hola ${e.nombre}, soy familia de la categoría ${eq.nombre}.`)} target="_blank" rel="noreferrer" className="w-9 h-9 rounded-full bg-emerald-600 flex items-center justify-center" aria-label={`WhatsApp de ${e.nombre}`}><IconoWhatsApp className="w-5 h-5" /></a>}
              </div>
            ))}
          </div>
        </div>}
        <div>
          <div className="text-[11px] text-tenue uppercase tracking-widest font-bold mb-2">El club</div>
          <div className="grid grid-cols-2 gap-2">
            {c.whatsapp && <a className={`${boton} bg-emerald-600! border-emerald-600!`} href={linkWhatsApp(c.whatsapp, 'Hola, quería hacer una consulta.')} target="_blank" rel="noreferrer"><IconoWhatsApp className="w-4 h-4" />WhatsApp</a>}
            {c.instagram && <a className={boton} href={linkInstagram(c.instagram)} target="_blank" rel="noreferrer"><Icono n="imagen" className="w-4 h-4" />Instagram</a>}
            {c.facebook && <a className={boton} href={linkFacebook(c.facebook)} target="_blank" rel="noreferrer"><Icono n="usuarios" className="w-4 h-4" />Facebook</a>}
            {c.direccion && <a className={`${boton} col-span-2`} href={linkMapa(c.direccion)} target="_blank" rel="noreferrer"><Icono n="ubicacion" className="w-4 h-4 shrink-0 text-rojo-claro" /><span className="truncate">{c.direccion}</span></a>}
          </div>
          {!c.whatsapp && !c.direccion && !c.instagram && !c.facebook && <span className="text-sm text-tenue">Pronto vas a ver acá los datos de contacto.</span>}
        </div>
      </Tarjeta>
    </Bloque>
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
      <div className="flex items-center justify-between text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
        <span className="flex items-center gap-2"><Icono n="campana" className="w-4 h-4" />Avisos activados en este celular</span>
        <button className="text-tenue underline" onClick={async () => { if (confirm('¿Dejar de recibir avisos en este celular?')) { await desactivarAvisos(); setEstado('pendiente') } }}>Desactivar</button>
      </div>
    )
  }
  return (
    <div className="rounded-2xl p-4 border border-amber-400/40 bg-[linear-gradient(135deg,rgb(251_191_36/.14),rgb(251_191_36/.03))] entrar">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-amber-400 text-negro flex items-center justify-center"><Icono n="campana" className="w-5 h-5" grosor={2.4} /></div>
        <div>
          <div className="font-bold">Recibí los avisos del club</div>
          <p className="text-sm text-zinc-300 mt-0.5">Citaciones, partidos suspendidos, resultados y comunicados, al instante.</p>
        </div>
      </div>
      {estado === 'instalar-iphone' && <>
        <p className="text-sm mt-3">En iPhone, primero agregá la app a la pantalla de inicio y abrila desde ahí:</p>
        <ol className="text-sm list-decimal pl-5 mt-1 text-zinc-300">
          <li>Tocá <b>Compartir</b> (el cuadrado con la flecha ↑) abajo en Safari.</li>
          <li>Elegí <b>“Agregar a pantalla de inicio”</b>.</li>
          <li>Abrí la app desde el ícono nuevo y tocá acá <b>Activar avisos</b>.</li>
        </ol>
      </>}
      {estado === 'bloqueados' && <>
        <p className="text-sm mt-3">Los avisos están bloqueados para esta app. Para habilitarlos:</p>
        <button className="text-sm underline text-amber-200" onClick={() => setAyuda(!ayuda)}>{ayuda ? 'Ocultar' : 'Ver cómo'}</button>
        {ayuda && <ul className="text-sm list-disc pl-5 mt-1 text-zinc-300">
          <li><b>Android:</b> mantené apretado el ícono de la app → Información de la app → Notificaciones → Permitir.</li>
          <li><b>iPhone:</b> Ajustes → Notificaciones → buscá la app del club → Permitir notificaciones.</li>
        </ul>}
      </>}
      {estado === 'pendiente' && <button className="w-full mt-3 bg-amber-400 text-negro rounded-xl px-4 py-3 font-bold uppercase tracking-wide disabled:opacity-40" disabled={ocupado || (!d.vapid && !modoPrueba)} onClick={async () => {
        setOcupado(true); setMsg('')
        try { setEstado(await activarAvisos(codigos, d.vapid ?? '')) } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudieron activar los avisos.') } finally { setOcupado(false) }
      }}>{ocupado ? 'Activando…' : 'Activar avisos'}</button>}
      {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
    </div>
  )
}

// ---------- Agenda ----------
function Encabezado({ titulo, eq }: { titulo: string; eq: EquipoF }) {
  return (
    <div className="mb-4">
      <div className="text-[11px] font-bold uppercase tracking-[.22em] text-rojo-claro">{eq.nombre}</div>
      <h1 className="titular text-[40px]">{titulo}</h1>
    </div>
  )
}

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
      <Encabezado titulo="Agenda" eq={eq} />
      <Carrusel d={d} eq={eq} compacto />
      {!items.length && <Vacio icono="agenda" texto="No hay actividades próximas." />}
      <div className="flex flex-col gap-2.5 mt-3">
        {items.map((it) => {
          const nueva = it.fecha !== ultimaFecha
          ultimaFecha = it.fecha
          const fecha = nueva ? <FechaBloque fecha={it.fecha} rojo={it.fecha === d.hoy} /> : <div className="w-14 shrink-0" />
          if (it.tipo === 'cit') {
            const c = it.c
            const mios = c.citados.filter((x) => g.misChicos.includes(x.id))
            return (
              <div key={c.id} className="flex gap-3 entrar">
                {fecha}
                <button className="flex-1 min-w-0 text-left" onClick={() => setAbierta(c.id)}>
                  <div className={`rounded-2xl border overflow-hidden ${c.suspendida ? 'opacity-55 border-borde bg-panel' : 'border-rojo/40 bg-[linear-gradient(135deg,rgb(212_17_47/.16),var(--color-panel)_60%)]'}`}>
                    <div className="p-3">
                      <div className="flex flex-wrap gap-1.5 items-center mb-1.5">
                        <span className="titular text-lg num mr-1">{c.hora}</span>
                        <Chip tono="rojo">{c.competicion || 'Partido'}</Chip>
                        <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
                        {c.micro && <Chip><Icono n="micro" className="w-3 h-3" />Micro</Chip>}
                        {c.suspendida && <Chip tono="amarillo">Suspendido</Chip>}
                      </div>
                      <div className="titular text-2xl truncate">vs {c.rival}</div>
                      <div className="text-xs text-tenue mt-0.5 truncate">{c.citados.length} citados{c.lugar ? ` · ${c.lugar}` : ''}</div>
                      {mios.map((m) => <div key={m.id} className={`text-xs font-semibold mt-1.5 flex items-center gap-1.5 ${m.estado ? 'text-emerald-300' : 'text-amber-300'}`}><Icono n={m.estado ? TRANSPORTE[m.estado].icono : 'info'} className="w-3.5 h-3.5" />{nombrePila(m.nombre)}: {m.estado ? TRANSPORTE[m.estado].texto : 'falta confirmar'}</div>)}
                    </div>
                    {!c.suspendida && <div className="flex items-center justify-between px-3 py-2 border-t border-white/5 text-[11px] font-bold uppercase tracking-wider text-rojo-claro">Ver citación<Icono n="flecha" className="w-4 h-4" /></div>}
                  </div>
                </button>
              </div>
            )
          }
          const e = it.e
          return (
            <div key={e.id} className="flex gap-3 entrar">
              {fecha}
              <Tarjeta className="p-3! flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-tenue mb-0.5"><span className="titular text-base text-white num">{e.hora}{e.horaFin ? `–${e.horaFin}` : ''}</span><span className="uppercase tracking-wider font-semibold">{e.tipo === 'partido' ? 'Partido' : e.tipo === 'torneo' ? 'Torneo' : e.tipo === 'reunion' ? 'Reunión' : 'Actividad'}</span></div>
                <div className="font-bold">{e.tipo === 'partido' ? `vs ${e.rival}` : e.titulo || 'Actividad'}</div>
                {(e.lugar || e.notas) && <div className="text-sm text-tenue">{[e.lugar, e.notas].filter(Boolean).join(' · ')}</div>}
              </Tarjeta>
            </div>
          )
        })}
      </div>
      {cit && <DetalleCitacion c={cit} eq={eq} g={g} club={d.club} actualizarG={actualizarG} onClose={() => setAbierta(null)} recargar={recargar} />}
    </>
  )
}

function DetalleCitacion({ c, eq, g, club, actualizarG, onClose, recargar }: { c: CitacionF; club: Datos['club']; eq: EquipoF; g: Guardado; actualizarG: (f: (x: Guardado) => Guardado) => void; onClose: () => void; recargar: () => Promise<void> }) {
  const [elegido, setElegido] = useState<string | null>(null)
  const jugador = c.citados.find((x) => x.id === elegido)
  const contar = (e: Transporte) => c.citados.filter((x) => x.estado === e).length
  const profe = eq.entrenadores.find((e) => e.telefono)
  const hayFormacion = !!c.esquema && !!c.titulares?.some(Boolean)
  const [vista, setVista] = useState<'lista' | 'formacion'>(hayFormacion ? 'formacion' : 'lista')
  const dato = (icono: NombreIcono, titulo: string, valor: ReactNode) => (
    <div className="flex items-start gap-3 py-2.5 border-b border-white/5 last:border-0">
      <Icono n={icono} className="w-5 h-5 text-rojo-claro mt-0.5 shrink-0" />
      <div className="min-w-0"><div className="text-[10px] uppercase tracking-widest text-tenue font-bold">{titulo}</div><div className="text-sm font-semibold">{valor}</div></div>
    </div>
  )
  return (
    <Hoja titulo={`${corto(eq)} vs ${c.rival}`} onClose={onClose}>
      <div className="flex flex-wrap gap-1.5 mb-3">
        <Chip tono="rojo">{c.competicion || 'Partido'}</Chip>
        <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
        {c.suspendida && <Chip tono="amarillo">Suspendido</Chip>}
      </div>
      <div className="bg-panel-2 rounded-2xl px-4 py-1 mb-3">
        {dato('agenda', 'Fecha', <>{fechaLarga(c.fecha)} · <span className="num">{c.hora}</span> h</>)}
        {c.presentacion && dato('reloj', 'Vestuario', <><span className="num">{c.presentacion}</span> h</>)}
        {c.lugar && dato('ubicacion', 'Lugar', <a href={linkMapa(c.lugar)} target="_blank" rel="noreferrer" className="underline decoration-rojo underline-offset-2">{c.lugar}</a>)}
        {c.micro && dato('micro', 'Micro del club', <>{c.microHora ? `Sale ${c.microHora} h` : 'Hay micro'}{c.microLugar ? ` · ${c.microLugar}` : ''}{c.microValor ? <> · <span className="text-amber-300">Valor {c.microValor}</span></> : ''}</>)}
        {c.llevar && dato('tienda', 'Qué llevar', <span className="whitespace-pre-line">{c.llevar}</span>)}
      </div>
      {c.notas && <p className="text-sm text-zinc-300 border-l-2 border-rojo pl-3 mb-3 whitespace-pre-line">{c.notas}</p>}

      {!c.suspendida && hayFormacion && (
        <div className="grid grid-cols-2 gap-1 bg-panel-2 border border-borde rounded-2xl p-1 mt-4">
          {(['formacion', 'lista'] as const).map((v) => <button key={v} onClick={() => setVista(v)} className={`py-2 rounded-xl text-xs font-bold uppercase tracking-widest ${vista === v ? 'bg-gradient-to-b from-rojo to-rojo-osc text-white' : 'text-tenue'}`}>{v === 'formacion' ? 'Formación' : 'Lista'}</button>)}
        </div>
      )}
      {!c.suspendida && hayFormacion && vista === 'formacion' && <FormacionF c={c} eq={eq} club={club} />}
      {!c.suspendida && (!hayFormacion || vista === 'lista') && <>
        <div className="flex items-end justify-between mt-4 mb-1">
          <h3 className="titular text-xl">Citados <span className="text-tenue">({c.citados.length})</span></h3>
          <div className="text-xs text-tenue flex gap-3 font-semibold">
            {c.micro && <span className="flex items-center gap-1"><Icono n="micro" className="w-3.5 h-3.5" />{contar('micro')}</span>}
            <span className="flex items-center gap-1"><Icono n="auto" className="w-3.5 h-3.5" />{contar('propio')}</span>
            <span className="flex items-center gap-1"><Icono n="no" className="w-3.5 h-3.5" />{contar('no')}</span>
          </div>
        </div>
        <p className="text-xs text-tenue mb-2">Tocá el nombre de tu hijo para confirmar si va {c.micro ? 'en el micro, por su cuenta' : 'por su cuenta'} o si no va.</p>
        <div className="border border-borde rounded-2xl divide-y divide-borde mb-3 overflow-hidden">
          {c.citados.map((x, i) => {
            const mio = g.misChicos.includes(x.id)
            return (
              <button key={x.id} onClick={() => setElegido(x.id)} className={`w-full flex items-center gap-3 px-3 py-3 text-left active:bg-white/5 ${mio ? 'bg-rojo/10' : ''}`}>
                {x.dorsal != null
                  ? <span className="w-8 h-8 shrink-0 rounded-lg bg-rojo text-white titular text-lg flex items-center justify-center num">{x.dorsal}</span>
                  : <span className="w-8 text-center titular text-sm text-tenue num">{i + 1}</span>}
                <span className="flex-1 font-medium min-w-0 truncate">{x.nombre}{mio && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider bg-rojo text-white rounded px-1.5 py-0.5">Tu hijo</span>}</span>
                {x.estado
                  ? <span className={`w-8 h-8 rounded-full flex items-center justify-center ${x.estado === 'no' ? 'bg-rojo/20 text-rojo-claro' : 'bg-emerald-500/15 text-emerald-300'}`}><Icono n={TRANSPORTE[x.estado].icono} className="w-4 h-4" /></span>
                  : <span className="text-[10px] uppercase tracking-wider font-bold text-tenue">Sin confirmar</span>}
              </button>
            )
          })}
        </div>
        {profe && <a href={linkWhatsApp(profe.telefono, `Hola ${profe.nombre}, te aviso por el partido de ${eq.nombre} del ${fechaLarga(c.fecha).toLowerCase()} contra ${c.rival}: `)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 bg-emerald-600 rounded-xl px-4 py-3 font-bold"><IconoWhatsApp />Avisar al entrenador</a>}
      </>}
      {jugador && <Responder c={c} eq={eq} jugador={jugador} g={g} actualizarG={actualizarG} onClose={() => setElegido(null)} recargar={recargar} profe={profe} />}
    </Hoja>
  )
}

/** Imagen de la formación publicada por el club (la misma que arma el entrenador). */
function FormacionF({ c, eq, club }: { c: CitacionF; eq: EquipoF; club: Datos['club'] }) {
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null)
  const [src, setSrc] = useState('')
  useEffect(() => {
    let vivo = true
    const tit = c.titulares ?? []
    const jug = (id: string | null) => { const x = c.citados.find((y) => y.id === id); return x ? { ...separarNombre(x.nombre), dorsal: x.dorsal } : null }
    const d = fechaDe(c.fecha)
    const l2 = [c.presentacion && `Vestuario ${c.presentacion} h`, c.micro && `Micro${c.microHora ? ` ${c.microHora} h` : ''}${c.microLugar ? ` desde ${c.microLugar}` : ''}${c.microValor ? ` (${c.microValor})` : ''}`].filter(Boolean).join(' · ')
    void dibujarFormacion({
      club: club.nombre, escudo: club.escudo,
      etiqueta: `Citación · ${c.competicion || 'Partido'}`,
      titulo: `${corto(eq)} vs ${c.rival}`,
      lineas: [`${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()} · Partido ${c.hora} h · ${CONDICION[c.condicion]}`, l2, c.lugar && `Lugar: ${c.lugar}`].filter((x): x is string => !!x),
      esquema: c.esquema!,
      titulares: tit.map(jug),
      suplentes: c.citados.filter((x) => !tit.includes(x.id)).map((x) => jug(x.id)!),
      pie: `${club.nombre}${club.temporada ? ` · Temporada ${club.temporada}` : ''}`,
    }).then((x) => { if (vivo) { setCv(x); setSrc(x.toDataURL('image/png')) } })
    return () => { vivo = false }
  }, [c, eq, club])
  return (
    <div className="mt-3">
      {src ? <img src={src} alt="Formación" className="w-full rounded-2xl border border-white/10" /> : <div className="aspect-[4/5] rounded-2xl bg-panel-2 animate-pulse" />}
      <Boton v="oscuro" className="w-full mt-2 uppercase text-sm" disabled={!cv} onClick={() => void compartirImagen(cv!, nombreArchivo(`citados ${eq.nombre} vs ${c.rival}`))}>Guardar o compartir imagen</Boton>
      <p className="text-xs text-tenue mt-2 text-center">Para confirmar si va tu hijo, entrá en <b className="text-white">Lista</b>.</p>
    </div>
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
  const nombre = nombrePila(jugador.nombre)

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
        <div className="text-center py-2">
          <div className="w-20 h-20 mx-auto mb-3 rounded-full bg-emerald-500 text-negro flex items-center justify-center shadow-[0_0_40px_rgb(16_185_129/.45)] entrar"><Icono n="ok" className="w-10 h-10" grosor={3} /></div>
          <div className="titular text-3xl mb-1">¡Confirmado!</div>
          <p className="mb-5 text-zinc-300">{nombre}: <b>{estado && TRANSPORTE[estado].texto}</b></p>
          {estado === 'no' && profe && <a href={linkWhatsApp(profe.telefono, `Hola ${profe.nombre}, ${nombre} no va a poder ir al partido del ${fechaLarga(c.fecha).toLowerCase()} contra ${c.rival}.${motivo ? ` Motivo: ${motivo}.` : ''}`)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 bg-emerald-600 rounded-xl px-4 py-3 font-bold mb-2"><IconoWhatsApp />Avisarle también al entrenador</a>}
          <Boton v="oscuro" className="w-full" onClick={onClose}>Cerrar</Boton>
        </div>
      ) : !verificado ? (
        <>
          <div className="flex items-center gap-3 bg-panel-2 rounded-2xl p-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-rojo/15 text-rojo-claro flex items-center justify-center shrink-0"><Icono n="candado" className="w-5 h-5" /></div>
            <p className="text-sm text-zinc-300">Para confirmar por {nombre}, poné los <b className="text-white">3 últimos números de su DNI</b>. Lo pedimos una sola vez en este celular.</p>
          </div>
          <input inputMode="numeric" maxLength={3} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="• • •" className="text-center !text-4xl tracking-[0.5em] !py-4 font-display font-bold" autoFocus />
          {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
          <Boton className="w-full mt-3 uppercase" disabled={dni.length !== 3 || ocupado} onClick={() => void verificar()}>{ocupado ? 'Verificando…' : 'Continuar'}</Boton>
        </>
      ) : (
        <>
          <p className="text-sm text-zinc-300 mb-3">¿Cómo va <b className="text-white">{nombre}</b> al partido?</p>
          <div className="flex flex-col gap-2">
            {(Object.keys(TRANSPORTE) as Transporte[]).filter((t) => c.micro || t !== 'micro').map((t) => {
              const sel = estado === t
              return (
                <button key={t} onClick={() => setEstado(t)} className={`flex items-center gap-3 text-left rounded-2xl border px-4 py-3.5 font-bold transition ${sel ? 'bg-gradient-to-r from-rojo to-rojo-osc border-rojo shadow-[0_8px_24px_-10px_rgb(212_17_47/.8)]' : 'bg-panel-2 border-borde'}`}>
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${sel ? 'bg-white/20' : 'bg-white/5'}`}><Icono n={TRANSPORTE[t].icono} className="w-5 h-5" /></span>
                  <span className="flex-1">{TRANSPORTE[t].texto}</span>
                  <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${sel ? 'border-white bg-white' : 'border-zinc-600'}`}>{sel && <span className="w-2.5 h-2.5 rounded-full bg-rojo" />}</span>
                </button>
              )
            })}
          </div>
          {estado === 'no' && <div className="mt-3"><label htmlFor="motivo">Motivo (opcional)</label><input id="motivo" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: está enfermo" /></div>}
          {msg && <p className="text-rojo-claro text-sm mt-2">{msg}</p>}
          <Boton className="w-full mt-4 uppercase" disabled={!estado || ocupado} onClick={() => void enviar()}>{ocupado ? 'Guardando…' : 'Confirmar'}</Boton>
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
  const nos = corto(eq)
  const [ver, setVer] = useState<{ src: string; titulo: string } | null>(null)
  const balance = resultados.reduce((a, c) => { const r = c.resultado!; return { g: a.g + Number(r.favor > r.contra), e: a.e + Number(r.favor === r.contra), p: a.p + Number(r.favor < r.contra), gf: a.gf + r.favor, gc: a.gc + r.contra } }, { g: 0, e: 0, p: 0, gf: 0, gc: 0 })
  return (
    <>
      <Encabezado titulo="Partidos" eq={eq} />
      <div className="grid grid-cols-2 gap-1 bg-panel border border-borde rounded-2xl p-1 mb-4">
        {(['fixture', 'resultados'] as const).map((v) => <button key={v} onClick={() => setVista(v)} className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition ${vista === v ? 'bg-gradient-to-b from-rojo to-rojo-osc text-white shadow-lg' : 'text-tenue'}`}>{v === 'fixture' ? 'Fixture' : 'Resultados'}</button>)}
      </div>
      {vista === 'fixture' && <div className="flex flex-col gap-2.5">
        {eq.fixtures.length > 0 && <div className="grid grid-cols-2 gap-2.5 mb-1">
          {eq.fixtures.map((f) => (
            <button key={f.id} onClick={() => setVer({ src: f.imagen, titulo: f.titulo })} className="relative text-left rounded-2xl overflow-hidden border border-borde">
              <img src={f.imagen} alt={f.titulo} loading="lazy" className="w-full aspect-[4/5] object-cover object-top" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-2.5 pt-8 titular text-base">{f.titulo}</div>
            </button>
          ))}
        </div>}
        {!fixture.length && <Vacio icono="agenda" texto="No hay partidos programados." />}
        {fixture.map((p, i) => (
          <div key={p.id} className={`flex items-center gap-3 entrar ${p.suspendido ? 'opacity-55' : ''}`}>
            <FechaBloque fecha={p.fecha} rojo={i === 0 && !p.suspendido} />
            <Tarjeta className="p-3! flex-1 min-w-0 flex items-center gap-3">
              <EscudoRival nombre={p.rival} className="w-10 h-11 text-sm shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="titular text-xl truncate">{p.condicion === 'visitante' ? `${p.rival} - ${nos}` : `${nos} - ${p.rival}`}</div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-tenue truncate"><span className="num text-white">{p.hora}</span> · {CONDICION[p.condicion] ?? ''}{p.comp ? ` · ${p.comp}` : ''}{p.suspendido ? ' · Suspendido' : ''}</div>
              </div>
            </Tarjeta>
          </div>
        ))}
      </div>}
      {vista === 'resultados' && <div className="flex flex-col gap-2.5">
        {resultados.length > 0 && <div className="grid grid-cols-4 gap-2 mb-1">
          {([['G', balance.g, 'text-emerald-300'], ['E', balance.e, 'text-zinc-300'], ['P', balance.p, 'text-rojo-claro'], ['Goles', `${balance.gf}:${balance.gc}`, 'text-white']] as const).map(([t, v, col]) => (
            <div key={t} className="vidrio rounded-xl text-center py-2"><div className={`titular text-3xl num ${col}`}>{v}</div><div className="text-[10px] uppercase tracking-widest text-tenue font-bold">{t === 'G' ? 'Ganados' : t === 'E' ? 'Empates' : t === 'P' ? 'Perdidos' : t}</div></div>
          ))}
        </div>}
        {!resultados.length && <Vacio icono="trofeo" texto="Todavía no hay resultados cargados." />}
        {resultados.map((c) => {
          const r = c.resultado!
          const res = r.favor > r.contra ? 'G' : r.favor < r.contra ? 'P' : 'E'
          const col = { G: 'bg-emerald-500 text-negro', E: 'bg-zinc-400 text-negro', P: 'bg-rojo text-white' }[res]
          return (
            <Tarjeta key={c.id} className="p-0! overflow-hidden entrar">
              <div className="flex items-center justify-between px-3 pt-2.5 text-[10px] uppercase tracking-widest font-bold text-tenue">
                <span>{DIAS[fechaDe(c.fecha).getDay()].slice(0, 3)} {fechaDe(c.fecha).getDate()}/{fechaDe(c.fecha).getMonth() + 1} · {c.competicion} · {CONDICION[c.condicion]}</span>
                <span className={`w-5 h-5 rounded titular text-xs flex items-center justify-center ${col}`}>{res}</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2.5">
                <Escudo src={d.club.escudo} className="w-7 h-8 shrink-0" />
                <span className="titular text-lg shrink-0">{nos}</span>
                <span className="titular text-3xl num bg-negro rounded-lg px-2.5 py-0.5">{r.favor}<span className="text-tenue mx-1">-</span>{r.contra}</span>
                <span className="titular text-lg flex-1 truncate text-right">{c.rival}</span>
                <EscudoRival nombre={c.rival} className="w-7 h-8 text-[10px] shrink-0" />
              </div>
              {c.fotoResultado && <button onClick={() => setVer({ src: c.fotoResultado!, titulo: `${nos} ${r.favor}-${r.contra} ${c.rival}` })} className="block w-full">
                <img src={c.fotoResultado} alt="Foto del partido" loading="lazy" className="w-full aspect-[16/9] object-cover" />
              </button>}
            </Tarjeta>
          )
        })}
      </div>}
      <div className="mt-5"><Carrusel d={d} eq={eq} compacto /></div>
      {ver && <Visor src={ver.src} titulo={ver.titulo} onClose={() => setVer(null)} />}
    </>
  )
}

// ---------- Imágenes ----------
/** Imagen a pantalla completa (fixture, resultado, plantel). */
function Visor({ src, titulo, onClose }: { src: string; titulo?: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col" onClick={onClose}>
      <div className="flex justify-between items-center gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]"><span className="titular text-lg truncate">{titulo}</span><button className="w-9 h-9 shrink-0 rounded-full bg-white/10 flex items-center justify-center" aria-label="Cerrar"><Icono n="no" className="w-5 h-5" /></button></div>
      <div className="flex-1 overflow-auto flex items-center justify-center"><img src={src} alt={titulo ?? ''} className="max-w-full max-h-full object-contain" /></div>
      <p className="text-center text-[11px] uppercase tracking-widest text-tenue pb-[max(0.75rem,env(safe-area-inset-bottom))]">Para agrandar, usá dos dedos</p>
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
  const img = <img key={b.id} src={b.imagen} alt={b.titulo || 'Propaganda del club'} className={`w-full object-cover entrar ${compacto ? 'aspect-[3/1]' : 'aspect-[2/1]'}`} />
  return (
    <div className="rounded-2xl overflow-hidden border border-white/10 bg-panel relative">
      {b.link ? <a href={b.link} target="_blank" rel="noreferrer">{img}</a> : img}
      {b.titulo && !compacto && <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 to-transparent px-3 pt-8 pb-2.5 titular text-lg">{b.titulo}</div>}
      {lista.length > 1 && <div className="absolute top-2 right-2 flex gap-1">{lista.map((x, k) => <span key={x.id} className={`h-1.5 rounded-full transition-all ${k === i % lista.length ? 'w-4 bg-white' : 'w-1.5 bg-white/40'}`} />)}</div>}
    </div>
  )
}

// ---------- Tienda ----------
function Tienda({ d, eq }: { d: Datos; eq?: EquipoF }) {
  const wa = d.club.contacto.whatsapp
  return (
    <>
      <div className="relative rounded-3xl overflow-hidden mb-4 bg-gradient-to-br from-rojo to-[#3b0510] rayas-rojas p-5">
        <Escudo src={d.club.escudo} className="absolute -right-5 -bottom-6 w-32 h-36 opacity-25 -rotate-12" />
        <div className="text-[11px] font-bold uppercase tracking-[.25em] text-white/80">Indumentaria oficial</div>
        <h1 className="titular text-[44px]">Tienda del club</h1>
        <p className="text-sm text-white/85 mt-1 max-w-[15rem]">Consultá talles y disponibilidad por WhatsApp.</p>
      </div>
      <div className="mb-4"><Carrusel d={d} eq={eq} compacto /></div>
      {!d.tienda.length && <Vacio icono="tienda" texto="Todavía no hay productos." />}
      <div className="grid grid-cols-2 gap-3">
        {d.tienda.map((p) => (
          <div key={p.id} className="bg-panel border border-borde rounded-2xl overflow-hidden flex flex-col entrar">
            <div className="relative">
              {p.foto ? <img src={p.foto} alt={p.nombre} loading="lazy" className="w-full aspect-square object-cover" /> : <div className="w-full aspect-square bg-[radial-gradient(circle_at_50%_35%,#2a2a31,#131316)] flex items-center justify-center"><Escudo src={d.club.escudo} className="w-16 h-20 opacity-40 grayscale" /></div>}
              <span className="absolute bottom-2 left-2 bg-negro/85 backdrop-blur rounded-lg px-2 py-0.5 titular text-lg num">{pesos(p.precio)}</span>
            </div>
            <div className="p-3 flex-1 flex flex-col gap-2">
              <div className="font-semibold text-sm leading-tight">{p.nombre}</div>
              {wa ? <a href={linkWhatsApp(wa, `Hola, quería consultar por: ${p.nombre} (${pesos(p.precio)}).`)} target="_blank" rel="noreferrer" className="mt-auto flex items-center justify-center gap-1.5 bg-emerald-600 rounded-lg py-2 text-xs font-bold uppercase tracking-wider"><IconoWhatsApp className="w-4 h-4" />Consultar</a>
                : <span className="mt-auto text-xs text-tenue">Consultá en el club</span>}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
