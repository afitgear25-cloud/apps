import { useRef, useState } from 'react'
import { actualizar, enNube, useDB, useUsuario } from '../data/store'
import { borrarFotos, subirFoto } from '../data/nube'
import type { Banner, Codigo, Comunicado, DB, Usuario } from '../data/types'
import { equipos, nombreEquipo } from '../data/logic'
import { veEquipo } from '../lib/permisos'
import { achicarFoto } from '../lib/images'
import { uid } from '../lib/util'
import { Boton, Campo, Chip, Foto, FotoInput, Modal, Pestanas, Tarjeta, Titulo, Vacio } from '../components/ui'

export const LINK_FAMILIAS = 'https://club-atletico-familias.vercel.app'

type Vista = 'comunicados' | 'imagenes' | 'codigos'

export function Comunidad() {
  const db = useDB()
  const u = useUsuario()!
  const [vista, setVista] = useState<Vista>('comunicados')
  return (
    <>
      <Titulo sub={<>Lo que se publica acá lo ven las familias en su app: <a href={LINK_FAMILIAS} target="_blank" rel="noreferrer" className="text-rojo-claro underline">{LINK_FAMILIAS.replace('https://', '')}</a></>}>Comunidad</Titulo>
      <Pestanas opciones={[{ id: 'comunicados', texto: 'Comunicados' }, { id: 'imagenes', texto: 'Imágenes' }, { id: 'codigos', texto: 'Códigos de acceso' }]} valor={vista} onChange={setVista} />
      {vista === 'comunicados' && <Comunicados db={db} u={u} />}
      {vista === 'imagenes' && <Imagenes db={db} u={u} />}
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

// ---------- Imágenes ----------
function Imagenes({ db, u }: { db: DB; u: Usuario }) {
  return (
    <>
      <div className="bg-panel-2 border border-borde rounded-xl p-3 text-sm text-tenue mb-4">
        Para ahorrar espacio, acá van solo imágenes para la app: propaganda, foto de cada plantel, fixture y fotos de resultados (estas últimas, en cada citación). Las fotos de los partidos se comparten por WhatsApp.
      </div>
      <Propaganda db={db} u={u} />
      <h2 className="font-bold text-lg mt-6 mb-1">Por categoría</h2>
      <p className="text-sm text-tenue mb-3">Foto del plantel (se ve arriba en la app de las familias) e imágenes del fixture.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {equipos(db).filter((e) => veEquipo(u, e.id)).map((e) => <ImagenesCategoria key={e.id} db={db} equipoId={e.id} />)}
      </div>
    </>
  )
}

/** Cambia los datos de la categoría (crea el código de acceso si todavía no existe). */
function guardarCategoria(equipoId: string, cambio: (c: Codigo) => void, accion: string) {
  actualizar((d) => {
    let c = d.codigos.find((x) => x.equipoId === equipoId)
    if (!c) { c = { id: equipoId, equipoId, codigo: codigoNuevo(equipoId) }; d.codigos.push(c) }
    cambio(c)
  }, accion)
}

function ImagenesCategoria({ db, equipoId }: { db: DB; equipoId: string }) {
  const c = db.codigos.find((x) => x.equipoId === equipoId)
  const [titulo, setTitulo] = useState('')
  const nombre = nombreEquipo(db, equipoId)
  return (
    <Tarjeta className="p-3!">
      <div className="font-bold mb-2">{nombre}</div>
      <label>Foto del plantel</label>
      <FotoInput carpeta="comunidad" max={1400} ancho valor={c?.foto} onChange={(v) => {
        const vieja = c?.foto
        guardarCategoria(equipoId, (x) => { x.foto = v }, `${v ? 'Cambió' : 'Quitó'} la foto del plantel de ${nombre}`)
        if (vieja && vieja !== v) void borrarFotos([vieja])
      }} />
      <label className="mt-3">Fixture</label>
      <div className="flex flex-col gap-1.5 mb-2">
        {(c?.fixtures ?? []).map((f) => (
          <div key={f.id} className="flex items-center gap-2">
            <Foto src={f.imagen} alt={f.titulo} className="w-12 h-12 rounded-lg shrink-0" />
            <span className="flex-1 text-sm truncate">{f.titulo}</span>
            <Boton v="fantasma" className="text-xs! px-2! py-1!" onClick={() => {
              if (!confirm(`¿Quitar el fixture “${f.titulo}”?`)) return
              guardarCategoria(equipoId, (x) => { x.fixtures = (x.fixtures ?? []).filter((y) => y.id !== f.id) }, `Quitó el fixture ${f.titulo} de ${nombre}`)
              void borrarFotos([f.imagen])
            }}>Quitar</Boton>
          </div>
        ))}
      </div>
      <input value={titulo} placeholder="Nombre (ej.: AFA Apertura 2026)" onChange={(e) => setTitulo(e.target.value)} className="mb-2" />
      <SubirImagen disabled={!titulo.trim()} texto="+ Subir imagen del fixture" max={1800} onSubida={(ref) => {
        guardarCategoria(equipoId, (x) => { x.fixtures = [...(x.fixtures ?? []), { id: uid(), titulo: titulo.trim(), imagen: ref }] }, `Subió el fixture ${titulo.trim()} de ${nombre}`)
        setTitulo('')
      }} />
    </Tarjeta>
  )
}

/** Botón que sube una imagen y devuelve la referencia (sin vista previa). */
function SubirImagen({ texto, onSubida, disabled, max = 1400 }: { texto: string; onSubida: (ref: string) => void; disabled?: boolean; max?: number }) {
  const ref = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  return (
    <>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        if (enNube && !navigator.onLine) { alert('Para subir imágenes hace falta conexión.'); return }
        setSubiendo(true)
        try {
          const r = await subirFoto(await achicarFoto(f, max, 0.82), 'comunidad')
          if (enNube && !r.startsWith('sb:')) alert('No se pudo subir la imagen. Revisá la conexión.')
          else onSubida(r)
        } catch { alert('No se pudo leer la imagen.') } finally { setSubiendo(false) }
      }} />
      <Boton type="button" v="oscuro" className="w-full" disabled={disabled || subiendo} onClick={() => ref.current?.click()}>{subiendo ? 'Subiendo…' : texto}</Boton>
    </>
  )
}

