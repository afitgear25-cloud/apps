import { useEffect, useRef, useState } from 'react'
import { actualizar, enNube, getDB, reemplazarTodo, restaurarEjemplo, useDB } from '../data/store'
import { subirEscudo, usoEspacio, type UsoEspacio } from '../data/nube'
import type { Competicion, Contacto, DB, Division } from '../data/types'
import { leerEscudo } from '../lib/images'
import { descargar } from '../lib/descargar'
import { hoy, pesos, uid } from '../lib/util'
import { Boton, Campo, Escudo, Tarjeta, Titulo } from '../components/ui'

export function Ajustes() {
  const db = useDB()
  const escudoRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)
  const [nombre, setNombre] = useState(db.config.clubNombre)
  const [verRegistro, setVerRegistro] = useState(false)

  return (
    <>
      <Titulo>Ajustes</Titulo>
      <div className="grid md:grid-cols-2 gap-4">
        <Tarjeta>
          <h2 className="font-bold mb-3">Club</h2>
          <div className="flex items-center gap-4 mb-4">
            <div className="w-24 h-24 rounded-2xl bg-negro border border-borde p-2"><Escudo src={db.config.escudo} className="w-full h-full" /></div>
            <div className="flex flex-col gap-2">
              <input ref={escudoRef} type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                let src = await leerEscudo(f)
                if (enNube) {
                  try { src = await subirEscudo(src) } catch { alert('No se pudo subir el escudo. Revisá la conexión.'); return }
                }
                actualizar((d) => { d.config.escudo = src }, 'Cambió el escudo del club')
                e.target.value = ''
              }} />
              <Boton onClick={() => escudoRef.current?.click()}>Subir escudo</Boton>
              {db.config.escudo && <Boton v="fantasma" onClick={() => actualizar((d) => { delete d.config.escudo }, 'Quitó el escudo')}>Usar el provisorio</Boton>}
            </div>
          </div>
          <Campo label="Nombre del club">
            <div className="flex gap-2">
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
              <Boton disabled={!nombre.trim() || nombre === db.config.clubNombre} onClick={() => actualizar((d) => { d.config.clubNombre = nombre.trim() }, `Cambió el nombre del club a ${nombre.trim()}`)}>Guardar</Boton>
            </div>
          </Campo>
          <Campo label="Temporada">
            <input type="number" value={db.config.temporada} onChange={(e) => { const v = Number(e.target.value); if (v > 2000 && v < 2100) actualizar((d) => { d.config.temporada = v }, `Cambió la temporada a ${v}`) }} />
          </Campo>
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-bold mb-1">Divisiones y categorías</h2>
          <p className="text-sm text-tenue mb-3">Cada año cambian los años de nacimiento: editalos acá al empezar la temporada.</p>
          {[...db.divisiones].sort((a, b) => a.orden - b.orden).map((d) => <FilaDivision key={d.id + d.anios.join()} d={d} />)}
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-bold mb-1">Competiciones</h2>
          <p className="text-sm text-tenue mb-3">Las tiras en las que juega el club (AFA, Equipo Rojo…). En la ficha de cada jugador se marca en cuáles está inscripto, y las citaciones se arman con esos chicos.</p>
          <Competiciones lista={db.config.competiciones ?? []} />
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-bold mb-1">Contacto del club</h2>
          <p className="text-sm text-tenue mb-3">Se muestra en la app de las familias.</p>
          <FormContacto inicial={db.config.contacto ?? {}} />
        </Tarjeta>

        {enNube && <Tarjeta><Espacio /></Tarjeta>}

        <Tarjeta>
          <h2 className="font-bold mb-1">Respaldo</h2>
          <p className="text-sm text-tenue mb-3">{enNube ? 'Los datos están en la nube. Igual podés bajar una copia completa cuando quieras (además del Excel).' : 'Los datos viven en este dispositivo. Bajá un respaldo seguido; con él podés pasar todo a otro celular o computadora.'}</p>
          <div className="flex flex-wrap gap-2">
            <Boton onClick={() => descargar(new Blob([JSON.stringify(getDB())], { type: 'application/json' }), `respaldo-club-${hoy()}.json`)}>Bajar respaldo</Boton>
            {!enNube && <><input ref={backupRef} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              try {
                const data = JSON.parse(await f.text()) as DB
                if (data.version !== 1 || !Array.isArray(data.jugadores)) throw new Error()
                if (confirm('Esto reemplaza todos los datos de este dispositivo por los del respaldo. ¿Seguir?')) reemplazarTodo(data)
              } catch {
                alert('Ese archivo no es un respaldo válido de la app.')
              }
              e.target.value = ''
            }} />
            <Boton v="oscuro" onClick={() => backupRef.current?.click()}>Cargar respaldo</Boton>
            <Boton v="fantasma" onClick={() => { if (confirm('¿Borrar todo y volver a los datos de ejemplo?')) restaurarEjemplo() }}>Volver a datos de ejemplo</Boton></>}
          </div>
        </Tarjeta>

        <Tarjeta>
          <div className="flex justify-between items-center">
            <h2 className="font-bold">Registro de cambios</h2>
            <Boton v="fantasma" onClick={() => setVerRegistro(!verRegistro)}>{verRegistro ? 'Ocultar' : `Ver (${db.registro.length})`}</Boton>
          </div>
          {verRegistro && (
            <ul className="text-sm divide-y divide-borde max-h-96 overflow-y-auto mt-2">
              {db.registro.slice(0, 300).map((r, i) => (
                <li key={i} className="py-1.5"><span className="text-tenue">{new Date(r.t).toLocaleString('es-AR')} · {r.usuario}</span><br />{r.accion}</li>
              ))}
              {!db.registro.length && <li className="text-tenue py-1">Sin cambios todavía.</li>}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  )
}

