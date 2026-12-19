export type Rol = 'coordinacion' | 'administracion' | 'entrenador'

export interface Usuario {
  id: string
  nombre: string
  usuario: string
  rol: Rol
  passHash: string
  equipos: string[] // ids de equipos (solo entrenadores)
  activo: boolean
  telefono?: string // para que las familias le avisen por WhatsApp
}

export interface Division {
  id: string
  nombre: string
  orden: number
  anios: number[]
  esPrimera: boolean // Primera se arma con jugadores de otras divisiones
  cuota: number // valor mensual
}

/** Un equipo = división + año. Se deriva de las divisiones; id = `${divisionId}-${anio}`. */
export interface Equipo {
  id: string
  divisionId: string
  anio: number
}

export interface Jugador {
  id: string
  nombre: string
  apellido: string
  dni: string
  nacimiento: string // YYYY-MM-DD
  alta: string // YYYY-MM, desde cuándo paga cuota
  fichaLiga: string
  aptoVence: string // YYYY-MM-DD o ''
  foto?: string
  obs: string
  activo: boolean
  equipoBase?: string // si se cambia a mano; si no, sale del año de nacimiento
  equiposExtra: string[]
  competiciones?: string[] // ids de competiciones en las que está inscripto
}

export type EstadoAsistencia = 'P' | 'A' | 'J'

export interface Asistencia {
  id: string // `${equipoId}|${fecha}`
  equipoId: string
  fecha: string // YYYY-MM-DD
  registros: Record<string, { estado: EstadoAsistencia; motivo?: string }>
  por: string
}

export type MedioPago = 'efectivo' | 'transferencia'

export interface Pago {
  id: string
  jugadorId: string
  mes: string // YYYY-MM
  monto: number
  medio: MedioPago
  fecha: string
  por: string
}

export interface Prenda {
  id: string
  nombre: string
  precio: number
  foto?: string
  obligatoria: boolean
}

export type EstadoRopa = 'falta' | 'entregada' | 'pagada'

export interface Material {
  id: string
  nombre: string
  foto?: string
  total: number
  rotos: number
  ubicacion: string
}

export interface Prestamo {
  id: string
  materialId: string
  equipoId: string
  cantidad: number
  fecha: string
  devuelto?: string
  por: string
}

export interface Zona {
  id: string
  nombre: string
}

export interface Cancha {
  id: string
  nombre: string
  forma: 'f11' | 'f7'
  zonas: Zona[]
  atajos: { nombre: string; zonas: string[] }[]
}

export interface Asignacion {
  id: string
  canchaId: string
  dia: number // 0 = domingo ... 6 = sábado
  desde: string // HH:MM
  hasta: string
  zonas: string[]
  equipoId: string
}

export type TipoEvento = 'partido' | 'entrenamiento' | 'torneo' | 'reunion' | 'otro'

export interface Evento {
  id: string
  fecha: string
  hora: string
  horaFin: string
  tipo: TipoEvento
  titulo: string
  equipos: string[]
  rival: string
  condicion: 'local' | 'visitante' | 'neutral'
  lugar: string
  notas: string
}

/** Competición o tira del club (AFA, Equipo Rojo…). El nombre se edita en Ajustes. */
export interface Competicion {
  id: string
  nombre: string
  activa: boolean
}

export type Transporte = 'micro' | 'propio' | 'no'

/** Citación a un partido: un equipo (categoría), una competición y la lista de citados. */
export interface Citacion {
  id: string
  equipoId: string
  competicionId: string
  fecha: string // YYYY-MM-DD
  hora: string // hora del partido
  presentacion: string // hora para estar en el vestuario ('' si no hay)
  rival: string
  condicion: 'local' | 'visitante' | 'neutral'
  lugar: string
  micro: boolean
  microHora: string
  microLugar: string
  microValor?: string // lo que cuesta el micro, ej. "$3.000"
  llevar?: string // qué tienen que llevar
  citados: string[] // ids de jugadores
  dorsales?: Record<string, number> // jugadorId → número de camiseta
  esquema?: string // formación, ej. "4-4-2"
  titulares?: (string | null)[] // jugadorId por puesto (0 = arquero)
  publicarFormacion?: boolean // las familias ven la formación
  notas: string
  suspendida?: boolean
  resultado?: { favor: number; contra: number }
  fotoResultado?: string
  por: string
}

