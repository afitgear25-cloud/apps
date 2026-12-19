import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { actualizar, useDB, useUsuario } from '../data/store'
import type { Citacion, DB, Transporte, Usuario } from '../data/types'
import {
  TRANSPORTE, competiciones, equipos, inscriptos, jugadoresDeEquipo, nombreCompeticion, nombreCompleto, nombreEquipo,
  respuestaDe, resumenRespuestas, tituloCitacion,
} from '../data/logic'
import { veEquipo } from '../lib/permisos'
import { borrarFotos, recordarCitacion } from '../data/nube'
import { fechaLarga, hoy, uid } from '../lib/util'
import { Boton, Campo, Chip, FotoInput, Modal, Pestanas, Titulo, Vacio } from '../components/ui'
import { EditorFormacion, ImagenFormacion, citadosOrdenados, tieneFormacion, titularesDe } from '../components/EditorFormacion'

const CONDICION = { local: 'Local', visitante: 'Visitante', neutral: 'Neutral' } as const

export function Citaciones() {
  const db = useDB()
  const u = useUsuario()!
  const [params, setParams] = useSearchParams()
  const [vista, setVista] = useState<'proximas' | 'jugadas'>('proximas')
  const [equipo, setEquipo] = useState('')
  const [form, setForm] = useState<Citacion | null>(null)
  const abierta = db.citaciones.find((c) => c.id === params.get('c'))
  const f = hoy()

  const misEquipos = equipos(db).filter((e) => veEquipo(u, e.id))
  const lista = db.citaciones
    .filter((c) => veEquipo(u, c.equipoId) && (!equipo || c.equipoId === equipo))
    .filter((c) => (vista === 'proximas' ? c.fecha >= f : c.fecha < f))
    .sort((a, b) => (vista === 'proximas' ? 1 : -1) * (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
  const sinCompeticiones = !competiciones(db, true).length

  const nueva = (): Citacion => ({
    id: '', equipoId: equipo || (misEquipos.length === 1 ? misEquipos[0].id : ''), competicionId: competiciones(db, true)[0]?.id ?? '',
    fecha: proximoSabado(), hora: '10:00', presentacion: '', rival: '', condicion: 'local', lugar: '',
    micro: false, microHora: '', microLugar: '', citados: [], notas: '', por: u.nombre,
  })

  return (
    <>
      <Titulo sub="Partidos con la lista de citados. Las familias confirman el transporte desde su app." extra={
        <Boton disabled={sinCompeticiones || !misEquipos.length} onClick={() => setForm(nueva())}>+ Nueva citación</Boton>
      }>Citaciones</Titulo>

      {sinCompeticiones && (
        <div className="bg-amber-400/15 border border-amber-400/40 text-amber-200 rounded-xl p-3 text-sm mb-4">
          Primero hay que cargar las competiciones (AFA, Equipo Rojo, etc.){u.rol === 'coordinacion' ? <> en <Link to="/ajustes" className="underline font-semibold">Ajustes</Link></> : '. Pedíselo a coordinación'}.
        </div>
      )}

      <div className="grid sm:grid-cols-[1fr_260px] gap-2 items-start">
        <Pestanas opciones={[{ id: 'proximas', texto: 'Próximas' }, { id: 'jugadas', texto: 'Jugadas' }]} valor={vista} onChange={setVista} />
        <select value={equipo} onChange={(e) => setEquipo(e.target.value)} className="mb-4">
          <option value="">{u.rol === 'entrenador' ? 'Todos mis equipos' : 'Todas las categorías'}</option>
          {misEquipos.map((e) => <option key={e.id} value={e.id}>{nombreEquipo(db, e.id)}</option>)}
        </select>
      </div>

      {!lista.length && <Vacio>{vista === 'proximas' ? 'No hay citaciones próximas.' : 'Todavía no hay partidos jugados.'}</Vacio>}
      <div className="grid md:grid-cols-2 gap-2">
        {lista.map((c) => <TarjetaCitacion key={c.id} db={db} c={c} onClick={() => setParams({ c: c.id })} />)}
      </div>

      {form && <FormCitacion db={db} u={u} inicial={form} onClose={() => setForm(null)} />}
      {abierta && !form && <DetalleCitacion db={db} u={u} c={abierta} onClose={() => setParams({})} onEditar={() => setForm(structuredClone(abierta))} />}
    </>
  )
}

function proximoSabado() {
  const d = new Date()
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function TarjetaCitacion({ db, c, onClick }: { db: DB; c: Citacion; onClick: () => void }) {
  const r = resumenRespuestas(db, c)
  return (
    <button onClick={onClick} className={`text-left bg-panel border border-borde hover:border-rojo rounded-xl p-3 ${c.suspendida ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-tenue mb-1">
        <span className="font-semibold text-white">{fechaLarga(c.fecha)}</span>
        <span>{c.hora} h</span>
        <Chip tono="rojo">{nombreCompeticion(db, c.competicionId)}</Chip>
        <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
        {c.micro && <Chip>🚌 Micro</Chip>}
        {c.suspendida && <Chip tono="amarillo">Suspendido</Chip>}
      </div>
      <div className="font-bold">{nombreEquipo(db, c.equipoId)} vs {c.rival}</div>
      <div className="text-sm text-tenue flex flex-wrap gap-x-3 mt-1">
        <span>{c.citados.length} citados</span>
        {c.resultado ? <span className="text-white font-semibold">Resultado: {c.resultado.favor} - {c.resultado.contra}</span> : <>
          {c.micro && <span>🚌 {r.micro}</span>}
          <span>🚗 {r.propio}</span>
          <span>❌ {r.no}</span>
          {r.sin > 0 && <span className="text-amber-300">Sin responder: {r.sin}</span>}
        </>}
      </div>
    </button>
  )
}

function FormCitacion({ db, u, inicial, onClose }: { db: DB; u: Usuario; inicial: Citacion; onClose: () => void }) {
  const [c, setC] = useState(inicial)
  const [verTodos, setVerTodos] = useState(false)
  const set = <K extends keyof Citacion>(k: K, v: Citacion[K]) => setC((x) => ({ ...x, [k]: v }))
  const misEquipos = equipos(db).filter((e) => veEquipo(u, e.id))
  const comps = competiciones(db).filter((x) => x.activa || x.id === c.competicionId)
  const candidatos = c.equipoId && c.competicionId ? inscriptos(db, c.equipoId, c.competicionId) : []
  const otros = c.equipoId ? jugadoresDeEquipo(db, c.equipoId).filter((j) => !candidatos.includes(j)) : []
  // Citados que ya no están en el equipo o la competición (por ejemplo, se los cambió después).
  const visibles = [...candidatos, ...(verTodos ? otros : otros.filter((j) => c.citados.includes(j.id)))]
  const anterior = db.citaciones
    .filter((x) => x.id !== c.id && x.equipoId === c.equipoId && x.competicionId === c.competicionId && x.fecha <= c.fecha)
    .sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
  const toggle = (id: string) => set('citados', c.citados.includes(id) ? c.citados.filter((x) => x !== id) : [...c.citados, id])
  const valido = c.equipoId && c.competicionId && c.fecha && c.hora && c.rival.trim() && c.citados.length > 0
  const guardar = () => {
    const dorsales = Object.fromEntries(Object.entries(c.dorsales ?? {}).filter(([id]) => c.citados.includes(id)))
    const nueva: Citacion = { ...c, id: c.id || uid(), rival: c.rival.trim(), por: c.por || u.nombre, dorsales, titulares: c.esquema ? titularesDe(c) : undefined }
    actualizar((d) => {
      d.citaciones = [...d.citaciones.filter((x) => x.id !== nueva.id), nueva]
      // Si alguien dejó de estar citado, su respuesta ya no cuenta.
      d.respuestas = d.respuestas.filter((r) => r.citacionId !== nueva.id || nueva.citados.includes(r.jugadorId))
    }, `${inicial.id ? 'Editó' : 'Creó'} citación: ${tituloCitacion(db, nueva)} (${nueva.fecha})`)
    onClose()
  }
  return (
    <Modal titulo={inicial.id ? 'Editar citación' : 'Nueva citación'} onClose={onClose}>
      <div className="grid grid-cols-1 gap-2">
        <Campo label="Categoría *">
          <select value={c.equipoId} onChange={(e) => setC((x) => ({ ...x, equipoId: e.target.value, citados: [] }))}>
            <option value="">Elegir…</option>
            {misEquipos.map((e) => <option key={e.id} value={e.id}>{nombreEquipo(db, e.id)}</option>)}
          </select>
        </Campo>
      </div>
      <Campo label="Competición *">
        <div className="flex flex-wrap gap-1.5">
          {comps.map((x) => (
            <button key={x.id} type="button" onClick={() => setC((y) => ({ ...y, competicionId: x.id, citados: y.competicionId === x.id ? y.citados : [] }))}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition ${c.competicionId === x.id ? 'bg-rojo border-rojo text-white' : 'border-borde text-zinc-300'}`}>{x.nombre}</button>
          ))}
        </div>
      </Campo>
      <div className="grid grid-cols-3 gap-2">
        <Campo label="Fecha *"><input type="date" value={c.fecha} onChange={(e) => set('fecha', e.target.value)} /></Campo>
        <Campo label="Hora partido *"><input type="time" value={c.hora} onChange={(e) => set('hora', e.target.value)} /></Campo>
        <Campo label="Vestuario"><input type="time" value={c.presentacion} onChange={(e) => set('presentacion', e.target.value)} /></Campo>
      </div>
      <Campo label="Rival *"><input value={c.rival} placeholder="Nombre del club rival" onChange={(e) => set('rival', e.target.value)} /></Campo>
      <Campo label="Condición">
        <div className="flex gap-1.5">
          {(['local', 'visitante', 'neutral'] as const).map((x) => (
            <button key={x} type="button" onClick={() => set('condicion', x)} className={`flex-1 py-2 rounded-lg text-sm font-semibold border ${c.condicion === x ? 'bg-white text-negro border-white' : 'border-borde text-tenue'}`}>{CONDICION[x]}</button>
          ))}
        </div>
      </Campo>
      <Campo label="Lugar"><input value={c.lugar} placeholder={c.condicion === 'visitante' ? 'Cancha del rival, dirección' : 'Cancha de 11…'} onChange={(e) => set('lugar', e.target.value)} /></Campo>

      <label className="flex items-center gap-2 text-sm text-white mb-2"><input type="checkbox" checked={c.micro} onChange={(e) => set('micro', e.target.checked)} /> Hay micro del club</label>
      {c.micro && (
        <div className="grid grid-cols-[110px_1fr_110px] gap-2">
          <Campo label="Sale a las"><input type="time" value={c.microHora} onChange={(e) => set('microHora', e.target.value)} /></Campo>
          <Campo label="Sale de"><input value={c.microLugar} placeholder="Puerta del club" onChange={(e) => set('microLugar', e.target.value)} /></Campo>
          <Campo label="Valor"><input value={c.microValor ?? ''} placeholder="$3.000" onChange={(e) => set('microValor', e.target.value)} /></Campo>
        </div>
      )}

      <div className="flex items-center justify-between mt-2 mb-1">
        <label className="m-0">Citados * <span className="text-white font-bold">{c.citados.length}</span></label>
        <div className="flex gap-1">
          {anterior && <Boton type="button" v="oscuro" className="text-xs! px-2! py-1!" onClick={() => set('citados', [...anterior.citados])} title={`Citación del ${fechaLarga(anterior.fecha)}`}>Repetir últimos</Boton>}
          <Boton type="button" v="fantasma" className="text-xs! px-2! py-1!" onClick={() => set('citados', [...new Set([...c.citados, ...candidatos.map((j) => j.id)])])}>Todos</Boton>
          <Boton type="button" v="fantasma" className="text-xs! px-2! py-1!" onClick={() => set('citados', [])}>Ninguno</Boton>
        </div>
      </div>
      {!c.equipoId ? <p className="text-sm text-tenue mb-3">Elegí la categoría.</p> : (
        <div className="grid grid-cols-2 gap-1.5 max-h-80 overflow-y-auto mb-2 pr-1">
          {visibles.map((j) => {
            const fuera = !candidatos.includes(j)
            const si = c.citados.includes(j.id)
            return (
              <button type="button" key={j.id} onClick={() => toggle(j.id)}
                className={`flex items-center gap-2 text-left rounded-xl border px-2.5 py-2 text-sm transition ${si ? 'bg-rojo/20 border-rojo text-white' : 'bg-panel-2 border-borde text-zinc-300'}`}>
                <span className={`w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center text-xs font-black ${si ? 'bg-rojo border-rojo' : 'border-zinc-600'}`}>{si ? '✓' : ''}</span>
                <span className="min-w-0 leading-tight"><b className="block truncate">{j.apellido}</b><span className="block truncate text-xs text-tenue">{j.nombre}{fuera ? ' · no inscripto' : ''}</span></span>
              </button>
            )
          })}
          {!visibles.length && <p className="text-sm text-tenue p-3">No hay jugadores de {nombreEquipo(db, c.equipoId)} inscriptos en {nombreCompeticion(db, c.competicionId)}. Se marca en la ficha de cada jugador.</p>}
        </div>
      )}
      {c.equipoId && otros.length > 0 && (
        <label className="flex items-center gap-2 text-xs text-tenue mb-3"><input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} /> Mostrar también los {otros.length} no inscriptos en esta competición</label>
      )}

      <Campo label="Qué tienen que llevar"><textarea rows={2} value={c.llevar ?? ''} placeholder="Camiseta alternativa, canilleras, DNI, vianda…" onChange={(e) => set('llevar', e.target.value)} /></Campo>
      <Campo label="Notas para las familias"><textarea rows={2} value={c.notas} placeholder="Cualquier otra aclaración" onChange={(e) => set('notas', e.target.value)} /></Campo>

      {c.citados.length > 0 && (
        <details className="mb-3 border border-borde rounded-xl p-3 bg-panel-2/40" open={!!c.esquema}>
          <summary className="cursor-pointer font-display font-bold uppercase text-lg tracking-wide">Formación y números <span className="text-xs text-tenue normal-case font-sans font-normal tracking-normal">(opcional)</span></summary>
          <div className="mt-3">
            <EditorFormacion db={db} c={c} onChange={(p) => setC((x) => ({ ...x, ...p }))} />
            <label className="flex items-center gap-2 text-sm text-white mt-3 normal-case tracking-normal"><input type="checkbox" checked={!!c.publicarFormacion} onChange={(e) => set('publicarFormacion', e.target.checked)} /> Mostrar la formación a las familias</label>
          </div>
        </details>
      )}
      {inicial.id && <label className="flex items-center gap-2 text-sm text-white mb-3"><input type="checkbox" checked={!!c.suspendida} onChange={(e) => set('suspendida', e.target.checked)} /> Partido suspendido</label>}

      <div className="flex gap-2 mt-2">
        <Boton grande disabled={!valido} onClick={guardar} className="flex-1">Guardar</Boton>
        {inicial.id && <Boton grande v="oscuro" onClick={() => {
          if (!confirm('¿Borrar esta citación y las respuestas de las familias?')) return
          actualizar((d) => {
            d.citaciones = d.citaciones.filter((x) => x.id !== inicial.id)
            d.respuestas = d.respuestas.filter((r) => r.citacionId !== inicial.id)
          }, `Borró citación: ${tituloCitacion(db, inicial)} (${inicial.fecha})`)
          void borrarFotos([inicial.fotoResultado])
          onClose()
        }}>Borrar</Boton>}
      </div>
    </Modal>
  )
}

