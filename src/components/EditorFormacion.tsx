import { useEffect, useMemo, useState } from 'react'
import type { Citacion, DB, Jugador } from '../data/types'
import { nombreCompeticion, nombreEquipo } from '../data/logic'
import { urlDeFoto } from '../data/nube'
import { DIAS, MESES } from '../lib/util'
import {
  ESQUEMAS, ESQUEMA_DEFECTO, cantidadTitulares, compartirImagen, descargarImagen, dibujarFormacion, nombreArchivo, posiciones,
  type DatosImagen,
} from '../lib/formacion'
import { Boton } from './ui'

const CONDICION = { local: 'Local', visitante: 'Visitante', neutral: 'Neutral' } as const

/** Titulares acomodados al tamaño del esquema y sin jugadores que ya no están citados. */
export function titularesDe(c: Citacion): (string | null)[] {
  const n = cantidadTitulares(c.esquema ?? ESQUEMA_DEFECTO)
  const t = (c.titulares ?? []).map((id) => (id && c.citados.includes(id) ? id : null))
  return Array.from({ length: n }, (_, i) => t[i] ?? null)
}
export const tieneFormacion = (c: Citacion) => !!c.esquema && titularesDe(c).some(Boolean)

/** Lista de citados en el orden del número de camiseta (los que no tienen número, por apellido al final). */
export function citadosOrdenados(db: DB, c: Citacion): Jugador[] {
  return c.citados.map((id) => db.jugadores.find((j) => j.id === id)).filter((j): j is Jugador => !!j)
    .sort((a, b) => (c.dorsales?.[a.id] ?? 999) - (c.dorsales?.[b.id] ?? 999) || a.apellido.localeCompare(b.apellido) || a.nombre.localeCompare(b.nombre))
}

/** Números automáticos: titulares 1, 2, 3… por puesto y suplentes a continuación. */
export function numerar(db: DB, c: Citacion): Record<string, number> {
  const tit = titularesDe(c)
  const out: Record<string, number> = {}
  tit.forEach((id, i) => { if (id) out[id] = i + 1 })
  let n = tit.length + 1
  c.citados.map((id) => db.jugadores.find((j) => j.id === id)).filter((j): j is Jugador => !!j && !(j.id in out))
    .sort((a, b) => a.apellido.localeCompare(b.apellido)).forEach((j) => { out[j.id] = n++ })
  return out
}