function FilaDivision({ d }: { d: Division }) {
  const [anios, setAnios] = useState(d.anios.join(', '))
  const [cuota, setCuota] = useState(d.cuota)
  const lista = [...new Set(anios.split(/[\s,;]+/).map(Number).filter((n) => n > 1950 && n < 2100))]
  const cambio = lista.join() !== d.anios.join() || cuota !== d.cuota
  return (
    <div className="border-t border-borde py-3">
      <div className="font-semibold mb-1">{d.nombre}</div>
      <div className="grid grid-cols-[1fr_120px_auto] gap-2 items-end">
        <div><label>Años</label><input value={anios} onChange={(e) => setAnios(e.target.value)} /></div>
        <div><label>Cuota</label><input type="number" min={0} value={cuota} onChange={(e) => setCuota(Math.max(0, Number(e.target.value)))} /></div>
        <Boton disabled={!cambio || !lista.length} onClick={() => actualizar((db) => {
          const x = db.divisiones.find((y) => y.id === d.id)!
          x.anios = lista
          x.cuota = cuota
        }, `${d.nombre}: años ${lista.join(', ')} · cuota ${pesos(cuota)}`)}>Guardar</Boton>
      </div>
    </div>
  )
}

function Competiciones({ lista }: { lista: Competicion[] }) {
  const [nueva, setNueva] = useState('')
  const guardar = (nuevaLista: Competicion[], accion: string) => actualizar((d) => { d.config.competiciones = nuevaLista }, accion)
  const agregar = (nombres: string[]) => {
    const nuevas = nombres.map((n) => n.trim()).filter((n) => n && !lista.some((c) => c.nombre.toLowerCase() === n.toLowerCase()))
    if (nuevas.length) guardar([...lista, ...nuevas.map((nombre) => ({ id: uid(), nombre, activa: true }))], `Agregó competición: ${nuevas.join(', ')}`)
  }
  return (
    <>
      {lista.map((c) => <FilaCompeticion key={c.id} c={c} onGuardar={(x, accion) => guardar(lista.map((y) => (y.id === x.id ? x : y)), accion)} />)}
      {!lista.length && (
        <div className="mb-3">
          <p className="text-sm text-tenue mb-2">Todavía no hay competiciones.</p>
          <Boton v="oscuro" onClick={() => agregar(['AFA', 'Equipo Rojo', 'Equipo Negro'])}>Cargar AFA, Equipo Rojo y Equipo Negro</Boton>
        </div>
      )}
      <div className="flex gap-2 mt-2">
        <input value={nueva} placeholder="Nueva competición" onChange={(e) => setNueva(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { agregar([nueva]); setNueva('') } }} />
        <Boton disabled={!nueva.trim()} onClick={() => { agregar([nueva]); setNueva('') }}>Agregar</Boton>
      </div>
    </>
  )
}

function FilaCompeticion({ c, onGuardar }: { c: Competicion; onGuardar: (c: Competicion, accion: string) => void }) {
  const [nombre, setNombre] = useState(c.nombre)
  return (
    <div className={`flex gap-2 items-center border-t border-borde py-2 ${c.activa ? '' : 'opacity-60'}`}>
      <input value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre de la competición" />
      <Boton disabled={!nombre.trim() || nombre.trim() === c.nombre} onClick={() => onGuardar({ ...c, nombre: nombre.trim() }, `Renombró competición ${c.nombre} → ${nombre.trim()}`)}>Guardar</Boton>
      <Boton v="fantasma" title={c.activa ? 'Deja de aparecer al crear citaciones' : ''} onClick={() => onGuardar({ ...c, activa: !c.activa }, `${c.activa ? 'Desactivó' : 'Activó'} competición ${c.nombre}`)}>{c.activa ? 'Desactivar' : 'Activar'}</Boton>
    </div>
  )
}

