// Installer l'app sur l'écran d'accueil. Android et les ordinateurs savent le faire d'un bouton ;
// l'iPhone et l'iPad ne le proposent que dans leur menu Partager.
import { useSyncExternalStore } from 'react'

/** Absent de TypeScript : seuls Chrome, Edge, Samsung Internet et leurs cousins l'envoient. */
interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type Device = 'apple' | 'android' | 'computer'

/** Un iPad se présente comme un Mac : seul son écran tactile le trahit. */
export function deviceOf(userAgent: string, touchPoints: number): Device {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'apple'
  if (/Macintosh/.test(userAgent) && touchPoints > 1) return 'apple'
  return /Android/.test(userAgent) ? 'android' : 'computer'
}

export const device = (): Device => deviceOf(navigator.userAgent, navigator.maxTouchPoints)

let offer: InstallPrompt | undefined
let installed = false
const listeners = new Set<() => void>()
const changed = () => {
  for (const l of listeners) l()
}

// Le navigateur envoie sa proposition une seule fois, souvent avant le premier écran : on la garde.
if (typeof window !== 'undefined') {
  installed =
    matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer = e as InstallPrompt
    changed()
  })
  window.addEventListener('appinstalled', () => {
    offer = undefined
    installed = true
    changed()
  })
}

/** Ouvre la demande du navigateur. Elle ne sert qu'une fois. */
async function install() {
  const current = offer
  offer = undefined
  await current?.prompt()
  changed()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useInstall() {
  const ready = useSyncExternalStore(
    subscribe,
    () => offer !== undefined,
    () => false,
  )
  const done = useSyncExternalStore(
    subscribe,
    () => installed,
    () => false,
  )
  return { ready, installed: done, install }
}

// ---- Le rappel de l'accueil, fermé pour de bon quand on le demande.

const HIDDEN = 'installer-masque'

export function hintHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN) !== null
  } catch {
    return false // stockage interdit : le rappel reviendra, rien de grave
  }
}

export function hideHint() {
  try {
    localStorage.setItem(HIDDEN, '1')
  } catch {
    // idem
  }
}
