import { useMemo, useState } from 'react'
import { actualizar, useDB, useUsuario } from '../data/store'
import type { DB, MedioPago, Movimiento, TipoMovimiento, Usuario } from '../data/types'
import { borrarFotos } from '../data/nube'
import { nombreCompleto } from '../data/logic'
import { hoy, mesActual, pesos, uid } from '../lib/util'
import { Boton, Campo, Chip, Foto, FotoInput, Modal, Pestanas, Tarjeta, Titulo, Vacio } from '../components/ui'
import { Barra, SelectorMes, nombreMes } from '../components/Periodo'

export const CATEGORIAS: Record<TipoMovimiento, string[]> = {
  gasto: ['Arbitrajes', 'Transporte', 'Indumentaria', 'Materiales', 'Mantenimiento', 'Servicios (luz, agua, gas)', 'Inscripciones y federación', 'Alquileres', 'Viáticos', 'Eventos', 'Médico y botiquín', 'Otros'],
  ingreso: ['Micros', 'Sponsors', 'Eventos y rifas', 'Venta de ropa', 'Inscripciones', 'Donaciones', 'Subsidios', 'Buffet', 'Otros'],
}
const CAJAS = ['Caja del club', 'Banco', 'Mercado Pago']
const cajaDeMedio = (m: MedioPago) => (m === 'efectivo' ? 'Caja del club' : 'Banco')

/** Una línea de la lista: los movimientos cargados a mano más los que salen solos de Cuotas y Sueldos. */
interface Linea { id: string; tipo: TipoMovimiento; fecha: string; monto: number; categoria: string; concepto: string; caja: string; quien: string; auto?: 'cuotas' | 'sueldos'; mov?: Movimiento }

function lineas(db: DB, desde: string, hasta: string): Linea[] {
  const enRango = (f: string) => f >= desde && f <= hasta
  const manuales: Linea[] = db.movimientos.filter((m) => enRango(m.fecha)).map((m) => ({ ...m, mov: m }))
  const cuotas: Linea[] = db.pagos.filter((p) => enRango(p.fecha)).map((p) => {
    const j = db.jugadores.find((x) => x.id === p.jugadorId)
    return { id: 'c-' + p.id, tipo: 'ingreso', fecha: p.fecha, monto: p.monto, categoria: 'Cuotas', concepto: `Cuota ${p.mes}${j ? ` · ${nombreCompleto(j)}` : ''}`, caja: cajaDeMedio(p.medio), quien: j ? nombreCompleto(j) : '', auto: 'cuotas' }
  })
  const sueldos: Linea[] = db.sueldos.flatMap((s) => s.pagos.filter((p) => enRango(p.fecha)).map((p) => {
    const per = db.personal.find((x) => x.id === s.personalId)
    return { id: 's-' + p.id, tipo: 'gasto' as const, fecha: p.fecha, monto: p.monto, categoria: 'Sueldos', concepto: `${p.tipo === 'adelanto' ? 'Adelanto' : p.tipo === 'extra' ? 'Extra' : 'Sueldo'} ${nombreMes(s.mes).toLowerCase()} · ${per?.nombre ?? ''}`, caja: cajaDeMedio(p.medio), quien: per?.nombre ?? '', auto: 'sueldos' as const }
  }))
  return [...manuales, ...cuotas, ...sueldos].sort((a, b) => b.fecha.localeCompare(a.fecha))
}

