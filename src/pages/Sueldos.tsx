import { useState } from 'react'
import { actualizar, useDB, useUsuario } from '../data/store'
import type { DB, MedioPago, PagoSueldo, Personal, Sueldo, Usuario } from '../data/types'
import { hoy, mesActual, pesos, uid } from '../lib/util'
import { Boton, Campo, Chip, Dato, Modal, Pestanas, Tarjeta, Titulo, Vacio } from '../components/ui'
import { Barra, SelectorMes, moverMes, nombreMes } from '../components/Periodo'

const TIPO_PAGO: Record<PagoSueldo['tipo'], string> = { sueldo: 'Sueldo', adelanto: 'Adelanto', extra: 'Extra / premio' }
const pagado = (s?: Sueldo) => (s?.pagos ?? []).reduce((a, p) => a + p.monto, 0)

/** Lo que cobra cada persona en el mes (si no se cargó nada, su sueldo habitual). */
export function sueldoDelMes(db: DB, p: Personal, mes: string): Sueldo {
  return db.sueldos.find((s) => s.id === `${mes}|${p.id}`) ?? { id: `${mes}|${p.id}`, personalId: p.id, mes, monto: p.sueldo, pagos: [] }
}

export function Sueldos() {
  const db = useDB()
  const u = useUsuario()!
  const [vista, setVista] = useState<'mes' | 'personal'>('mes')
  const [mes, setMes] = useState(mesActual())
  const [abierto, setAbierto] = useState<Personal | null>(null)
  const [editar, setEditar] = useState<Personal | null>(null)

  // Activos + los que ya no están pero cobraron algo ese mes.
  const lista = db.personal
    .filter((p) => p.activo || db.sueldos.some((s) => s.id === `${mes}|${p.id}` && s.pagos.length))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
  const filas = lista.map((p) => ({ p, s: sueldoDelMes(db, p, mes) }))
  const total = filas.reduce((a, f) => a + f.s.monto, 0)
  const pago = filas.reduce((a, f) => a + pagado(f.s), 0)

  return (
    <>
      <Titulo sub="Sueldos de profesores y personal: cuánto cobra cada uno, qué se pagó y qué falta." extra={
        <Boton onClick={() => setEditar({ id: '', nombre: '', puesto: '', sueldo: 0, activo: true })}>+ Agregar persona</Boton>
      }>Sueldos</Titulo>
      <Pestanas opciones={[{ id: 'mes', texto: 'Pagos del mes' }, { id: 'personal', texto: `Personal (${db.personal.filter((p) => p.activo).length})` }]} valor={vista} onChange={setVista} />

      {vista === 'mes' && <>
        <div className="max-w-sm mb-4"><SelectorMes mes={mes} onChange={setMes} /></div>
        <div className="grid grid-cols-3 gap-2 mb-4">
          <Dato valor={pesos(total)} texto="A pagar" />
          <Dato valor={pesos(pago)} texto="Pagado" />
          <Dato valor={pesos(Math.max(0, total - pago))} texto="Pendiente" rojo={total - pago > 0} />
        </div>
        {!filas.length && <Vacio>Todavía no cargaste al personal. Tocá <b>+ Agregar persona</b>.</Vacio>}
        <div className="grid md:grid-cols-2 gap-2">
          {filas.map(({ p, s }) => {
            const pg = pagado(s)
            const estado = pg >= s.monto && s.monto > 0 ? 'pagado' : pg > 0 ? 'parcial' : 'pendiente'
            return (
              <button key={p.id} onClick={() => setAbierto(p)} className="text-left bg-panel border border-borde hover:border-rojo rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{p.nombre}{!p.activo && <span className="text-xs text-tenue font-normal"> · ya no está</span>}</div>
                    <div className="text-xs text-tenue truncate">{p.puesto || 'Sin puesto'}</div>
                  </div>
                  <Chip tono={estado === 'pagado' ? 'verde' : estado === 'parcial' ? 'amarillo' : 'gris'}>{estado === 'pagado' ? 'Pagado' : estado === 'parcial' ? 'Parcial' : 'Pendiente'}</Chip>
                </div>
                <div className="flex justify-between text-sm mt-2 mb-1"><span className="text-tenue">Pagado {pesos(pg)}</span><b>{pesos(s.monto)}</b></div>
                <Barra valor={pg} max={s.monto} color={estado === 'pagado' ? 'bg-emerald-500' : 'bg-amber-400'} />
              </button>
            )
          })}
        </div>
      </>}

      {vista === 'personal' && <>
        {!db.personal.length && <Vacio>No hay personal cargado.</Vacio>}
        <ImportarEntrenadores db={db} />
        <div className="grid md:grid-cols-2 gap-2">
          {[...db.personal].sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre)).map((p) => (
            <button key={p.id} onClick={() => setEditar(structuredClone(p))} className={`text-left bg-panel border border-borde hover:border-rojo rounded-xl p-3 ${p.activo ? '' : 'opacity-50'}`}>
              <div className="flex justify-between gap-2"><b className="truncate">{p.nombre}</b><span className="font-display font-extrabold text-lg">{pesos(p.sueldo)}</span></div>
              <div className="text-xs text-tenue">{p.puesto || 'Sin puesto'}{p.telefono ? ` · ${p.telefono}` : ''}{!p.activo ? ' · inactivo' : ''}</div>
            </button>
          ))}
        </div>
      </>}

      {abierto && <Pagos db={db} u={u} p={abierto} mes={mes} onClose={() => setAbierto(null)} />}
      {editar && <FormPersonal db={db} inicial={editar} onClose={() => setEditar(null)} />}
    </>
  )
}

