import { useRef, useState } from 'react'
import { actualizar, enNube, useDB, useUsuario } from '../data/store'
import { borrarFotos, subirFoto } from '../data/nube'
import type { Album, Comunicado, DB, Usuario } from '../data/types'
import { equipos, nombreEquipo } from '../data/logic'
import { veEquipo } from '../lib/permisos'
import { achicarFoto } from '../lib/images'
import { fechaLarga, hoy, uid } from '../lib/util'
import { Boton, Campo, Chip, Foto, FotoInput, Modal, Pestanas, Tarjeta, Titulo, Vacio } from '../components/ui'

export const LINK_FAMILIAS = 'https://club-atletico-familias.vercel.app'

type Vista = 'comunicados' | 'fotos' | 'codigos'

export function Comunidad() {
  const db = useDB()
  const u = useUsuario()!
  const [vista, setVista] = useState<Vista>('comunicados')
  return (
    <>
      <Titulo sub={<>Lo que se publica acá lo ven las familias en su app: <a href={LINK_FAMILIAS} target="_blank" rel="noreferrer" className="text-rojo-claro underline">{LINK_FAMILIAS.replace('https://', '')}</a></>}>Comunidad</Titulo>
      <Pestanas opciones={[{ id: 'comunicados', texto: 'Comunicados' }, { id: 'fotos', texto: 'Fotos' }, { id: 'codigos', texto: 'Códigos de acceso' }]} valor={vista} onChange={setVista} />
      {vista === 'comunicados' && <Comunicados db={db} u={u} />}
      {vista === 'fotos' && <Fotos db={db} u={u} />}
      {vista === 'codigos' && <Codigos db={db} u={u} />}
    </>
  )
}

const puedeEditar = (u: Usuario, eqs: string[]) => u.rol === 'coordinacion' || (eqs.length > 0 && eqs.every((e) => u.equipos.includes(e)))
const destino = (db: DB, eqs: string[]) => (eqs.length ? eqs.map((e) => nombreEquipo(db, e)).join(', ') : 'Todo el club')

/** Selector de categorías. Coordinación puede dejarlo vacío (= todo el club); el entrenador, solo las suyas. */
function ElegirEquipos({ db, u, valor, onChange }: { db: DB; u: Usuario; valor: string[]; onChange: (v: string[]) => void }) {
  const lista = equipos(db).filter((e) => veEquipo(u, e.id))
  return (
    <Campo label={u.rol === 'coordinacion' ? 'Para (sin marcar = todo el club)' : 'Para qué categorías *'}>
      <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto">
        {u.rol === 'coordinacion' && (
          <button type="button" onClick={() => onChange([])} className={`text-xs px-2.5 py-1.5 rounded-lg border font-semibold ${!valor.length ? 'bg-white text-negro border-white' : 'border-borde text-tenue'}`}>Todo el club</button>
        )}
        {lista.map((e) => {
          const on = valor.includes(e.id)
          return <button key={e.id} type="button" onClick={() => onChange(on ? valor.filter((x) => x !== e.id) : [...valor, e.id])} className={`text-xs px-2.5 py-1.5 rounded-lg border font-semibold ${on ? 'bg-rojo border-rojo' : 'border-borde text-tenue'}`}>{nombreEquipo(db, e.id)}</button>
        })}
      </div>
    </Campo>
  )
}

// ---------- Comunicados ----------
function Comunicados({ db, u }: { db: DB; u: Usuario }) {
  const [form, setForm] = useState<Comunicado | null>(null)
  const lista = [...db.comunicados]
    .filter((c) => u.rol === 'coordinacion' || !c.equipos.length || c.equipos.some((e) => u.equipos.includes(e)))
    .sort((a, b) => Number(b.fijado) - Number(a.fijado) || b.fecha.localeCompare(a.fecha))
  const nuevo = (): Comunicado => ({ id: '', titulo: '', texto: '', equipos: u.rol === 'entrenador' && u.equipos.length === 1 ? [...u.equipos] : [], fijado: false, fecha: '', por: u.nombre })
  return (
    <>
      <div className="flex justify-end mb-3"><Boton onClick={() => setForm(nuevo())}>+ Nuevo comunicado</Boton></div>
      {!lista.length && <Vacio>Todavía no hay comunicados.</Vacio>}
      <div className="flex flex-col gap-2">
        {lista.map((c) => (
          <Tarjeta key={c.id} className="flex gap-3">
            {c.imagen && <Foto src={c.imagen} alt="" className="w-20 h-20 rounded-xl shrink-0" />}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5 items-center text-xs text-tenue mb-1">
                {c.fijado && <Chip tono="rojo">📌 Fijado</Chip>}
                <span>{new Date(c.fecha).toLocaleDateString('es-AR')} · {c.por}</span>
                <Chip>{destino(db, c.equipos)}</Chip>
              </div>
              <div className="font-bold">{c.titulo}</div>
              <p className="text-sm text-tenue whitespace-pre-line line-clamp-3">{c.texto}</p>
            </div>
            {puedeEditar(u, c.equipos) && <Boton v="fantasma" onClick={() => setForm(structuredClone(c))}>Editar</Boton>}
          </Tarjeta>
        ))}
      </div>
      {form && <FormComunicado db={db} u={u} inicial={form} onClose={() => setForm(null)} />}
    </>
  )
}

