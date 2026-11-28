import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { iniciar } from './data/store'
import './index.css'

void iniciar()

/** Si algo falla, en vez de una pantalla negra se muestra un aviso para reintentar. */
class SiFalla extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() { return { error: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center px-6 gap-4">
        <div className="text-5xl">⚠️</div>
        <h1 className="text-xl font-bold">Hubo un problema al abrir la app</h1>
        <p className="text-tenue text-sm">Tocá el botón para volver a cargar. Los datos están en la nube y no se pierden.</p>
        <button className="bg-rojo rounded-xl px-5 py-3 font-semibold" onClick={() => { try { localStorage.removeItem('club-cache-v1') } catch { /* nada */ } location.reload() }}>Reintentar</button>
      </div>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiFalla><App /></SiFalla>
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
