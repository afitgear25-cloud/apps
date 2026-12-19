import { useState } from 'react'
import { actualizar, useDB, useUsuario } from '../data/store'
import type { BloquePlan, DB, Planificacion as Plan, Usuario } from '../data/types'
import { equipos, nombreEquipo } from '../data/logic'
import { veEquipo } from '../lib/permisos'
import { DIAS, fechaLarga, hoy, uid } from '../lib/util'
import { Boton, Campo, Chip, Modal, Pestanas, Titulo, Vacio } from '../components/ui'

const TIPOS_BLOQUE = ['Entrada en calor', 'Activación', 'Coordinación', 'Técnica', 'Táctica', 'Juego reducido', 'Físico', 'Pelota parada', 'Fútbol', 'Vuelta a la calma', 'Charla']
const BASE = (): BloquePlan[] => [
  { id: uid(), nombre: 'Entrada en calor', minutos: 15, descripcion: '' },
  { id: uid(), nombre: 'Parte principal', minutos: 45, descripcion: '' },
  { id: uid(), nombre: 'Vuelta a la calma', minutos: 10, descripcion: '' },
]
const minutos = (p: Plan) => p.bloques.reduce((a, b) => a + (b.minutos || 0), 0)
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Próximo día de entrenamiento del equipo según las canchas asignadas (o mañana). */
function proximoEntrenamiento(db: DB, equipoId: string): { fecha: string; hora: string } {
  const hs = db.asignaciones.filter((a) => a.equipoId === equipoId)
  const d = new Date()
  for (let i = 0; i < 8 && hs.length; i++) {
    const x = new Date(d); x.setDate(d.getDate() + i)
    const h = hs.filter((a) => a.dia === x.getDay()).sort((a, b) => a.desde.localeCompare(b.desde))[0]
    if (h) return { fecha: iso(x), hora: h.desde }
  }
  const m = new Date(d); m.setDate(d.getDate() + 1)
  return { fecha: iso(m), hora: '18:00' }
}