/** Respuesta de una familia (o cargada por el entrenador) a una citación. id = `${citacionId}|${jugadorId}` */
export interface Respuesta {
  id: string
  citacionId: string
  jugadorId: string
  equipoId: string
  estado: Transporte
  motivo?: string
  t: string
  por: 'familia' | string // 'familia' o el nombre de quien la cargó
}

/** Comunicado para las familias. equipos vacío = todo el club. */
export interface Comunicado {
  id: string
  titulo: string
  texto: string
  imagen?: string
  equipos: string[]
  fijado: boolean
  fecha: string // ISO
  por: string
}

/** Imagen de propaganda (sponsor, evento, rifa…) que rota en la app de las familias. equipos vacío = todo el club. */
export interface Banner {
  id: string
  imagen: string
  titulo: string
  link: string
  equipos: string[]
  activo: boolean
  por: string
}

/** Datos de la categoría para la app de las familias. id = equipoId. */
export interface Codigo {
  id: string
  equipoId: string
  codigo: string // código de acceso de las familias
  foto?: string // foto del plantel
  fixtures?: { id: string; titulo: string; imagen: string }[]
}

export interface Contacto {
  whatsapp?: string
  direccion?: string
  instagram?: string
  facebook?: string
}

export interface Registro {
  t: string
  usuario: string
  accion: string
}

export interface Config {
  clubNombre: string
  escudo?: string
  temporada: number
  competiciones?: Competicion[]
  contacto?: Contacto
}

// ---------- Sueldos del personal ----------
/** Profesores y demás personal que cobra (pueden tener o no usuario en la app). */
export interface Personal {
  id: string
  nombre: string
  puesto: string // "Entrenador Infantiles", "Preparador físico"…
  telefono?: string
  sueldo: number // monto mensual habitual
  activo: boolean
  notas?: string
}
export interface PagoSueldo { id: string; fecha: string; monto: number; medio: MedioPago; tipo: 'sueldo' | 'adelanto' | 'extra'; nota?: string; por: string }
/** Lo que cobra una persona en un mes. id = `${mes}|${personalId}` */
export interface Sueldo { id: string; personalId: string; mes: string; monto: number; pagos: PagoSueldo[]; nota?: string }

// ---------- Gastos e ingresos ----------
export type TipoMovimiento = 'gasto' | 'ingreso'
export interface Movimiento {
  id: string
  tipo: TipoMovimiento
  fecha: string // YYYY-MM-DD
  monto: number
  categoria: string // Arbitrajes, Micros, Sponsors…
  concepto: string // de qué es
  caja: string // de dónde sale (gasto) o adónde entra (ingreso): Caja del club, Banco, Mercado Pago…
  quien: string // proveedor al que se le paga o quien pone la plata
  medio: MedioPago
  comprobante?: string // foto del ticket o factura
  notas?: string
  por: string
}

// ---------- Planificación de entrenamientos ----------
export interface BloquePlan { id: string; nombre: string; minutos: number; descripcion: string }
export interface Planificacion {
  id: string
  equipoId: string
  fecha: string
  hora: string
  objetivo: string
  bloques: BloquePlan[]
  materiales: string
  notas: string
  realizado: boolean
  evaluacion: string // cómo salió, qué ajustar
  por: string
}

export interface DB {
  version: 1
  config: Config
  usuarios: Usuario[]
  divisiones: Division[]
  jugadores: Jugador[]
  asistencias: Asistencia[]
  pagos: Pago[]
  prendas: Prenda[]
  ropa: Record<string, EstadoRopa> // `${jugadorId}|${prendaId}`
  materiales: Material[]
  prestamos: Prestamo[]
  canchas: Cancha[]
  asignaciones: Asignacion[]
  eventos: Evento[]
  citaciones: Citacion[]
  respuestas: Respuesta[]
  comunicados: Comunicado[]
  banners: Banner[]
  codigos: Codigo[]
  personal: Personal[]
  sueldos: Sueldo[]
  movimientos: Movimiento[]
  planificaciones: Planificacion[]
  registro: Registro[]
}
