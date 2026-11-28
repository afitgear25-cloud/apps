/** Notificaciones (push) en el celular de la familia. */
import { api, modoPrueba } from './api'

export type EstadoAvisos =
  | 'no-soportado' // el navegador no permite avisos
  | 'instalar-iphone' // iPhone: primero hay que agregar la app a la pantalla de inicio
  | 'pendiente' // todavía no se activaron
  | 'activos'
  | 'bloqueados' // la familia los rechazó: se habilitan desde los ajustes del celular

const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const instalada = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

function aBytes(base64url: string) {
  const b = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0))
}

async function registro() {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('./sw-familias.js'))
}

export async function estadoAvisos(): Promise<EstadoAvisos> {
  const soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!soporta) return esIOS() && !instalada() ? 'instalar-iphone' : 'no-soportado'
  if (Notification.permission === 'denied') return 'bloqueados'
  if (Notification.permission === 'granted') {
    const reg = await registro()
    const sub = await reg?.pushManager.getSubscription()
    return sub ? 'activos' : 'pendiente'
  }
  return 'pendiente'
}

/** Pide permiso y registra el celular para las categorías de estos códigos. */
export async function activarAvisos(codigos: string[], vapid: string): Promise<EstadoAvisos> {
  if (modoPrueba) {
    const p = await Notification.requestPermission()
    return p === 'granted' ? 'activos' : p === 'denied' ? 'bloqueados' : 'pendiente'
  }
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') return permiso === 'denied' ? 'bloqueados' : 'pendiente'
  const reg = await registro()
  if (!reg) return 'no-soportado'
  await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(vapid) }))
  await api.suscribir(codigos, sub.toJSON())
  return 'activos'
}

/** Si ya estaban activos, actualiza las categorías (por ejemplo, al agregar o quitar un código). */
export async function sincronizarAvisos(codigos: string[]) {
  if (modoPrueba || !('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) await api.suscribir(codigos, sub.toJSON()).catch(() => {})
}

export async function desactivarAvisos() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await api.desuscribir(sub.toJSON()).catch(() => {})
  await sub.unsubscribe()
}