/** Agrega de un toque a los entrenadores que tienen usuario y todavía no están en la lista de sueldos. */
function ImportarEntrenadores({ db }: { db: DB }) {
  const faltan = db.usuarios.filter((x) => x.activo && x.rol === 'entrenador' && !db.personal.some((p) => p.nombre.toLowerCase() === x.nombre.toLowerCase()))
  if (!faltan.length) return null
  return (
    <Tarjeta className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm">Hay {faltan.length} entrenador{faltan.length === 1 ? '' : 'es'} con usuario que no figura{faltan.length === 1 ? '' : 'n'} acá: {faltan.map((x) => x.nombre).join(', ')}.</span>
      <Boton v="oscuro" onClick={() => actualizar((d) => {
        for (const x of faltan) d.personal.push({ id: uid(), nombre: x.nombre, puesto: 'Entrenador', telefono: x.telefono, sueldo: 0, activo: true })
      }, `Agregó ${faltan.length} entrenadores a Sueldos`)}>Agregarlos</Boton>
    </Tarjeta>
  )
}

function FormPersonal({ db, inicial, onClose }: { db: DB; inicial: Personal; onClose: () => void }) {
  const [p, setP] = useState(inicial)
  const set = <K extends keyof Personal>(k: K, v: Personal[K]) => setP((x) => ({ ...x, [k]: v }))
  const historial = Array.from({ length: 6 }, (_, i) => moverMes(mesActual(), -i)).map((m) => ({ m, s: db.sueldos.find((s) => s.id === `${m}|${p.id}`) }))
  return (
    <Modal titulo={inicial.id ? p.nombre || 'Persona' : 'Agregar persona'} onClose={onClose}>
      <Campo label="Nombre y apellido *"><input value={p.nombre} onChange={(e) => set('nombre', e.target.value)} /></Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Puesto"><input value={p.puesto} placeholder="Entrenador Infantiles" onChange={(e) => set('puesto', e.target.value)} /></Campo>
        <Campo label="Teléfono"><input value={p.telefono ?? ''} onChange={(e) => set('telefono', e.target.value)} /></Campo>
      </div>
      <Campo label="Sueldo mensual habitual"><input type="number" min={0} inputMode="numeric" value={p.sueldo || ''} placeholder="0" onChange={(e) => set('sueldo', Math.max(0, Number(e.target.value)))} /></Campo>
      <Campo label="Notas"><textarea rows={2} value={p.notas ?? ''} placeholder="CBU/alias, horas por semana, etc." onChange={(e) => set('notas', e.target.value)} /></Campo>
      <label className="flex items-center gap-2 mb-3"><input type="checkbox" checked={p.activo} onChange={(e) => set('activo', e.target.checked)} /> Sigue trabajando en el club</label>
      {inicial.id && (
        <div className="mb-3">
          <label>Últimos meses</label>
          <div className="border border-borde rounded-xl divide-y divide-borde text-sm">
            {historial.map(({ m, s }) => (
              <div key={m} className="flex justify-between px-3 py-1.5"><span>{nombreMes(m)}</span><span className={s && pagado(s) >= s.monto ? 'text-emerald-300' : 'text-tenue'}>{s ? `${pesos(pagado(s))} de ${pesos(s.monto)}` : '—'}</span></div>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <Boton grande className="flex-1" disabled={!p.nombre.trim()} onClick={() => {
          const n = { ...p, id: p.id || uid(), nombre: p.nombre.trim() }
          actualizar((d) => { d.personal = [...d.personal.filter((x) => x.id !== n.id), n] }, `${inicial.id ? 'Editó' : 'Agregó'} personal: ${n.nombre}`)
          onClose()
        }}>Guardar</Boton>
        {inicial.id && !db.sueldos.some((s) => s.personalId === p.id && s.pagos.length) && (
          <Boton grande v="oscuro" onClick={() => {
            if (!confirm(`¿Borrar a ${p.nombre}?`)) return
            actualizar((d) => { d.personal = d.personal.filter((x) => x.id !== p.id); d.sueldos = d.sueldos.filter((s) => s.personalId !== p.id) }, `Borró personal: ${p.nombre}`)
            onClose()
          }}>Borrar</Boton>
        )}
      </div>
      {inicial.id && db.sueldos.some((s) => s.personalId === p.id && s.pagos.length) && <p className="text-xs text-tenue mt-2">Tiene pagos registrados: si dejó el club, destildá “Sigue trabajando” para conservar el historial.</p>}
    </Modal>
  )
}

function Pagos({ db, u, p, mes, onClose }: { db: DB; u: Usuario; p: Personal; mes: string; onClose: () => void }) {
  const s = sueldoDelMes(db, p, mes)
  const pg = pagado(s)
  const falta = Math.max(0, s.monto - pg)
  const [monto, setMonto] = useState<number | ''>(falta || '')
  const [tipo, setTipo] = useState<PagoSueldo['tipo']>(falta && falta < s.monto ? 'sueldo' : 'sueldo')
  const [medio, setMedio] = useState<MedioPago>('transferencia')
  const [fecha, setFecha] = useState(hoy())
  const [nota, setNota] = useState('')
  const [montoMes, setMontoMes] = useState(s.monto)

  const guardar = (f: (x: Sueldo) => void, accion: string) => actualizar((d) => {
    let x = d.sueldos.find((y) => y.id === s.id)
    if (!x) { x = structuredClone(s); d.sueldos.push(x) }
    f(x)
  }, accion)

  return (
    <Modal titulo={`${p.nombre} · ${nombreMes(mes)}`} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2 mb-3 text-center">
        <div className="bg-panel-2 rounded-xl p-2"><div className="font-display font-extrabold text-xl">{pesos(s.monto)}</div><div className="text-[11px] text-tenue uppercase tracking-wider">Del mes</div></div>
        <div className="bg-panel-2 rounded-xl p-2"><div className="font-display font-extrabold text-xl text-emerald-300">{pesos(pg)}</div><div className="text-[11px] text-tenue uppercase tracking-wider">Pagado</div></div>
        <div className="bg-panel-2 rounded-xl p-2"><div className={`font-display font-extrabold text-xl ${falta ? 'text-amber-300' : ''}`}>{pesos(falta)}</div><div className="text-[11px] text-tenue uppercase tracking-wider">Falta</div></div>
      </div>

      <div className="flex items-end gap-2 mb-4">
        <Campo label="Monto de este mes" className="flex-1 mb-0!"><input type="number" min={0} value={montoMes} onChange={(e) => setMontoMes(Math.max(0, Number(e.target.value)))} /></Campo>
        <Boton v="oscuro" disabled={montoMes === s.monto} onClick={() => guardar((x) => { x.monto = montoMes }, `Cambió el sueldo de ${p.nombre} en ${nombreMes(mes)} a ${pesos(montoMes)}`)}>Guardar</Boton>
      </div>

      {s.pagos.length > 0 && <>
        <label>Pagos registrados</label>
        <div className="border border-borde rounded-xl divide-y divide-borde mb-4">
          {s.pagos.map((x) => (
            <div key={x.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <div className="flex-1 min-w-0">
                <b>{pesos(x.monto)}</b> · {TIPO_PAGO[x.tipo]} · <span className="capitalize">{x.medio}</span>
                <div className="text-xs text-tenue">{x.fecha.split('-').reverse().join('/')} · {x.por}{x.nota ? ` · ${x.nota}` : ''}</div>
              </div>
              <button className="text-tenue hover:text-rojo-claro text-xl px-1" aria-label="Borrar pago" onClick={() => {
                if (confirm(`¿Borrar el pago de ${pesos(x.monto)}?`)) guardar((y) => { y.pagos = y.pagos.filter((z) => z.id !== x.id) }, `Borró un pago de ${pesos(x.monto)} a ${p.nombre}`)
              }}>×</button>
            </div>
          ))}
        </div>
      </>}

      <div className="border border-borde rounded-xl p-3 bg-panel-2/40">
        <div className="font-display font-extrabold uppercase text-lg mb-2">Registrar pago</div>
        <div className="flex gap-1.5 mb-3">
          {(Object.keys(TIPO_PAGO) as PagoSueldo['tipo'][]).map((t) => <button key={t} type="button" onClick={() => setTipo(t)} className={`flex-1 py-2 rounded-lg text-xs font-bold border ${tipo === t ? 'bg-rojo border-rojo' : 'border-borde text-tenue'}`}>{TIPO_PAGO[t]}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Campo label="Monto"><input type="number" min={0} inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} /></Campo>
          <Campo label="Fecha"><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
        </div>
        <div className="flex gap-1.5 mb-3">
          {(['transferencia', 'efectivo'] as const).map((m) => <button key={m} type="button" onClick={() => setMedio(m)} className={`flex-1 py-2 rounded-lg text-sm font-bold border capitalize ${medio === m ? 'bg-white text-negro border-white' : 'border-borde text-tenue'}`}>{m}</button>)}
        </div>
        <Campo label="Nota (opcional)"><input value={nota} placeholder="Ej.: pago por transferencia al alias" onChange={(e) => setNota(e.target.value)} /></Campo>
        <Boton grande className="w-full" disabled={!monto} onClick={() => {
          guardar((x) => { x.pagos.push({ id: uid(), fecha, monto: Number(monto), medio, tipo, nota: nota.trim() || undefined, por: u.nombre }) },
            `Pagó ${pesos(Number(monto))} (${TIPO_PAGO[tipo].toLowerCase()}, ${medio}) a ${p.nombre} por ${nombreMes(mes)}`)
          setMonto(''); setNota('')
        }}>Registrar {monto ? pesos(Number(monto)) : 'pago'}</Boton>
      </div>
      <p className="text-xs text-tenue mt-3">Los pagos de sueldos se suman solos a los gastos en <b>Finanzas</b>.</p>
    </Modal>
  )
}
