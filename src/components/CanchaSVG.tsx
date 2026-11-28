import type { Cancha } from '../data/types'

export interface Ocupante {
  texto: string
  color: string // color de la categoría (franja arriba del espacio)
  resaltar?: boolean // por ejemplo, una categoría del entrenador que mira
}

/**
 * Dibuja una cancha del predio dividida en sus espacios.
 * Cancha de 11: 3 franjas de fútbol 9 a lo largo. Cancha de 7: 2 de fútbol 5 a lo ancho.
 * Ocupado: oscuro con el nombre de la categoría. Libre: verde con "Libre". Elegido: rojo.
 */
export function CanchaSVG({
  cancha,
  ocupacion = {},
  seleccion = [],
  onZona,
  mostrarLibre = true,
  className = '',
}: {
  cancha: Cancha
  ocupacion?: Record<string, Ocupante[]>
  seleccion?: string[]
  onZona?: (zonaId: string) => void
  mostrarLibre?: boolean
  className?: string
}) {
  const W = cancha.forma === 'f11' ? 330 : 260
  const H = cancha.forma === 'f11' ? 210 : 170
  const m = 8
  const n = cancha.zonas.length
  const ancho = (W - m * 2) / n
  const area = cancha.forma === 'f11' ? { w: 40, h: 96 } : { w: 28, h: 70 }
  const alto = H - m * 2 - 4

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`w-full h-auto select-none ${className}`} role="img" aria-label={cancha.nombre}>
      <defs>
        <pattern id={`pasto-${cancha.id}`} width="44" height={H} patternUnits="userSpaceOnUse">
          <rect width="22" height={H} fill="#1f7a36" />
          <rect x="22" width="22" height={H} fill="#238a3d" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={W} height={H} rx="10" fill={`url(#pasto-${cancha.id})`} />
      {/* líneas reglamentarias de la cancha completa */}
      <g stroke="#ffffffaa" strokeWidth="1.5" fill="none">
        <rect x={m} y={m} width={W - m * 2} height={H - m * 2} />
        <line x1={W / 2} y1={m} x2={W / 2} y2={H - m} strokeOpacity={n === 3 ? 0.35 : 1} />
        <circle cx={W / 2} cy={H / 2} r={cancha.forma === 'f11' ? 24 : 18} strokeOpacity={n === 3 ? 0.35 : 1} />
        <rect x={m} y={(H - area.h) / 2} width={area.w} height={area.h} />
        <rect x={W - m - area.w} y={(H - area.h) / 2} width={area.w} height={area.h} />
      </g>
      {cancha.zonas.map((z, i) => {
        const x = m + i * ancho
        const ocup = ocupacion[z.id] ?? []
        const sel = seleccion.includes(z.id)
        const choque = ocup.length > 1 || (sel && ocup.length > 0)
        const ocupado = ocup.length > 0
        const fondo = choque ? '#f59e0b' : sel ? '#c8102e' : ocupado ? '#0b0b0c' : 'transparent'
        const textos = choque
          ? ['⚠ Choque', ...ocup.map((o) => o.texto)]
          : sel ? ['Elegido'] : ocupado ? [ocup[0].texto] : mostrarLibre ? ['Libre'] : []
        return (
          <g key={z.id} onClick={onZona ? () => onZona(z.id) : undefined} className={onZona ? 'cursor-pointer' : ''}>
            <rect x={x + 2} y={m + 2} width={ancho - 4} height={alto} rx="6"
              fill={fondo} fillOpacity={choque || sel ? 0.88 : ocupado ? 0.78 : 0}
              stroke={sel ? '#fff' : ocup.some((o) => o.resaltar) ? '#ff4d6a' : 'transparent'} strokeWidth={sel || ocup.some((o) => o.resaltar) ? 3 : 0} />
            {/* franja con el color de la categoría */}
            {ocupado && !choque && !sel && <rect x={x + 2} y={m + 2} width={ancho - 4} height="6" rx="3" fill={ocup[0].color} />}
            <text x={x + ancho / 2} y={m + 22} textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffffffaa">
              {z.nombre.replace('Fútbol ', 'F')}
            </text>
            {textos.slice(0, 3).map((t, k) => (
              <text key={k} x={x + ancho / 2} y={H / 2 + 5 + k * 16 - (textos.length > 1 ? 8 : 0)} textAnchor="middle"
                fontSize={k === 0 ? (ocupado || sel ? 15 : 13) : 12} fontWeight="800"
                fill={choque ? '#0b0b0c' : ocupado || sel ? '#ffffff' : '#dcfce7'}>
                {t}
              </text>
            ))}
          </g>
        )
      })}
      {/* redes divisorias */}
      {cancha.zonas.slice(1).map((z, i) => (
        <line key={z.id} x1={m + (i + 1) * ancho} y1={m - 4} x2={m + (i + 1) * ancho} y2={H - m + 4} stroke="#ffffff" strokeWidth="2.5" strokeDasharray="5 4" />
      ))}
    </svg>
  )
}