function agrupar(ls: Linea[], k: (l: Linea) => string) {
  const m = new Map<string, number>()
  for (const l of ls) m.set(k(l), (m.get(k(l)) ?? 0) + l.monto)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

export function Finanzas() {
  const db = useDB()
  const u = useUsuario()!
  const [vista, setVista] = useState<'resumen' | 'movimientos'>('resumen')
  const [periodo, setPeriodo] = useState<'mes' | 'anio'>('mes')
  const [mes, setMes] = useState(mesActual())
  const [form, setForm] = useState<Movimiento | null>(null)
  const [filtro, setFiltro] = useState<'todos' | TipoMovimiento>('todos')
  const [cat, setCat] = useState('')
  const [buscar, setBuscar] = useState('')

  const anio = mes.slice(0, 4)
  const [desde, hasta] = periodo === 'mes' ? [`${mes}-01`, `${mes}-31`] : [`${anio}-01-01`, `${anio}-12-31`]
  const todas = useMemo(() => lineas(db, desde, hasta), [db, desde, hasta])
  const ing = todas.filter((l) => l.tipo === 'ingreso')
  const gas = todas.filter((l) => l.tipo === 'gasto')
  const tIng = ing.reduce((a, l) => a + l.monto, 0)
  const tGas = gas.reduce((a, l) => a + l.monto, 0)
  const res = tIng - tGas

  const nuevo = (tipo: TipoMovimiento): Movimiento => ({ id: '', tipo, fecha: hoy(), monto: 0, categoria: '', concepto: '', caja: 'Caja del club', quien: '', medio: 'efectivo', por: u.nombre })
  const visibles = todas.filter((l) => (filtro === 'todos' || l.tipo === filtro) && (!cat || l.categoria === cat)
    && (!buscar || `${l.concepto} ${l.quien} ${l.categoria} ${l.caja}`.toLowerCase().includes(buscar.toLowerCase())))

  return (
    <>
      <Titulo sub="Gastos e ingresos del club. Las cuotas cobradas y los sueldos pagados se suman solos." extra={<>
        <Boton onClick={() => setForm(nuevo('gasto'))}>− Gasto</Boton>
        <Boton v="blanco" onClick={() => setForm(nuevo('ingreso'))}>+ Ingreso</Boton>
      </>}>Finanzas</Titulo>

      <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-start mb-3">
        <div className="max-w-sm w-full">{periodo === 'mes' ? <SelectorMes mes={mes} onChange={setMes} /> : (
          <div className="flex items-center gap-1 bg-panel border border-borde rounded-xl p-1">
            <button className="w-9 h-9 rounded-lg hover:bg-panel-2 text-lg" onClick={() => setMes(`${Number(anio) - 1}${mes.slice(4)}`)}>‹</button>
            <span className="flex-1 text-center font-display font-extrabold text-xl">AÑO {anio}</span>
            <button className="w-9 h-9 rounded-lg hover:bg-panel-2 text-lg" onClick={() => setMes(`${Number(anio) + 1}${mes.slice(4)}`)}>›</button>
          </div>
        )}</div>
        <div className="flex gap-1 bg-panel border border-borde rounded-xl p-1">
          {(['mes', 'anio'] as const).map((p) => <button key={p} onClick={() => setPeriodo(p)} className={`px-4 py-2 rounded-lg text-sm font-semibold ${periodo === p ? 'bg-rojo' : 'text-tenue'}`}>{p === 'mes' ? 'Mes' : 'Año'}</button>)}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <Tarjeta><div className="font-display font-extrabold text-[clamp(1.2rem,5.6vw,2.25rem)] whitespace-nowrap text-emerald-300 num">{pesos(tIng)}</div><div className="text-[11px] uppercase tracking-widest font-bold text-tenue mt-1">Ingresos</div></Tarjeta>
        <Tarjeta><div className="font-display font-extrabold text-[clamp(1.2rem,5.6vw,2.25rem)] whitespace-nowrap text-rojo-claro num">{pesos(tGas)}</div><div className="text-[11px] uppercase tracking-widest font-bold text-tenue mt-1">Gastos</div></Tarjeta>
        <Tarjeta className={res >= 0 ? 'border-emerald-500/50!' : 'border-rojo!'}><div className="font-display font-extrabold text-[clamp(1.2rem,5.6vw,2.25rem)] whitespace-nowrap num">{res < 0 ? '−' : ''}{pesos(Math.abs(res))}</div><div className="text-[11px] uppercase tracking-widest font-bold text-tenue mt-1">{res >= 0 ? 'Superávit' : 'Déficit'}</div></Tarjeta>
      </div>

      <Pestanas opciones={[{ id: 'resumen', texto: 'Resumen' }, { id: 'movimientos', texto: `Movimientos (${todas.length})` }]} valor={vista} onChange={setVista} />

      {vista === 'resumen' && (
        <div className="grid md:grid-cols-2 gap-3">
          <Desglose titulo="Gastos por categoría" filas={agrupar(gas, (l) => l.categoria)} total={tGas} color="bg-rojo" onClick={(c) => { setFiltro('gasto'); setCat(c); setVista('movimientos') }} />
          <Desglose titulo="Ingresos por categoría" filas={agrupar(ing, (l) => l.categoria)} total={tIng} color="bg-emerald-500" onClick={(c) => { setFiltro('ingreso'); setCat(c); setVista('movimientos') }} />
          <Tarjeta className="md:col-span-2">
            <h3 className="font-display font-extrabold uppercase text-xl mb-2">Por caja o cuenta</h3>
            <p className="text-xs text-tenue mb-2">De dónde salió y adónde entró la plata en el período. Cuotas y sueldos: efectivo va a “Caja del club” y transferencia a “Banco”.</p>
            <div className="grid sm:grid-cols-3 gap-2">
              {[...new Set(todas.map((l) => l.caja || 'Sin indicar'))].map((c) => {
                const i = ing.filter((l) => (l.caja || 'Sin indicar') === c).reduce((a, l) => a + l.monto, 0)
                const g = gas.filter((l) => (l.caja || 'Sin indicar') === c).reduce((a, l) => a + l.monto, 0)
                return (
                  <div key={c} className="bg-panel-2 rounded-xl p-3">
                    <div className="font-bold">{c}</div>
                    <div className="text-sm text-emerald-300">Entró {pesos(i)}</div>
                    <div className="text-sm text-rojo-claro">Salió {pesos(g)}</div>
                    <div className="text-sm font-bold mt-1">Neto {i - g < 0 ? '−' : ''}{pesos(Math.abs(i - g))}</div>
                  </div>
                )
              })}
              {!todas.length && <p className="text-sm text-tenue">Sin movimientos en el período.</p>}
            </div>
          </Tarjeta>
          {periodo === 'anio' && <MesAMes db={db} anio={anio} />}
        </div>
      )}

      {vista === 'movimientos' && <>
        <div className="grid sm:grid-cols-[auto_1fr_1fr] gap-2 mb-3">
          <div className="flex gap-1 bg-panel border border-borde rounded-xl p-1">
            {(['todos', 'gasto', 'ingreso'] as const).map((f) => <button key={f} onClick={() => { setFiltro(f); setCat('') }} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${filtro === f ? 'bg-rojo' : 'text-tenue'}`}>{f === 'todos' ? 'Todos' : f === 'gasto' ? 'Gastos' : 'Ingresos'}</button>)}
          </div>
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Todas las categorías</option>
            {[...new Set(todas.filter((l) => filtro === 'todos' || l.tipo === filtro).map((l) => l.categoria))].sort().map((c) => <option key={c}>{c}</option>)}
          </select>
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar concepto, proveedor…" />
        </div>
        {!visibles.length && <Vacio>No hay movimientos con ese filtro.</Vacio>}
        <div className="border border-borde rounded-xl divide-y divide-borde bg-panel">
          {visibles.map((l) => (
            <button key={l.id} disabled={!!l.auto} onClick={() => l.mov && setForm(structuredClone(l.mov))} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-panel-2 disabled:hover:bg-transparent">
              <div className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center font-black ${l.tipo === 'ingreso' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rojo/15 text-rojo-claro'}`}>{l.tipo === 'ingreso' ? '+' : '−'}</div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{l.concepto || l.categoria}</div>
                <div className="text-xs text-tenue truncate">{l.fecha.split('-').reverse().join('/')} · {l.categoria} · {l.caja}{l.quien && l.auto !== 'cuotas' ? ` · ${l.quien}` : ''}{l.auto ? ` · automático (${l.auto === 'cuotas' ? 'Cuotas' : 'Sueldos'})` : ''}</div>
              </div>
              {l.mov?.comprobante && <span className="text-xs text-tenue" title="Tiene comprobante">📎</span>}
              <div className={`font-display font-extrabold text-lg num whitespace-nowrap ${l.tipo === 'ingreso' ? 'text-emerald-300' : 'text-rojo-claro'}`}>{l.tipo === 'gasto' ? '−' : '+'}{pesos(l.monto)}</div>
            </button>
          ))}
        </div>
      </>}

      {form && <FormMovimiento db={db} u={u} inicial={form} onClose={() => setForm(null)} />}
    </>
  )
}