function DetalleCitacion({ db, u, c, onClose, onEditar }: { db: DB; u: Usuario; c: Citacion; onClose: () => void; onEditar: () => void }) {
  const [favor, setFavor] = useState(c.resultado?.favor ?? '')
  const [contra, setContra] = useState(c.resultado?.contra ?? '')
  const [copiado, setCopiado] = useState(false)
  const [aviso, setAviso] = useState('')
  const r = resumenRespuestas(db, c)
  const citados = citadosOrdenados(db, c)
  const num = (id: string) => c.dorsales?.[id]
  const titulares = titularesDe(c)
  const jugado = c.fecha <= hoy()

  const marcar = (jugadorId: string, estado: Transporte | null) => {
    const j = db.jugadores.find((x) => x.id === jugadorId)!
    actualizar((d) => {
      const id = `${c.id}|${jugadorId}`
      d.respuestas = d.respuestas.filter((x) => x.id !== id)
      if (estado) d.respuestas.push({ id, citacionId: c.id, jugadorId, equipoId: c.equipoId, estado, t: new Date().toISOString(), por: u.nombre })
    }, `Marcó a ${nombreCompleto(j)}: ${estado ? TRANSPORTE[estado].corto : 'sin respuesta'} (${tituloCitacion(db, c)})`)
  }

  const textoWhatsApp = () => [
    `*Citación ${nombreEquipo(db, c.equipoId)} · ${nombreCompeticion(db, c.competicionId)}*`,
    `vs ${c.rival} (${CONDICION[c.condicion].toLowerCase()})`,
    `📅 ${fechaLarga(c.fecha)} · partido ${c.hora} h`,
    c.presentacion ? `👕 Vestuario: ${c.presentacion} h` : null,
    c.lugar ? `📍 ${c.lugar}` : null,
    c.micro ? `🚌 Micro del club${c.microHora ? ` · sale ${c.microHora} h` : ''}${c.microLugar ? ` de ${c.microLugar}` : ''}${c.microValor ? ` · valor ${c.microValor}` : ''}` : null,
    c.llevar ? `🎒 Llevar: ${c.llevar}` : null,
    '',
    ...citados.map((j, i) => `${num(j.id) ?? i + 1}. ${j.apellido}, ${j.nombre}${tieneFormacion(c) && !titulares.includes(j.id) ? ' (S)' : ''}`),
    c.notas ? `\n${c.notas}` : null,
  ].filter((x) => x !== null).join('\n')

  return (
    <Modal titulo={`${nombreEquipo(db, c.equipoId)} vs ${c.rival}`} onClose={onClose}>
      <div className="flex flex-wrap gap-1.5 mb-2">
        <Chip tono="rojo">{nombreCompeticion(db, c.competicionId)}</Chip>
        <Chip tono={c.condicion === 'local' ? 'blanco' : 'gris'}>{CONDICION[c.condicion]}</Chip>
        {c.suspendida && <Chip tono="amarillo">Suspendido</Chip>}
      </div>
      <p className="text-sm">{fechaLarga(c.fecha)} · <b>{c.hora} h</b>{c.presentacion && <> · vestuario {c.presentacion} h</>}</p>
      {c.lugar && <p className="text-sm text-tenue">📍 {c.lugar}</p>}
      {c.micro && <p className="text-sm text-tenue">🚌 Micro: {[c.microHora && `${c.microHora} h`, c.microLugar, c.microValor].filter(Boolean).join(' · ') || 'sí'}</p>}
      {c.llevar && <p className="text-sm text-tenue">🎒 Llevar: {c.llevar}</p>}
      {c.notas && <p className="text-sm text-tenue mt-1">{c.notas}</p>}

      <div className="grid grid-cols-4 gap-1.5 my-3 text-center">
        {c.micro && <Cuenta n={r.micro} texto="Micro" />}
        <Cuenta n={r.propio} texto="Por su cuenta" />
        <Cuenta n={r.no} texto="No va" />
        <Cuenta n={r.sin} texto="Sin responder" alerta={r.sin > 0} />
      </div>

      {tieneFormacion(c) && <>
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="font-display font-extrabold uppercase text-xl">Formación {c.esquema}</h3>
          <Chip tono={c.publicarFormacion ? 'verde' : 'gris'}>{c.publicarFormacion ? 'Visible para familias' : 'Solo staff'}</Chip>
        </div>
        <ImagenFormacion db={db} c={c} />
      </>}

      <div className="border border-borde rounded-xl divide-y divide-borde mb-3">
        {citados.map((j) => {
          const resp = respuestaDe(db, c.id, j.id)
          return (
            <div key={j.id} className="px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 shrink-0 rounded-md bg-rojo text-white font-display font-extrabold flex items-center justify-center">{num(j.id) ?? '–'}</span>
                <span className="flex-1 font-semibold">{nombreCompleto(j)}{tieneFormacion(c) && !titulares.includes(j.id) && <span className="text-xs text-tenue font-normal"> · suplente</span>}</span>
                <select className="w-auto! py-1! text-xs!" value={resp?.estado ?? ''} onChange={(e) => marcar(j.id, (e.target.value || null) as Transporte | null)}>
                  <option value="">Sin responder</option>
                  {(Object.keys(TRANSPORTE) as Transporte[]).filter((t) => c.micro || t !== 'micro').map((t) => <option key={t} value={t}>{TRANSPORTE[t].icono} {TRANSPORTE[t].corto}</option>)}
                </select>
              </div>
              {resp && <div className="text-xs text-tenue">{resp.motivo && <>“{resp.motivo}” · </>}{resp.por === 'familia' ? 'Respondió la familia' : `Cargado por ${resp.por}`} · {new Date(resp.t).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</div>}
            </div>
          )
        })}
      </div>

      {jugado && !c.suspendida && (
        <div className="mb-3">
          <label>Resultado ({nombreEquipo(db, c.equipoId)} - {c.rival})</label>
          <div className="flex gap-2 items-center">
            <input type="number" min={0} className="w-20!" value={favor} onChange={(e) => setFavor(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} />
            <span>-</span>
            <input type="number" min={0} className="w-20!" value={contra} onChange={(e) => setContra(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} />
            <Boton disabled={favor === '' || contra === '' || (favor === c.resultado?.favor && contra === c.resultado?.contra)} onClick={() =>
              actualizar((d) => { d.citaciones.find((x) => x.id === c.id)!.resultado = { favor: Number(favor), contra: Number(contra) } },
                `Cargó resultado ${tituloCitacion(db, c)}: ${favor}-${contra}`)}>Guardar</Boton>
          </div>
          <label className="mt-3">Foto del resultado (opcional: el equipo, la planilla…)</label>
          <FotoInput carpeta="comunidad" max={1400} ancho valor={c.fotoResultado} onChange={(v) => {
            const vieja = c.fotoResultado
            actualizar((d) => { d.citaciones.find((x) => x.id === c.id)!.fotoResultado = v }, `${v ? 'Subió' : 'Quitó'} la foto del resultado de ${tituloCitacion(db, c)}`)
            if (vieja && vieja !== v) void borrarFotos([vieja])
          }} />
        </div>
      )}

      {!jugado && !c.suspendida && r.sin > 0 && (
        <div className="mb-3">
          <Boton v="oscuro" className="w-full" disabled={aviso === 'enviando'} onClick={async () => {
            setAviso('enviando')
            const res = await recordarCitacion(c.id)
            setAviso(res.error ?? (res.enviados ? `Aviso enviado a ${res.enviados} celular${res.enviados === 1 ? '' : 'es'}.` : 'Todavía ninguna familia de la categoría activó los avisos en su celular.'))
          }}>🔔 {aviso === 'enviando' ? 'Enviando…' : `Recordar a las familias (${r.sin} sin responder)`}</Boton>
          {aviso && aviso !== 'enviando' && <p className="text-xs text-tenue mt-1">{aviso}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Boton onClick={onEditar}>Editar</Boton>
        {!tieneFormacion(c) && !c.suspendida && <Boton v="oscuro" onClick={onEditar}>⚽ Armar formación</Boton>}
        <Boton v="oscuro" onClick={async () => {
          try { await navigator.clipboard.writeText(textoWhatsApp()); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { alert(textoWhatsApp()) }
        }}>{copiado ? '¡Copiado!' : 'Copiar lista para WhatsApp'}</Boton>
      </div>
      <p className="text-xs text-tenue mt-3">Creada por {c.por}.</p>
    </Modal>
  )
}

function Cuenta({ n, texto, alerta }: { n: number; texto: string; alerta?: boolean }) {
  return (
    <div className={`rounded-xl border p-2 ${alerta ? 'border-amber-400/50 bg-amber-400/10' : 'border-borde bg-panel-2'}`}>
      <div className="text-xl font-black">{n}</div>
      <div className="text-[11px] text-tenue leading-tight">{texto}</div>
    </div>
  )
}