function Propaganda({ db, u }: { db: DB; u: Usuario }) {
  const [form, setForm] = useState<Banner | null>(null)
  const lista = db.banners.filter((b) => u.rol === 'coordinacion' || b.equipos.some((e) => u.equipos.includes(e)))
  return (
    <>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="font-bold text-lg">Propaganda</h2>
          <p className="text-sm text-tenue">Sponsors, eventos, rifas… Rotan en toda la app de las familias.</p>
        </div>
        <Boton onClick={() => setForm({ id: '', imagen: '', titulo: '', link: '', equipos: u.rol === 'entrenador' && u.equipos.length === 1 ? [...u.equipos] : [], activo: true, por: u.nombre })}>+ Agregar</Boton>
      </div>
      {!lista.length && <Vacio>Todavía no hay imágenes de propaganda.</Vacio>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {lista.map((b) => (
          <button key={b.id} onClick={() => setForm(structuredClone(b))} className={`text-left bg-panel border border-borde hover:border-rojo rounded-xl overflow-hidden ${b.activo ? '' : 'opacity-50'}`}>
            <Foto src={b.imagen} alt={b.titulo} className="w-full aspect-[2/1]" />
            <div className="p-2 text-sm"><div className="font-semibold truncate">{b.titulo || 'Sin título'}</div><div className="text-xs text-tenue truncate">{destino(db, b.equipos)}{b.activo ? '' : ' · pausada'}</div></div>
          </button>
        ))}
      </div>
      {form && <FormBanner db={db} u={u} inicial={form} onClose={() => setForm(null)} />}
    </>
  )
}

function FormBanner({ db, u, inicial, onClose }: { db: DB; u: Usuario; inicial: Banner; onClose: () => void }) {
  const [b, setB] = useState(inicial)
  const set = <K extends keyof Banner>(k: K, v: Banner[K]) => setB((x) => ({ ...x, [k]: v }))
  const valido = b.imagen && puedeEditar(u, b.equipos)
  const cerrar = () => { if (b.imagen && b.imagen !== inicial.imagen) void borrarFotos([b.imagen]); onClose() }
  return (
    <Modal titulo={inicial.id ? 'Editar propaganda' : 'Nueva propaganda'} onClose={cerrar}>
      <Campo label="Imagen * (horizontal queda mejor)"><FotoInput carpeta="comunidad" max={1400} ancho valor={b.imagen || undefined} onChange={(v) => {
        if (b.imagen && b.imagen !== inicial.imagen) void borrarFotos([b.imagen])
        set('imagen', v ?? '')
      }} /></Campo>
      <Campo label="Título (opcional)"><input value={b.titulo} maxLength={80} placeholder="Ej.: Gracias a Panadería Don José" onChange={(e) => set('titulo', e.target.value)} /></Campo>
      <Campo label="Link al tocarla (opcional)"><input value={b.link} placeholder="https://instagram.com/… o un WhatsApp" onChange={(e) => set('link', e.target.value.trim())} /></Campo>
      <ElegirEquipos db={db} u={u} valor={b.equipos} onChange={(v) => set('equipos', v)} />
      <label className="flex items-center gap-2 text-sm text-white mb-3"><input type="checkbox" checked={b.activo} onChange={(e) => set('activo', e.target.checked)} /> Mostrar en la app</label>
      <div className="flex gap-2">
        <Boton grande className="flex-1" disabled={!valido} onClick={() => {
          const nuevo: Banner = { ...b, id: b.id || uid(), titulo: b.titulo.trim(), link: /^https?:\/\//.test(b.link) || !b.link ? b.link : `https://${b.link}` }
          actualizar((d) => { d.banners = [...d.banners.filter((x) => x.id !== nuevo.id), nuevo] }, `${inicial.id ? 'Editó' : 'Agregó'} propaganda${nuevo.titulo ? `: ${nuevo.titulo}` : ''}`)
          if (inicial.imagen && inicial.imagen !== nuevo.imagen) void borrarFotos([inicial.imagen])
          onClose()
        }}>Guardar</Boton>
        {inicial.id && <Boton grande v="oscuro" onClick={() => {
          if (!confirm('¿Borrar esta imagen de propaganda?')) return
          actualizar((d) => { d.banners = d.banners.filter((x) => x.id !== inicial.id) }, `Borró propaganda${inicial.titulo ? `: ${inicial.titulo}` : ''}`)
          void borrarFotos([inicial.imagen, b.imagen])
          onClose()
        }}>Borrar</Boton>}
      </div>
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
        const c = d.codigos.find((x) => x.id === id)
        if (c) c.codigo = codigoNuevo(id)
        else d.codigos.push({ id, equipoId: id, codigo: codigoNuevo(id) })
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