function Desglose({ titulo, filas, total, color, onClick }: { titulo: string; filas: [string, number][]; total: number; color: string; onClick: (c: string) => void }) {
  const max = filas[0]?.[1] ?? 0
  return (
    <Tarjeta>
      <h3 className="font-display font-extrabold uppercase text-xl mb-3">{titulo}</h3>
      {!filas.length && <p className="text-sm text-tenue">Nada en el período.</p>}
      <div className="flex flex-col gap-2.5">
        {filas.map(([c, v]) => (
          <button key={c} onClick={() => onClick(c)} className="text-left">
            <div className="flex justify-between text-sm mb-1"><span>{c}</span><span className="font-semibold num">{pesos(v)} <span className="text-tenue font-normal">{total ? Math.round((v / total) * 100) : 0}%</span></span></div>
            <Barra valor={v} max={max} color={color} />
          </button>
        ))}
      </div>
    </Tarjeta>
  )
}

function MesAMes({ db, anio }: { db: DB; anio: string }) {
  const meses = Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`)
  const datos = meses.map((m) => {
    const ls = lineas(db, `${m}-01`, `${m}-31`)
    return { m, i: ls.filter((l) => l.tipo === 'ingreso').reduce((a, l) => a + l.monto, 0), g: ls.filter((l) => l.tipo === 'gasto').reduce((a, l) => a + l.monto, 0) }
  })
  const max = Math.max(1, ...datos.flatMap((d) => [d.i, d.g]))
  return (
    <Tarjeta className="md:col-span-2">
      <h3 className="font-display font-extrabold uppercase text-xl mb-1">Mes a mes</h3>
      <div className="flex gap-3 text-xs text-tenue mb-3"><span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500 mr-1" />Ingresos</span><span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-rojo mr-1" />Gastos</span></div>
      <div className="grid grid-cols-12 gap-1 items-end h-40">
        {datos.map((d) => (
          <div key={d.m} className="flex flex-col items-center gap-1 h-full justify-end" title={`${nombreMes(d.m)}: ingresos ${pesos(d.i)}, gastos ${pesos(d.g)}`}>
            <div className="flex items-end gap-0.5 w-full justify-center flex-1">
              <div className="w-1/2 max-w-3 bg-emerald-500 rounded-t" style={{ height: `${(d.i / max) * 100}%` }} />
              <div className="w-1/2 max-w-3 bg-rojo rounded-t" style={{ height: `${(d.g / max) * 100}%` }} />
            </div>
            <span className="text-[10px] text-tenue uppercase">{nombreMes(d.m).slice(0, 3)}</span>
          </div>
        ))}
      </div>
    </Tarjeta>
  )
}

function FormMovimiento({ db, u, inicial, onClose }: { db: DB; u: Usuario; inicial: Movimiento; onClose: () => void }) {
  const [m, setM] = useState(inicial)
  const set = <K extends keyof Movimiento>(k: K, v: Movimiento[K]) => setM((x) => ({ ...x, [k]: v }))
  const gasto = m.tipo === 'gasto'
  const cats = [...new Set([...CATEGORIAS[m.tipo], ...db.movimientos.filter((x) => x.tipo === m.tipo).map((x) => x.categoria)])].filter(Boolean)
  const cajas = [...new Set([...CAJAS, ...db.movimientos.map((x) => x.caja)])].filter(Boolean)
  const quienes = [...new Set(db.movimientos.filter((x) => x.tipo === m.tipo).map((x) => x.quien))].filter(Boolean)
  const valido = m.monto > 0 && m.categoria.trim() && m.fecha
  return (
    <Modal titulo={`${inicial.id ? 'Editar' : 'Nuevo'} ${gasto ? 'gasto' : 'ingreso'}`} onClose={onClose}>
      <div className="flex gap-1 bg-panel-2 border border-borde rounded-xl p-1 mb-3">
        {(['gasto', 'ingreso'] as const).map((t) => <button key={t} type="button" onClick={() => setM((x) => ({ ...x, tipo: t, categoria: x.tipo === t ? x.categoria : '' }))} className={`flex-1 py-2 rounded-lg text-sm font-bold ${m.tipo === t ? (t === 'gasto' ? 'bg-rojo' : 'bg-emerald-600') : 'text-tenue'}`}>{t === 'gasto' ? 'Gasto' : 'Ingreso'}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Monto *"><input type="number" min={0} inputMode="decimal" value={m.monto || ''} placeholder="0" className="text-lg font-bold" autoFocus={!inicial.id} onChange={(e) => set('monto', Math.max(0, Number(e.target.value)))} /></Campo>
        <Campo label="Fecha *"><input type="date" value={m.fecha} onChange={(e) => set('fecha', e.target.value)} /></Campo>
      </div>
      <Campo label="Categoría *">
        <div className="flex flex-wrap gap-1.5">
          {cats.map((c) => <button key={c} type="button" onClick={() => set('categoria', c)} className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${m.categoria === c ? (gasto ? 'bg-rojo border-rojo' : 'bg-emerald-600 border-emerald-600') : 'border-borde text-zinc-300'}`}>{c}</button>)}
        </div>
      </Campo>
      <Campo label={gasto ? '¿De qué es?' : '¿Por qué entra?'}><input value={m.concepto} placeholder={gasto ? 'Ej.: árbitros fecha 12, 10 pelotas N°5…' : 'Ej.: sponsor de diciembre, rifa navideña…'} onChange={(e) => set('concepto', e.target.value)} /></Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo label={gasto ? '¿De dónde sale la plata?' : '¿Adónde entra?'}>
          <input list="cajas" value={m.caja} onChange={(e) => set('caja', e.target.value)} />
          <datalist id="cajas">{cajas.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        <Campo label={gasto ? 'Proveedor / a quién' : '¿Quién la pone?'}>
          <input list="quienes" value={m.quien} placeholder={gasto ? 'Liga, transporte…' : 'Sponsor, familias…'} onChange={(e) => set('quien', e.target.value)} />
          <datalist id="quienes">{quienes.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
      </div>
      <Campo label="Medio de pago">
        <div className="flex gap-1.5">
          {(['efectivo', 'transferencia'] as MedioPago[]).map((x) => <button key={x} type="button" onClick={() => set('medio', x)} className={`flex-1 py-2 rounded-lg text-sm font-bold border capitalize ${m.medio === x ? 'bg-white text-negro border-white' : 'border-borde text-tenue'}`}>{x}</button>)}
        </div>
      </Campo>
      <Campo label="Comprobante (foto del ticket o factura)"><FotoInput carpeta="comprobantes" max={1400} ancho valor={m.comprobante} onChange={(v) => set('comprobante', v)} /></Campo>
      <Campo label="Notas"><textarea rows={2} value={m.notas ?? ''} onChange={(e) => set('notas', e.target.value)} /></Campo>
      <div className="flex gap-2">
        <Boton grande className="flex-1" disabled={!valido} onClick={() => {
          const n: Movimiento = { ...m, id: m.id || uid(), concepto: m.concepto.trim(), caja: m.caja.trim(), quien: m.quien.trim(), categoria: m.categoria.trim(), por: m.por || u.nombre }
          actualizar((d) => { d.movimientos = [...d.movimientos.filter((x) => x.id !== n.id), n] }, `${inicial.id ? 'Editó' : 'Cargó'} ${n.tipo} de ${pesos(n.monto)}: ${n.categoria}${n.concepto ? ` (${n.concepto})` : ''}`)
          if (inicial.comprobante && inicial.comprobante !== n.comprobante) void borrarFotos([inicial.comprobante])
          onClose()
        }}>Guardar</Boton>
        {inicial.id && <Boton grande v="oscuro" onClick={() => {
          if (!confirm('¿Borrar este movimiento?')) return
          actualizar((d) => { d.movimientos = d.movimientos.filter((x) => x.id !== inicial.id) }, `Borró ${inicial.tipo} de ${pesos(inicial.monto)}: ${inicial.categoria}`)
          void borrarFotos([inicial.comprobante])
          onClose()
        }}>Borrar</Boton>}
      </div>
      {inicial.id && <p className="text-xs text-tenue mt-3">Cargado por {inicial.por}. {inicial.comprobante && <Chip>Con comprobante</Chip>}</p>}
      {inicial.comprobante && <div className="mt-2"><Foto src={inicial.comprobante} alt="Comprobante" className="w-full max-h-96 object-contain rounded-xl" /></div>}
    </Modal>
  )
}