export function Planificacion() {
  const db = useDB()
  const u = useUsuario()!
  const [vista, setVista] = useState<'proximas' | 'anteriores'>('proximas')
  const [equipo, setEquipo] = useState('')
  const [form, setForm] = useState<Plan | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const misEquipos = equipos(db).filter((e) => veEquipo(u, e.id))
  const f = hoy()
  const lista = db.planificaciones
    .filter((p) => veEquipo(u, p.equipoId) && (!equipo || p.equipoId === equipo))
    .filter((p) => (vista === 'proximas' ? p.fecha >= f : p.fecha < f))
    .sort((a, b) => (vista === 'proximas' ? 1 : -1) * (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
  const plan = db.planificaciones.find((p) => p.id === abierta)

  const nueva = (): Plan => {
    const eq = equipo || (misEquipos.length === 1 ? misEquipos[0].id : '')
    const pe = eq ? proximoEntrenamiento(db, eq) : { fecha: hoy(), hora: '18:00' }
    return { id: '', equipoId: eq, ...pe, objetivo: '', bloques: BASE(), materiales: '', notas: '', realizado: false, evaluacion: '', por: u.nombre }
  }

  let ultimaFecha = ''
  return (
    <>
      <Titulo sub="Qué se va a trabajar en cada entrenamiento: objetivo, ejercicios por bloque, tiempos y materiales." extra={
        <Boton disabled={!misEquipos.length} onClick={() => setForm(nueva())}>+ Planificar entrenamiento</Boton>
      }>Planificación</Titulo>
      <div className="grid sm:grid-cols-[1fr_260px] gap-2 items-start">
        <Pestanas opciones={[{ id: 'proximas', texto: 'Próximos' }, { id: 'anteriores', texto: 'Anteriores' }]} valor={vista} onChange={setVista} />
        <select value={equipo} onChange={(e) => setEquipo(e.target.value)} className="mb-4">
          <option value="">{u.rol === 'entrenador' ? 'Todos mis equipos' : 'Todas las categorías'}</option>
          {misEquipos.map((e) => <option key={e.id} value={e.id}>{nombreEquipo(db, e.id)}</option>)}
        </select>
      </div>
      {!lista.length && <Vacio>{vista === 'proximas' ? 'No hay entrenamientos planificados.' : 'Todavía no hay entrenamientos anteriores.'}</Vacio>}
      <div className="flex flex-col gap-2">
        {lista.map((p) => {
          const cab = p.fecha !== ultimaFecha ? <div className="text-sm font-bold text-rojo-claro mt-2">{fechaLarga(p.fecha)}{p.fecha === f ? ' · HOY' : ''}</div> : null
          ultimaFecha = p.fecha
          return (
            <div key={p.id}>
              {cab}
              <button onClick={() => setAbierta(p.id)} className="w-full text-left bg-panel border border-borde hover:border-rojo rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-tenue mb-1">
                  <b className="text-white">{p.hora} h</b>
                  <Chip tono="rojo">{nombreEquipo(db, p.equipoId)}</Chip>
                  <Chip>{minutos(p)} min</Chip>
                  {p.realizado && <Chip tono="verde">Realizado</Chip>}
                </div>
                <div className="font-bold">{p.objetivo || 'Entrenamiento'}</div>
                <div className="text-sm text-tenue truncate">{p.bloques.map((b) => `${b.nombre} ${b.minutos}'`).join(' · ')}</div>
              </button>
            </div>
          )
        })}
      </div>
      {form && <FormPlan db={db} u={u} inicial={form} onClose={() => setForm(null)} />}
      {plan && !form && <DetallePlan db={db} p={plan} onClose={() => setAbierta(null)} onEditar={() => setForm(structuredClone(plan))}
        onDuplicar={() => { const pe = proximoEntrenamiento(db, plan.equipoId); setForm({ ...structuredClone(plan), id: '', ...pe, realizado: false, evaluacion: '', por: u.nombre, bloques: plan.bloques.map((b) => ({ ...b, id: uid() })) }); setAbierta(null) }} />}
    </>
  )
}

function FormPlan({ db, u, inicial, onClose }: { db: DB; u: Usuario; inicial: Plan; onClose: () => void }) {
  const [p, setP] = useState(inicial)
  const set = <K extends keyof Plan>(k: K, v: Plan[K]) => setP((x) => ({ ...x, [k]: v }))
  const misEquipos = equipos(db).filter((e) => veEquipo(u, e.id))
  const setBloque = (id: string, c: Partial<BloquePlan>) => set('bloques', p.bloques.map((b) => (b.id === id ? { ...b, ...c } : b)))
  const mover = (i: number, n: number) => { const b = [...p.bloques]; const [x] = b.splice(i, 1); b.splice(i + n, 0, x); set('bloques', b) }
  const anteriores = db.planificaciones.filter((x) => x.equipoId === p.equipoId && x.id !== p.id).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 15)
  const horarios = db.asignaciones.filter((a) => a.equipoId === p.equipoId)
  const total = minutos(p)
  return (
    <Modal titulo={inicial.id ? 'Editar planificación' : 'Planificar entrenamiento'} onClose={onClose}>
      <Campo label="Categoría *">
        <select value={p.equipoId} onChange={(e) => { const pe = proximoEntrenamiento(db, e.target.value); setP((x) => ({ ...x, equipoId: e.target.value, ...(inicial.id ? {} : pe) })) }}>
          <option value="">Elegir…</option>
          {misEquipos.map((e) => <option key={e.id} value={e.id}>{nombreEquipo(db, e.id)}</option>)}
        </select>
      </Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Fecha *"><input type="date" value={p.fecha} onChange={(e) => set('fecha', e.target.value)} /></Campo>
        <Campo label="Hora"><input type="time" value={p.hora} onChange={(e) => set('hora', e.target.value)} /></Campo>
      </div>
      {horarios.length > 0 && <p className="text-xs text-tenue -mt-2 mb-3">Entrena: {horarios.map((h) => `${DIAS[h.dia]} ${h.desde}`).join(' · ')}</p>}
      <Campo label="Objetivo del entrenamiento"><input value={p.objetivo} placeholder="Ej.: salida desde el fondo, presión tras pérdida…" onChange={(e) => set('objetivo', e.target.value)} /></Campo>
      {!inicial.id && anteriores.length > 0 && (
        <Campo label="Copiar ejercicios de un entrenamiento anterior">
          <select value="" onChange={(e) => { const x = anteriores.find((a) => a.id === e.target.value); if (x) setP((y) => ({ ...y, objetivo: y.objetivo || x.objetivo, bloques: x.bloques.map((b) => ({ ...b, id: uid() })), materiales: x.materiales })) }}>
            <option value="">Elegir…</option>
            {anteriores.map((a) => <option key={a.id} value={a.id}>{a.fecha.split('-').reverse().join('/')} · {a.objetivo || 'Entrenamiento'}</option>)}
          </select>
        </Campo>
      )}

      <div className="flex items-center justify-between mb-1.5">
        <label className="m-0">Bloques y ejercicios</label>
        <span className="text-sm font-bold">{total} min</span>
      </div>
      <datalist id="tipos-bloque">{TIPOS_BLOQUE.map((t) => <option key={t} value={t} />)}</datalist>
      <div className="flex flex-col gap-2 mb-2">
        {p.bloques.map((b, i) => (
          <div key={b.id} className="border border-borde rounded-xl p-2.5 bg-panel-2/40">
            <div className="flex gap-2 mb-2">
              <input list="tipos-bloque" value={b.nombre} onChange={(e) => setBloque(b.id, { nombre: e.target.value })} className="flex-1 font-semibold" placeholder="Nombre del bloque" />
              <div className="relative w-24 shrink-0"><input type="number" min={0} value={b.minutos || ''} onChange={(e) => setBloque(b.id, { minutos: Math.max(0, Number(e.target.value)) })} className="pr-9 text-center" /><span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-tenue">min</span></div>
            </div>
            <textarea rows={3} value={b.descripcion} onChange={(e) => setBloque(b.id, { descripcion: e.target.value })} placeholder="Ejercicios, consignas, espacio, cantidad de jugadores, variantes…" />
            <div className="flex justify-end gap-1 mt-1">
              <Boton type="button" v="fantasma" className="text-xs! px-2! py-1!" disabled={i === 0} onClick={() => mover(i, -1)}>↑</Boton>
              <Boton type="button" v="fantasma" className="text-xs! px-2! py-1!" disabled={i === p.bloques.length - 1} onClick={() => mover(i, 1)}>↓</Boton>
              <Boton type="button" v="fantasma" className="text-xs! px-2! py-1!" onClick={() => set('bloques', p.bloques.filter((x) => x.id !== b.id))}>Quitar</Boton>
            </div>
          </div>
        ))}
      </div>
      <Boton type="button" v="oscuro" className="w-full mb-3" onClick={() => set('bloques', [...p.bloques, { id: uid(), nombre: '', minutos: 10, descripcion: '' }])}>+ Agregar bloque</Boton>

      <Campo label="Materiales">
        <textarea rows={2} value={p.materiales} placeholder="Ej.: 20 conos, 10 pelotas, 2 juegos de pecheras, arcos chicos" onChange={(e) => set('materiales', e.target.value)} />
        {db.materiales.length > 0 && <div className="flex flex-wrap gap-1 mt-1.5">
          {db.materiales.map((m) => <button key={m.id} type="button" className="text-xs px-2 py-1 rounded-md border border-borde text-tenue hover:text-white" onClick={() => set('materiales', p.materiales ? `${p.materiales}, ${m.nombre}` : m.nombre)}>+ {m.nombre}</button>)}
        </div>}
      </Campo>
      <Campo label="Notas"><textarea rows={2} value={p.notas} placeholder="Jugadores con cuidado, recordatorios…" onChange={(e) => set('notas', e.target.value)} /></Campo>
      <div className="flex gap-2">
        <Boton grande className="flex-1" disabled={!p.equipoId || !p.fecha} onClick={() => {
          const n: Plan = { ...p, id: p.id || uid(), objetivo: p.objetivo.trim(), bloques: p.bloques.filter((b) => b.nombre.trim() || b.descripcion.trim()) }
          actualizar((d) => { d.planificaciones = [...d.planificaciones.filter((x) => x.id !== n.id), n] }, `${inicial.id ? 'Editó' : 'Planificó'} entrenamiento ${nombreEquipo(db, n.equipoId)} (${n.fecha})`)
          onClose()
        }}>Guardar</Boton>
        {inicial.id && <Boton grande v="oscuro" onClick={() => {
          if (!confirm('¿Borrar esta planificación?')) return
          actualizar((d) => { d.planificaciones = d.planificaciones.filter((x) => x.id !== inicial.id) }, `Borró planificación ${nombreEquipo(db, inicial.equipoId)} (${inicial.fecha})`)
          onClose()
        }}>Borrar</Boton>}
      </div>
    </Modal>
  )
}

function DetallePlan({ db, p, onClose, onEditar, onDuplicar }: { db: DB; p: Plan; onClose: () => void; onEditar: () => void; onDuplicar: () => void }) {
  const [evaluacion, setEvaluacion] = useState(p.evaluacion)
  const [copiado, setCopiado] = useState(false)
  const texto = () => [
    `*Entrenamiento ${nombreEquipo(db, p.equipoId)}*`,
    `${fechaLarga(p.fecha)} · ${p.hora} h · ${minutos(p)} min`,
    p.objetivo ? `Objetivo: ${p.objetivo}` : null, '',
    ...p.bloques.flatMap((b, i) => [`${i + 1}. *${b.nombre}* (${b.minutos}')`, b.descripcion ? b.descripcion : null]),
    p.materiales ? `\nMateriales: ${p.materiales}` : null,
  ].filter((x) => x !== null).join('\n')
  let acum = 0
  return (
    <Modal titulo={p.objetivo || 'Entrenamiento'} onClose={onClose}>
      <div className="flex flex-wrap gap-1.5 mb-3">
        <Chip tono="rojo">{nombreEquipo(db, p.equipoId)}</Chip>
        <Chip>{fechaLarga(p.fecha)} · {p.hora} h</Chip>
        <Chip>{minutos(p)} min</Chip>
        {p.realizado && <Chip tono="verde">Realizado</Chip>}
      </div>
      <div className="flex flex-col gap-2 mb-3">
        {p.bloques.map((b, i) => {
          const desde = acum; acum += b.minutos || 0
          return (
            <div key={b.id} className="flex gap-3">
              <div className="w-12 shrink-0 text-center">
                <div className="w-9 h-9 mx-auto rounded-lg bg-rojo text-white font-display font-extrabold text-lg flex items-center justify-center">{i + 1}</div>
                <div className="text-[10px] text-tenue mt-0.5">{desde}'–{acum}'</div>
              </div>
              <div className="flex-1 bg-panel-2 rounded-xl p-3">
                <div className="flex justify-between gap-2"><b>{b.nombre}</b><span className="text-sm text-tenue whitespace-nowrap">{b.minutos} min</span></div>
                {b.descripcion && <p className="text-sm text-zinc-300 whitespace-pre-line mt-1">{b.descripcion}</p>}
              </div>
            </div>
          )
        })}
      </div>
      {p.materiales && <p className="text-sm mb-2"><b>Materiales:</b> <span className="text-zinc-300">{p.materiales}</span></p>}
      {p.notas && <p className="text-sm mb-3"><b>Notas:</b> <span className="text-zinc-300 whitespace-pre-line">{p.notas}</span></p>}

      <div className="border border-borde rounded-xl p-3 mb-3">
        <label>¿Cómo salió? (después del entrenamiento)</label>
        <textarea rows={2} value={evaluacion} placeholder="Qué funcionó, qué ajustar, quiénes faltaron…" onChange={(e) => setEvaluacion(e.target.value)} />
        <div className="flex gap-2 mt-2">
          <Boton className="flex-1" v={p.realizado ? 'oscuro' : 'rojo'} onClick={() => actualizar((d) => { const x = d.planificaciones.find((y) => y.id === p.id)!; x.realizado = !p.realizado || evaluacion !== p.evaluacion ? true : false; x.evaluacion = evaluacion }, `Marcó realizado el entrenamiento ${nombreEquipo(db, p.equipoId)} (${p.fecha})`)}>
            {p.realizado ? (evaluacion !== p.evaluacion ? 'Guardar evaluación' : 'Marcar como no realizado') : 'Marcar como realizado'}
          </Boton>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Boton onClick={onEditar}>Editar</Boton>
        <Boton v="oscuro" onClick={onDuplicar}>Repetir en otra fecha</Boton>
        <Boton v="oscuro" onClick={async () => { try { await navigator.clipboard.writeText(texto()); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { alert(texto()) } }}>{copiado ? '¡Copiado!' : 'Copiar para WhatsApp'}</Boton>
      </div>
      <p className="text-xs text-tenue mt-3">Planificado por {p.por}.</p>
    </Modal>
  )
}