function FormContacto({ inicial }: { inicial: Contacto }) {
  const [c, setC] = useState<Contacto>(inicial)
  const set = (k: keyof Contacto, v: string) => setC((x) => ({ ...x, [k]: v }))
  const cambio = JSON.stringify(c) !== JSON.stringify(inicial)
  return (
    <>
      <Campo label="WhatsApp del club"><input inputMode="tel" placeholder="11 5555-5555" value={c.whatsapp ?? ''} onChange={(e) => set('whatsapp', e.target.value)} /></Campo>
      <Campo label="Dirección"><input placeholder="Calle 123, Localidad" value={c.direccion ?? ''} onChange={(e) => set('direccion', e.target.value)} /></Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Instagram"><input placeholder="@club" value={c.instagram ?? ''} onChange={(e) => set('instagram', e.target.value)} /></Campo>
        <Campo label="Facebook"><input placeholder="facebook.com/club" value={c.facebook ?? ''} onChange={(e) => set('facebook', e.target.value)} /></Campo>
      </div>
      <Boton disabled={!cambio} onClick={() => actualizar((d) => { d.config.contacto = c }, 'Actualizó el contacto del club')}>Guardar contacto</Boton>
    </>
  )
}

const LIMITE_FOTOS = 1024 ** 3 // 1 GB del plan gratuito de Supabase
const LIMITE_BASE = 500 * 1024 ** 2 // 500 MB
const CARPETAS: Record<string, string> = { jugadores: 'Fotos de jugadores', comunidad: 'Comunicados y álbumes', ropa: 'Ropa', materiales: 'Materiales', varios: 'Otras' }
const mb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : `${(b / 1024 ** 2).toFixed(b < 10 * 1024 ** 2 ? 1 : 0)} MB`)

function Barra({ usado, total, texto }: { usado: number; total: number; texto: string }) {
  const pct = Math.min(100, (usado / total) * 100)
  const color = pct >= 90 ? 'bg-rojo' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-500'
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm mb-1"><span>{texto}</span><span className="text-tenue">{mb(usado)} de {mb(total)} · {pct < 1 ? '<1' : Math.round(pct)}%</span></div>
      <div className="h-2.5 rounded-full bg-panel-2 overflow-hidden"><div className={`h-full ${color}`} style={{ width: `${Math.max(pct, 1)}%` }} /></div>
    </div>
  )
}

function Espacio() {
  const [uso, setUso] = useState<UsoEspacio | null>(null)
  const [error, setError] = useState('')
  const cargar = () => { setError(''); usoEspacio().then(setUso).catch(() => setError('No se pudo consultar. Revisá la conexión.')) }
  useEffect(cargar, [])
  const pctFotos = uso ? uso.fotos / LIMITE_FOTOS : 0
  return (
    <>
      <div className="flex justify-between items-center mb-1">
        <h2 className="font-bold">Espacio en la nube</h2>
        <Boton v="fantasma" onClick={cargar}>Actualizar</Boton>
      </div>
      <p className="text-sm text-tenue mb-3">Límites del plan gratuito. Si las fotos llegan al límite, hay que borrar álbumes viejos o pasar al plan pago de Supabase.</p>
      {error && <p className="text-sm text-amber-300">{error}</p>}
      {!uso && !error && <p className="text-sm text-tenue">Calculando…</p>}
      {uso && <>
        <Barra usado={uso.fotos} total={LIMITE_FOTOS} texto={`Fotos (${uso.cantidad})`} />
        <Barra usado={uso.base} total={LIMITE_BASE} texto="Datos" />
        {Object.keys(uso.carpetas).length > 0 && (
          <ul className="text-sm text-tenue">
            {Object.entries(uso.carpetas).sort((a, b) => b[1] - a[1]).map(([c, b]) => <li key={c} className="flex justify-between"><span>{CARPETAS[c] ?? c}</span><span>{mb(b)}</span></li>)}
          </ul>
        )}
        {pctFotos >= 0.8 && <p className="text-sm text-amber-300 mt-2">Queda poco espacio para fotos. Borrá álbumes viejos en Comunidad → Fotos.</p>}
      </>}
    </>
  )
}