function FormComunicado({ db, u, inicial, onClose }: { db: DB; u: Usuario; inicial: Comunicado; onClose: () => void }) {
  const [c, setC] = useState(inicial)
  const set = <K extends keyof Comunicado>(k: K, v: Comunicado[K]) => setC((x) => ({ ...x, [k]: v }))
  const valido = c.titulo.trim() && (c.texto.trim() || c.imagen) && puedeEditar(u, c.equipos)
  return (
    <Modal titulo={inicial.id ? 'Editar comunicado' : 'Nuevo comunicado'} onClose={onClose}>
      <Campo label="Título *"><input value={c.titulo} maxLength={120} placeholder="Ej.: Se suspenden los entrenamientos por lluvia" onChange={(e) => set('titulo', e.target.value)} /></Campo>
      <Campo label="Texto"><textarea rows={5} value={c.texto} maxLength={3000} onChange={(e) => set('texto', e.target.value)} /></Campo>
      <Campo label="Imagen (opcional, por ejemplo un flyer)"><FotoInput carpeta="comunidad" valor={c.imagen} onChange={(v) => set('imagen', v)} /></Campo>
      <ElegirEquipos db={db} u={u} valor={c.equipos} onChange={(v) => set('equipos', v)} />
      <label className="flex items-center gap-2 text-sm text-white mb-3"><input type="checkbox" checked={c.fijado} onChange={(e) => set('fijado', e.target.checked)} /> Fijar arriba (importante)</label>
      <div className="flex gap-2">
        <Boton grande className="flex-1" disabled={!valido} onClick={() => {
          const nuevo: Comunicado = { ...c, id: c.id || uid(), titulo: c.titulo.trim(), texto: c.texto.trim(), fecha: c.fecha || new Date().toISOString() }
          actualizar((d) => { d.comunicados = [...d.comunicados.filter((x) => x.id !== nuevo.id), nuevo] }, `${inicial.id ? 'Editó' : 'Publicó'} comunicado: ${nuevo.titulo}`)
          if (inicial.imagen && inicial.imagen !== nuevo.imagen) void borrarFotos([inicial.imagen])
          onClose()
        }}>{inicial.id ? 'Guardar' : 'Publicar'}</Boton>
        {inicial.id && <Boton grande v="oscuro" onClick={() => {
          if (!confirm('¿Borrar este comunicado? Las familias dejan de verlo.')) return
          actualizar((d) => { d.comunicados = d.comunicados.filter((x) => x.id !== inicial.id) }, `Borró comunicado: ${inicial.titulo}`)
          void borrarFotos([inicial.imagen])
          onClose()
        }}>Borrar</Boton>}
      </div>
    </Modal>
  )
}

