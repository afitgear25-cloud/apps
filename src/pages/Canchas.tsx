import { useState } from 'react'
import { actualizar, useDB, useUsuario } from '../data/store'
import type { Asignacion, Cancha, DB } from '../data/types'
import { chocan, equipos, nombreEquipo } from '../data/logic'
import { DIAS, DIAS_CORTO, colorDe, uid } from '../lib/util'
import { exportar } from '../lib/excel'
import { Boton, Campo, Modal, Tarjeta, Titulo, Vacio } from '../components/ui'
import { CanchaSVG, type Ocupante } from '../components/CanchaSVG'

const HORAS = Array.from({ length: 31 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
/** Nombre corto para que entre en la cancha: "Inf 2014", "Juv 2010", "1ra 2006". */
const corto = (db: DB, equipoId: string) => {
  const n = nombreEquipo(db, equipoId)
  const anio = n.split(' ').pop()!
  const div = n.slice(0, -anio.length).trim()
  const abrev = /^primera/i.test(div) ? '1ra' : /^pre/i.test(div) ? 'Preinf' : div.slice(0, 3)
  return `${abrev} ${anio}`.trim()
}

function ocupacion(db: DB, asigs: Asignacion[], mios?: string[]) {
  const o: Record<string, Ocupante[]> = {}
  for (const a of asigs) for (const z of a.zonas) (o[z] ??= []).push({ texto: corto(db, a.equipoId), color: colorDe(a.equipoId), resaltar: mios?.includes(a.equipoId) })
  return o
}

const masHora = (h: string, n: number) => HORAS[Math.min(HORAS.length - 1, HORAS.indexOf(h) + n)] ?? h

interface Asignando { desde: string; hasta: string; equipoId: string; sel: Record<string, string[]> }

export function Canchas() {
  const db = useDB()
  const u = useUsuario()!
  const esCoord = u.rol === 'coordinacion'
  const permitidos = esCoord ? equipos(db).map((e) => e.id) : u.equipos
  const [dia, setDia] = useState(new Date().getDay())
  const delDia = db.asignaciones.filter((a) => a.dia === dia).sort((a, b) => a.desde.localeCompare(b.desde))
  const [hora, setHora] = useState(() => {
    const ahora = new Date()
    const h = `${String(ahora.getHours()).padStart(2, '0')}:${ahora.getMinutes() < 30 ? '00' : '30'}`
    return HORAS.includes(h) ? h : '18:00'
  })
  const [form, setForm] = useState<Asignacion | null>(null)
  const [asig, setAsig] = useState<Asignando | null>(null)
  const puedeEditar = (a: Asignacion) => esCoord || u.equipos.includes(a.equipoId)

  // Qué se ve en las canchas: en "ver", lo que hay a esa hora; al asignar, todo lo que se superpone con el horario elegido.
  const visibles = asig
    ? delDia.filter((a) => a.desde < asig.hasta && asig.desde < a.hasta)
    : delDia.filter((a) => a.desde <= hora && hora < a.hasta)
  const mios = esCoord ? undefined : u.equipos

  const tocar = (canchaId: string, zona: string) => {
    const ocupantes = visibles.filter((a) => a.canchaId === canchaId && a.zonas.includes(zona))
    if (asig) {
      if (ocupantes.length) return // ocupado: no se puede elegir
      const actual = asig.sel[canchaId] ?? []
      setAsig({ ...asig, sel: { ...asig.sel, [canchaId]: actual.includes(zona) ? actual.filter((z) => z !== zona) : [...actual, zona] } })
    } else {
      const a = ocupantes.find(puedeEditar)
      if (a) setForm(structuredClone(a))
    }
  }

  const elegidos = asig ? Object.values(asig.sel).flat().length : 0
  const horarioValido = asig ? asig.desde < asig.hasta : false
  const guardar = () => {
    if (!asig) return
    const nuevas: Asignacion[] = Object.entries(asig.sel).filter(([, z]) => z.length)
      .map(([canchaId, zonas]) => ({ id: uid(), canchaId, dia, desde: asig.desde, hasta: asig.hasta, zonas, equipoId: asig.equipoId }))
    const lugares = nuevas.map((n) => { const c = db.canchas.find((x) => x.id === n.canchaId)!; return `${c.nombre} (${n.zonas.map((z) => c.zonas.find((x) => x.id === z)?.nombre).join(' + ')})` }).join(', ')
    actualizar((d) => { d.asignaciones.push(...nuevas) }, `Cancha: ${nombreEquipo(db, asig.equipoId)} ${DIAS[dia]} ${asig.desde}-${asig.hasta} en ${lugares}`)
    setHora(asig.desde)
    setAsig(null)
  }

  const dibujo = (c: Cancha) => (
    <Tarjeta key={c.id}>
      <div className="font-bold mb-2">{c.nombre}</div>
      <CanchaSVG cancha={c} ocupacion={ocupacion(db, visibles.filter((a) => a.canchaId === c.id), mios)}
        seleccion={asig?.sel[c.id] ?? []} onZona={(z) => tocar(c.id, z)} />
    </Tarjeta>
  )

  return (
    <>
      <Titulo sub="Cancha de 11 = 3 canchas de 9 (con redes a lo largo) · Canchas de 7 = 2 canchas de 5 cada una"
        extra={<>
          <Boton v="oscuro" onClick={() => exportar.canchas(db)}>Bajar Excel</Boton>
          {!asig && permitidos.length > 0 && <Boton onClick={() => setAsig({ desde: hora, hasta: masHora(hora, 3), equipoId: permitidos.length === 1 ? permitidos[0] : '', sel: {} })}>+ Asignar espacio</Boton>}
        </>}>Canchas</Titulo>

      <div className="flex gap-1 overflow-x-auto mb-3">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <button key={d} onClick={() => { setDia(d); if (asig) setAsig({ ...asig, sel: {} }) }} className={`px-4 py-2 rounded-xl text-sm font-bold border ${dia === d ? 'bg-rojo border-rojo' : 'border-borde text-tenue'}`}>
            {DIAS_CORTO[d]} <span className="text-xs opacity-70">({db.asignaciones.filter((a) => a.dia === d).length})</span>
          </button>
        ))}
      </div>

      {!asig ? (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="text-sm text-tenue">Ver cómo están las canchas el {DIAS[dia].toLowerCase()} a las</span>
          <select value={hora} onChange={(e) => setHora(e.target.value)} className="w-auto">{HORAS.map((h) => <option key={h}>{h}</option>)}</select>
          <div className="flex gap-1 overflow-x-auto">
            {[...new Set(delDia.map((a) => a.desde))].map((h) => <button key={h} onClick={() => setHora(h)} className={`text-xs px-2 py-1 rounded-lg border ${hora === h ? 'border-white' : 'border-borde text-tenue'}`}>{h}</button>)}
          </div>
          <span className="w-full text-xs text-tenue">Oscuro = ocupado (con el nombre de la categoría) · Verde = libre{permitidos.length ? ' · Tocá un espacio ocupado por tu categoría para cambiarlo o quitarlo' : ''}</span>
        </div>
      ) : (
        <Tarjeta className="mb-4 border-rojo!">
          <div className="font-bold mb-2">Asignar espacio · {DIAS[dia]}</div>
          <div className="grid grid-cols-[1fr_1fr_2fr] gap-2 items-end">
            <Campo label="1. Desde" className="mb-0!"><select value={asig.desde} onChange={(e) => setAsig({ ...asig, desde: e.target.value, sel: {} })}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select></Campo>
            <Campo label="Hasta" className="mb-0!"><select value={asig.hasta} onChange={(e) => setAsig({ ...asig, hasta: e.target.value, sel: {} })}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select></Campo>
            <Campo label="3. Categoría" className="mb-0!">
              <select value={asig.equipoId} onChange={(e) => setAsig({ ...asig, equipoId: e.target.value })}>
                <option value="">Elegir…</option>
                {permitidos.map((id) => <option key={id} value={id}>{nombreEquipo(db, id)}</option>)}
              </select>
            </Campo>
          </div>
          <p className={`text-sm mt-2 ${elegidos ? 'text-white' : 'text-amber-300'}`}>
            {!horarioValido ? 'El horario de fin tiene que ser después del de inicio.' : elegidos ? `2. Elegiste ${elegidos} espacio${elegidos > 1 ? 's' : ''}. Tocá de nuevo para sacarlo.` : '2. Tocá en las canchas los espacios verdes (libres) que va a usar.'}
          </p>
        </Tarjeta>
      )}
      {asig && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-negro/95 backdrop-blur border-t border-rojo pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-2">
            <div className="flex-1 min-w-0 text-sm">
              <div className="font-semibold truncate">{asig.equipoId ? nombreEquipo(db, asig.equipoId) : 'Falta elegir la categoría'}</div>
              <div className="text-tenue text-xs">{DIAS[dia]} {asig.desde}–{asig.hasta} · {elegidos} espacio{elegidos === 1 ? '' : 's'}</div>
            </div>
            <Boton disabled={!horarioValido || !elegidos || !asig.equipoId} onClick={guardar}>Guardar</Boton>
            <Boton v="oscuro" onClick={() => setAsig(null)}>Cancelar</Boton>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4 mb-6">
        <div className="flex flex-col gap-4">{db.canchas.filter((c) => c.forma === 'f11').map(dibujo)}</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-4">{db.canchas.filter((c) => c.forma !== 'f11').map(dibujo)}</div>
      </div>

      <h2 className={`font-bold mb-2 ${asig ? 'opacity-50' : ''}`}>Todo el {DIAS[dia].toLowerCase()}</h2>
      {!delDia.length && <Vacio>No hay espacios asignados este día.</Vacio>}
      <div className="grid md:grid-cols-3 gap-3">
        {db.canchas.map((c) => {
          const lista = delDia.filter((a) => a.canchaId === c.id)
          if (!lista.length) return null
          return (
            <Tarjeta key={c.id}>
              <div className="font-bold mb-2">{c.nombre}</div>
              <ul className="flex flex-col gap-1.5">
                {lista.map((a) => {
                  const choque = db.asignaciones.some((b) => chocan(a, b))
                  return (
                    <li key={a.id}>
                      <button disabled={!puedeEditar(a)} onClick={() => setForm(structuredClone(a))}
                        className={`w-full text-left flex items-center gap-2 rounded-lg px-2 py-1.5 border ${choque ? 'border-amber-400' : 'border-borde'} ${puedeEditar(a) ? 'hover:border-rojo' : ''}`}>
                        <span className="w-2.5 h-8 rounded" style={{ background: colorDe(a.equipoId) }} />
                        <span className="flex-1 min-w-0">
                          <span className="block font-semibold text-sm truncate">{nombreEquipo(db, a.equipoId)}</span>
                          <span className="block text-xs text-tenue">{a.desde}–{a.hasta} · {a.zonas.map((z) => c.zonas.find((x) => x.id === z)?.nombre.replace('Fútbol ', 'F')).join(' + ')}{choque ? ' · ⚠ choca' : ''}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Tarjeta>
          )
        })}
      </div>

      {asig && <div className="h-20" />}
      {form && <FormAsignacion db={db} inicial={form} equiposPermitidos={permitidos} onClose={() => setForm(null)} />}
    </>
  )
}

function FormAsignacion({ db, inicial, equiposPermitidos, onClose }: { db: DB; inicial: Asignacion; equiposPermitidos: string[]; onClose: () => void }) {
  const [a, setA] = useState(inicial)
  const set = <K extends keyof Asignacion>(k: K, v: Asignacion[K]) => setA((x) => ({ ...x, [k]: v }))
  const cancha = db.canchas.find((c) => c.id === a.canchaId)!
  const otros = db.asignaciones.filter((b) => b.id !== a.id && b.canchaId === a.canchaId && b.dia === a.dia && b.desde < a.hasta && a.desde < b.hasta)
  const choques = otros.filter((b) => b.zonas.some((z) => a.zonas.includes(z)))
  const libres = cancha.zonas.filter((z) => !otros.some((b) => b.zonas.includes(z.id))).map((z) => z.id)
  const valido = a.equipoId && a.zonas.length && a.desde < a.hasta && !choques.length

  const guardar = () => {
    const nueva = { ...a, id: a.id || uid() }
    actualizar((d) => { d.asignaciones = [...d.asignaciones.filter((x) => x.id !== nueva.id), nueva] },
      `Cancha: ${nombreEquipo(db, nueva.equipoId)} ${DIAS[nueva.dia]} ${nueva.desde}-${nueva.hasta} en ${cancha.nombre} (${nueva.zonas.map((z) => cancha.zonas.find((x) => x.id === z)?.nombre).join(' + ')})`)
    onClose()
  }

  return (
    <Modal titulo={inicial.id ? 'Cambiar o quitar espacio' : 'Asignar espacio'} onClose={onClose}>
      <Campo label="Equipo">
        <select value={a.equipoId} onChange={(e) => set('equipoId', e.target.value)}>
          <option value="">Elegí el equipo…</option>
          {equiposPermitidos.map((id) => <option key={id} value={id}>{nombreEquipo(db, id)}</option>)}
        </select>
      </Campo>
      <Campo label="Día">
        <div className="flex gap-1 flex-wrap">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" onClick={() => set('dia', d)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${a.dia === d ? 'bg-rojo border-rojo' : 'border-borde text-tenue'}`}>{DIAS_CORTO[d]}</button>)}
        </div>
      </Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Desde"><select value={a.desde} onChange={(e) => set('desde', e.target.value)}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select></Campo>
        <Campo label="Hasta"><select value={a.hasta} onChange={(e) => set('hasta', e.target.value)}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select></Campo>
      </div>
      <Campo label="Cancha">
        <div className="flex gap-1 flex-wrap">
          {db.canchas.map((c) => <button key={c.id} type="button" onClick={() => setA((x) => ({ ...x, canchaId: c.id, zonas: [] }))} className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${a.canchaId === c.id ? 'bg-white text-negro border-white' : 'border-borde text-tenue'}`}>{c.nombre}</button>)}
        </div>
      </Campo>
      <Campo label="Sector (tocá un atajo o las partes de la cancha)">
        <div className="flex gap-1 flex-wrap mb-2">
          {cancha.atajos.map((t) => {
            const libre = t.zonas.every((z) => libres.includes(z))
            const on = t.zonas.length === a.zonas.length && t.zonas.every((z) => a.zonas.includes(z))
            return <button key={t.nombre} type="button" disabled={!libre} onClick={() => set('zonas', t.zonas)} className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-30 ${on ? 'bg-rojo border-rojo' : 'border-borde text-tenue'}`}>{t.nombre}</button>
          })}
        </div>
        <CanchaSVG cancha={cancha} ocupacion={ocupacion(db, otros)} seleccion={a.zonas}
          onZona={(z) => set('zonas', a.zonas.includes(z) ? a.zonas.filter((x) => x !== z) : [...a.zonas, z])} />
        <p className="text-xs text-tenue mt-1">
          {libres.length ? `Libre en ese horario: ${libres.map((z) => cancha.zonas.find((x) => x.id === z)?.nombre).join(', ')}` : 'No queda lugar libre en esa cancha en ese horario.'}
        </p>
      </Campo>
      {choques.length > 0 && (
        <p className="text-amber-300 text-sm mb-2">⚠ Choca con {choques.map((b) => `${nombreEquipo(db, b.equipoId)} (${b.desde}–${b.hasta})`).join(', ')}. Elegí otro sector u horario.</p>
      )}
      {a.desde >= a.hasta && <p className="text-rojo-claro text-sm mb-2">El horario de fin tiene que ser después del de inicio.</p>}
      <div className="flex gap-2 mt-3">
        <Boton grande className="flex-1" disabled={!valido} onClick={guardar}>Guardar</Boton>
        {inicial.id && <Boton grande v="oscuro" onClick={() => {
          actualizar((d) => { d.asignaciones = d.asignaciones.filter((x) => x.id !== inicial.id) }, `Quitó lugar de ${nombreEquipo(db, inicial.equipoId)} ${DIAS[inicial.dia]} ${inicial.desde}`)
          onClose()
        }}>Quitar</Boton>}
      </div>
    </Modal>
  )
}