export function lineasPartido(c: Citacion): string[] {
  const d = new Date(c.fecha + 'T12:00')
  const l1 = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()} · Partido ${c.hora} h · ${CONDICION[c.condicion]}`
  const l2 = [c.presentacion && `Vestuario ${c.presentacion} h`, c.micro && `Micro${c.microHora ? ` ${c.microHora} h` : ''}${c.microLugar ? ` desde ${c.microLugar}` : ''}${c.microValor ? ` (${c.microValor})` : ''}`].filter(Boolean).join(' · ')
  return [l1, l2, c.lugar && `Lugar: ${c.lugar}`].filter((x): x is string => !!x)
}

export async function datosImagen(db: DB, c: Citacion): Promise<DatosImagen> {
  const tit = titularesDe(c)
  const jug = (id: string) => { const j = db.jugadores.find((x) => x.id === id); return j ? { apellido: j.apellido, nombre: j.nombre, dorsal: c.dorsales?.[id] } : null }
  let escudo = db.config.escudo
  if (escudo?.startsWith('sb:')) escudo = await urlDeFoto(escudo)
  const equipo = nombreEquipo(db, c.equipoId)
  return {
    club: db.config.clubNombre,
    escudo,
    etiqueta: `Citación · ${nombreCompeticion(db, c.competicionId)}`,
    titulo: `${equipo.match(/\d{4}/)?.[0] ?? equipo} vs ${c.rival}`,
    lineas: lineasPartido(c),
    esquema: c.esquema ?? ESQUEMA_DEFECTO,
    titulares: tit.map((id) => (id ? jug(id) : null)),
    suplentes: citadosOrdenados(db, c).filter((j) => !tit.includes(j.id)).map((j) => jug(j.id)!),
    pie: `${db.config.clubNombre} · Temporada ${db.config.temporada}`,
  }
}

/** Vista previa de la imagen con botones para compartir y descargar. */
export function ImagenFormacion({ db, c }: { db: DB; c: Citacion }) {
  const [src, setSrc] = useState('')
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null)
  const [msg, setMsg] = useState('')
  const clave = JSON.stringify([c, db.config.escudo, db.config.clubNombre])
  useEffect(() => {
    let vivo = true
    void datosImagen(db, c).then(dibujarFormacion).then((x) => { if (vivo) { setCv(x); setSrc(x.toDataURL('image/png')) } }).catch(() => setMsg('No se pudo armar la imagen.'))
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  const archivo = nombreArchivo(`citados ${nombreEquipo(db, c.equipoId)} vs ${c.rival} ${c.fecha}`)
  return (
    <div className="mb-3">
      {src ? <img src={src} alt="Formación" className="w-full rounded-xl border border-borde" /> : <div className="aspect-[4/5] rounded-xl bg-panel-2 animate-pulse" />}
      <div className="flex gap-2 mt-2">
        <Boton className="flex-1" disabled={!cv} onClick={async () => { const r = await compartirImagen(cv!, archivo, `Citados ${nombreEquipo(db, c.equipoId)} vs ${c.rival}`); setMsg(r === 'descargada' ? 'Imagen descargada.' : '') }}>Compartir imagen</Boton>
        <Boton v="oscuro" disabled={!cv} onClick={() => void descargarImagen(cv!, archivo)}>Descargar</Boton>
      </div>
      {msg && <p className="text-xs text-tenue mt-1">{msg}</p>}
    </div>
  )
}

/** Armado de la formación: tocás un puesto en la cancha y después el jugador. */
export function EditorFormacion({ db, c, onChange }: { db: DB; c: Citacion; onChange: (p: Partial<Citacion>) => void }) {
  const esquema = c.esquema ?? ESQUEMA_DEFECTO
  const tit = titularesDe(c)
  const pos = useMemo(() => posiciones(esquema), [esquema])
  const [sel, setSel] = useState<number | null>(null)
  const jugadores = citadosOrdenados(db, c)
  const banco = jugadores.filter((j) => !tit.includes(j.id))
  const porId = (id: string | null) => (id ? db.jugadores.find((j) => j.id === id) : undefined)
  const primerVacio = tit.findIndex((x) => !x)
  const activo = sel ?? (primerVacio >= 0 ? primerVacio : null)

  const poner = (jid: string) => {
    if (activo == null) return
    const t = [...tit]
    t[activo] = jid
    const siguiente = t.findIndex((x, i) => !x && i !== activo)
    onChange({ titulares: t, esquema })
    setSel(siguiente >= 0 ? siguiente : null)
  }
  const sacar = (i: number) => { const t = [...tit]; t[i] = null; onChange({ titulares: t, esquema }); setSel(i) }

  return (
    <div>
      <div className="flex flex-col gap-1.5 mb-3">
        {ESQUEMAS.map((g) => (
          <div key={g.titulo} className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-widest text-tenue font-bold w-16">{g.titulo}</span>
            {g.esquemas.map((e) => (
              <button key={e} type="button" onClick={() => { onChange({ esquema: e, titulares: tit }); setSel(null) }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${esquema === e ? 'bg-rojo border-rojo text-white' : 'border-borde text-zinc-300'}`}>{e}</button>
            ))}
          </div>
        ))}
      </div>

      <div className="relative aspect-[4/5] rounded-2xl overflow-hidden border border-white/10 bg-[repeating-linear-gradient(180deg,#1d8642_0_8.33%,#22924a_8.33%_16.66%)]">
        <div className="absolute inset-3 border-2 border-white/50 rounded-sm" />
        <div className="absolute inset-x-3 top-1/2 border-t-2 border-white/50" />
        <div className="absolute left-1/2 top-1/2 w-24 h-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/50" />
        <div className="absolute left-1/2 top-3 w-1/2 h-[14%] -translate-x-1/2 border-2 border-t-0 border-white/50" />
        <div className="absolute left-1/2 bottom-3 w-1/2 h-[14%] -translate-x-1/2 border-2 border-b-0 border-white/50" />
        {pos.map((p, i) => {
          const j = porId(tit[i])
          const marcado = activo === i
          return (
            <button key={i} type="button" onClick={() => setSel(marcado && j ? null : i)} style={{ left: `${8 + p.x * 84}%`, top: `${5 + p.y * 84}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center w-20">
              <span className={`w-11 h-11 rounded-full flex items-center justify-center font-display font-extrabold text-lg shadow-lg border-2 ${marcado ? 'ring-4 ring-white/80' : ''} ${
                !j ? 'border-dashed border-white/70 bg-black/20 text-white/80' : i === 0 ? 'bg-amber-400 border-amber-200 text-negro' : 'border-white bg-[repeating-linear-gradient(90deg,#d6001c_0_6px,#fff_6px_12px)] text-white [text-shadow:0_0_4px_#000,0_0_2px_#000]'}`}>
                {j ? (c.dorsales?.[j.id] ?? '') : '+'}
              </span>
              <span className="mt-0.5 text-[10px] font-bold leading-tight text-white [text-shadow:0_1px_3px_#000] truncate max-w-full">{j ? j.apellido : i === 0 ? 'Arquero' : ''}</span>
            </button>
          )
        })}
      </div>

      {activo != null && porId(tit[activo]) && (
        <Boton type="button" v="oscuro" className="w-full mt-2 text-xs!" onClick={() => sacar(activo)}>Sacar a {porId(tit[activo])!.apellido} de la cancha</Boton>
      )}
      <p className="text-xs text-tenue mt-2 mb-1.5">
        {activo != null ? <>Tocá el jugador para el puesto <b className="text-white">{activo === 0 ? 'arquero' : `#${activo + 1}`}</b>. Los que quedan acá abajo van al banco.</> : 'Formación completa. Tocá un puesto para cambiarlo.'}
      </p>
      <div className="flex flex-wrap gap-1.5 mb-1">
        {banco.map((j) => (
          <button key={j.id} type="button" onClick={() => poner(j.id)} disabled={activo == null}
            className="px-2.5 py-1.5 rounded-lg bg-panel-2 border border-borde text-sm font-semibold active:bg-rojo disabled:opacity-50">
            {c.dorsales?.[j.id] != null && <span className="text-rojo-claro mr-1">{c.dorsales[j.id]}</span>}{j.apellido} <span className="text-tenue font-normal">{j.nombre.split(' ')[0]}</span>
          </button>
        ))}
        {!banco.length && <span className="text-xs text-tenue">No quedan jugadores en el banco.</span>}
      </div>

      <div className="flex items-center justify-between mt-4 mb-1.5">
        <label className="m-0">Números de camiseta</label>
        <Boton type="button" v="oscuro" className="text-xs! px-2! py-1!" onClick={() => onChange({ dorsales: numerar(db, c) })}>Numerar automático</Boton>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {jugadores.map((j) => (
          <label key={j.id} className="flex items-center gap-2 m-0 normal-case tracking-normal text-sm text-white bg-panel-2 border border-borde rounded-lg pl-1 pr-2 py-1">
            <input type="number" inputMode="numeric" min={0} max={99} value={c.dorsales?.[j.id] ?? ''} placeholder="N°"
              className="w-14! py-1! px-1! text-center font-bold"
              onChange={(e) => {
                const d = { ...(c.dorsales ?? {}) }
                if (e.target.value === '') delete d[j.id]
                else d[j.id] = Math.max(0, Math.min(99, Number(e.target.value)))
                onChange({ dorsales: d })
              }} />
            <span className="truncate">{j.apellido}, {j.nombre.split(' ')[0]}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
