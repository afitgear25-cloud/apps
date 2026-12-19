import { MESES } from '../lib/util'

export const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
export const moverMes = (m: string, n: number) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** ◀ Diciembre 2026 ▶ */
export function SelectorMes({ mes, onChange }: { mes: string; onChange: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1 bg-panel border border-borde rounded-xl p-1">
      <button className="w-9 h-9 rounded-lg hover:bg-panel-2 text-lg" onClick={() => onChange(moverMes(mes, -1))} aria-label="Mes anterior">‹</button>
      <label className="relative flex-1 m-0 text-center cursor-pointer">
        <span className="font-display font-extrabold uppercase text-xl tracking-wide text-white normal-case">{nombreMes(mes)}</span>
        <input type="month" value={mes} onChange={(e) => e.target.value && onChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Elegir mes" />
      </label>
      <button className="w-9 h-9 rounded-lg hover:bg-panel-2 text-lg" onClick={() => onChange(moverMes(mes, 1))} aria-label="Mes siguiente">›</button>
    </div>
  )
}

/** Barra horizontal simple para comparar montos. */
export function Barra({ valor, max, color = 'bg-rojo' }: { valor: number; max: number; color?: string }) {
  return (
    <div className="h-2 rounded-full bg-panel-2 overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${max > 0 ? Math.min(100, (valor / max) * 100) : 0}%` }} />
    </div>
  )
}