// ---------- Fotos ----------
function Fotos({ db, u }: { db: DB; u: Usuario }) {
  const [abierto, setAbierto] = useState<Album | null>(null)
  const lista = [...db.albumes]
    .filter((a) => u.rol === 'coordinacion' || !a.equipos.length || a.equipos.some((e) => u.equipos.includes(e)))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
  return (
    <>
      <div className="bg-amber-400/10 border border-amber-400/40 text-amber-200 rounded-xl p-3 text-sm mb-3">
        Subí fotos de chicos solo si la familia dio la autorización. Las fotos se ven únicamente dentro de la app de las familias, no en internet abierto.
      </div>
      <div className="flex justify-end mb-3">
        <Boton onClick={() => setAbierto({ id: '', titulo: '', fecha: hoy(), equipos: u.rol === 'entrenador' && u.equipos.length === 1 ? [...u.equipos] : [], fotos: [], por: u.nombre })}>+ Nuevo álbum</Boton>
      </div>
      {!lista.length && <Vacio>Todavía no hay álbumes.</Vacio>}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {lista.map((a) => (
          <button key={a.id} onClick={() => setAbierto(structuredClone(a))} className="text-left bg-panel border border-borde hover:border-rojo rounded-xl overflow-hidden">
            <Foto src={a.fotos[0]} alt={a.titulo} className="w-full aspect-[4/3]" />
            <div className="p-2">
              <div className="font-semibold text-sm truncate">{a.titulo}</div>
              <div className="text-xs text-tenue truncate">{a.fotos.length} fotos · {destino(db, a.equipos)}</div>
            </div>
          </button>
        ))}
      </div>
      {abierto && <FormAlbum db={db} u={u} inicial={abierto} onClose={() => setAbierto(null)} />}
    </>
  )
}

function FormAlbum({ db, u, inicial, onClose }: { db: DB; u: Usuario; inicial: Album; onClose: () => void }) {
  const [a, setA] = useState(inicial)
  const [subiendo, setSubiendo] = useState<{ hechas: number; total: number } | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  const set = <K extends keyof Album>(k: K, v: Album[K]) => setA((x) => ({ ...x, [k]: v }))
  const editable = puedeEditar(u, a.equipos)
  // Si se cierra sin guardar, se borran las fotos que se subieron recién.
  const cerrar = () => { void borrarFotos(a.fotos.filter((f) => !inicial.fotos.includes(f))); onClose() }
  const valido = a.titulo.trim() && a.fotos.length > 0 && editable
  return (
    <Modal titulo={inicial.id ? a.titulo || 'Álbum' : 'Nuevo álbum'} onClose={cerrar}>
      <Campo label="Título *"><input value={a.titulo} maxLength={100} placeholder="Ej.: Torneo de invierno 2014" onChange={(e) => set('titulo', e.target.value)} /></Campo>
      <Campo label="Fecha"><input type="date" value={a.fecha} onChange={(e) => set('fecha', e.target.value)} /></Campo>
      <ElegirEquipos db={db} u={u} valor={a.equipos} onChange={(v) => set('equipos', v)} />
      <input ref={ref} type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
        const files = [...(e.target.files ?? [])].slice(0, 60)
        e.target.value = ''
        if (!files.length) return
        if (enNube && !navigator.onLine) { alert('Para subir fotos hace falta conexión.'); return }
        setSubiendo({ hechas: 0, total: files.length })
        const nuevas: string[] = []
        for (const f of files) {
          try {
            const ref = await subirFoto(await achicarFoto(f, 1400, 0.8), 'comunidad')
            if (!enNube || ref.startsWith('sb:')) nuevas.push(ref)
          } catch { /* se saltea la foto que no se pudo leer */ }
          setSubiendo((s) => s && { ...s, hechas: s.hechas + 1 })
        }
        setA((x) => ({ ...x, fotos: [...x.fotos, ...nuevas] }))
        setSubiendo(null)
        if (nuevas.length < files.length) alert(`No se pudieron subir ${files.length - nuevas.length} fotos. Revisá la conexión y probá de nuevo.`)
      }} />
      <div className="flex items-center justify-between mb-2">
        <label className="m-0">Fotos ({a.fotos.length})</label>
        <Boton type="button" v="oscuro" disabled={!!subiendo} onClick={() => ref.current?.click()}>{subiendo ? `Subiendo ${subiendo.hechas}/${subiendo.total}…` : '+ Agregar fotos'}</Boton>
      </div>
      <div className="grid grid-cols-3 gap-1.5 mb-3 max-h-72 overflow-y-auto">
        {a.fotos.map((f, i) => (
          <div key={f + i} className="relative">
            <Foto src={f} alt={`Foto ${i + 1}`} className="w-full aspect-square rounded-lg" />
            <button type="button" onClick={() => set('fotos', a.fotos.filter((_, j) => j !== i))} className="absolute top-1 right-1 bg-black/70 rounded-full w-6 h-6 text-sm leading-none" aria-label="Quitar foto">×</button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Boton grande className="flex-1" disabled={!valido || !!subiendo} onClick={() => {
          const nuevo: Album = { ...a, id: a.id || uid(), titulo: a.titulo.trim() }
          actualizar((d) => { d.albumes = [...d.albumes.filter((x) => x.id !== nuevo.id), nuevo] }, `${inicial.id ? 'Editó' : 'Publicó'} álbum: ${nuevo.titulo} (${nuevo.fotos.length} fotos)`)
          void borrarFotos(inicial.fotos.filter((f) => !nuevo.fotos.includes(f)))
          onClose()
        }}>{inicial.id ? 'Guardar' : 'Publicar'}</Boton>
        {inicial.id && editable && <Boton grande v="oscuro" onClick={() => {
          if (!confirm('¿Borrar este álbum? Las familias dejan de verlo.')) return
          actualizar((d) => { d.albumes = d.albumes.filter((x) => x.id !== inicial.id) }, `Borró álbum: ${inicial.titulo}`)
          void borrarFotos(inicial.fotos)
          onClose()
        }}>Borrar</Boton>}
      </div>
      <p className="text-xs text-tenue mt-2">{a.fecha && fechaLarga(a.fecha)}</p>
    </Modal>
  )
}

// ---------- Códigos ----------
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function codigoNuevo(equipoId: string) {
  const anio = equipoId.slice(equipoId.lastIndexOf('-') + 1)
  const r = crypto.getRandomValues(new Uint32Array(5))
  return `${anio}-${[...r].map((n) => LETRAS[n % LETRAS.length]).join('')}`
}

function Codigos({ db, u }: { db: DB; u: Usuario }) {
  const [copiado, setCopiado] = useState('')
  const lista = equipos(db).filter((e) => veEquipo(u, e.id))
  const generar = (equipoIds: string[], accion: string) =>
    actualizar((d) => {
      for (const id of equipoIds) {
        d.codigos = d.codigos.filter((c) => c.id !== id)
        d.codigos.push({ id, equipoId: id, codigo: codigoNuevo(id) })
      }
    }, accion)
  const sinCodigo = lista.filter((e) => !db.codigos.some((c) => c.equipoId === e.id)).map((e) => e.id)
  const mensaje = (equipoId: string, codigo: string) =>
    `📲 App del ${db.config.clubNombre} para las familias\n${LINK_FAMILIAS}\n\nCódigo de ${nombreEquipo(db, equipoId)}: *${codigo}*\n\nAbrila, poné el código y agregala a la pantalla de inicio para recibir los avisos.`
  return (
    <>
      <p className="text-sm text-tenue mb-3">Cada categoría tiene su código. Pasalo por el grupo de WhatsApp de la categoría. Si se filtra, generá uno nuevo: el anterior deja de funcionar.</p>
      {sinCodigo.length > 0 && <div className="mb-3"><Boton onClick={() => generar(sinCodigo, `Generó códigos de acceso para ${sinCodigo.length} categorías`)}>Generar los códigos que faltan ({sinCodigo.length})</Boton></div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {lista.map((e) => {
          const c = db.codigos.find((x) => x.equipoId === e.id)
          return (
            <Tarjeta key={e.id} className="p-3!">
              <div className="text-sm text-tenue">{nombreEquipo(db, e.id)}</div>
              <div className="text-xl font-black tracking-wider my-1">{c?.codigo ?? '—'}</div>
              <div className="flex flex-wrap gap-1">
                {c && <Boton v="oscuro" className="text-xs! px-2! py-1!" onClick={async () => {
                  const t = mensaje(e.id, c.codigo)
                  try { await navigator.clipboard.writeText(t); setCopiado(e.id); setTimeout(() => setCopiado(''), 2000) } catch { alert(t) }
                }}>{copiado === e.id ? '¡Copiado!' : 'Copiar mensaje'}</Boton>}
                <Boton v="fantasma" className="text-xs! px-2! py-1!" onClick={() => {
                  if (c && !confirm(`¿Generar un código nuevo para ${nombreEquipo(db, e.id)}? Las familias que entraron con el anterior van a tener que poner el nuevo.`)) return
                  generar([e.id], `${c ? 'Cambió' : 'Generó'} el código de ${nombreEquipo(db, e.id)}`)
                }}>{c ? 'Cambiar código' : 'Generar'}</Boton>
              </div>
            </Tarjeta>
          )
        })}
      </div>
    </>
  )
}
