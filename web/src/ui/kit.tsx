import { X } from 'lucide-react'
import {
  type ButtonHTMLAttributes,
  createContext,
  type InputHTMLAttributes,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Link, type LinkProps } from 'react-router'

const PRIMARY =
  'token flex h-15 w-full flex-none items-center justify-center gap-2.5 rounded-full bg-sun px-5 text-[19px] font-bold text-night no-underline disabled:opacity-60'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

/** L'action principale de l'écran. Une seule par écran. */
export function Primary({ className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`${PRIMARY} ${className}`} {...props} />
}

export function PrimaryLink({ className = '', ...props }: LinkProps) {
  return <Link className={`${PRIMARY} ${className}`} {...props} />
}

export function PrimaryAnchor({ className = '', children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={`${PRIMARY} ${className}`} {...props}>
      {children}
    </a>
  )
}

const SECONDARY =
  'flex h-13 flex-none items-center justify-center gap-2 rounded-full bg-soft px-5 text-[17px] font-bold text-ink no-underline disabled:opacity-60'

export function Secondary({ className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`${SECONDARY} ${className}`} {...props} />
}

export function SecondaryLink({ className = '', ...props }: LinkProps) {
  return <Link className={`${SECONDARY} ${className}`} {...props} />
}

const ROUND = 'flex size-12 flex-none items-center justify-center rounded-full'
const TONES = {
  soft: 'bg-soft text-ink',
  hero: 'bg-hero-2 text-white',
  white: 'bg-white/92 text-night',
} as const

interface RoundProps {
  label: string
  tone?: keyof typeof TONES
  children: ReactNode
}

export function Round({ label, tone = 'soft', className = '', ...props }: RoundProps & ButtonProps) {
  return <button type="button" aria-label={label} className={`${ROUND} ${TONES[tone]} ${className}`} {...props} />
}

export function RoundLink({ label, tone = 'soft', className = '', ...props }: RoundProps & LinkProps) {
  return <Link aria-label={label} className={`${ROUND} ${TONES[tone]} ${className}`} {...props} />
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
}

export function Field({ label, hint, className = '', ...props }: FieldProps) {
  const id = useId()
  return (
    <label className={`flex min-w-0 flex-col gap-0.5 rounded-[20px] bg-soft px-4 py-2.5 text-sm text-sec ${className}`}>
      {label}
      <input
        aria-describedby={hint ? id : undefined}
        className="h-7 w-full min-w-0 appearance-none border-0 bg-transparent p-0 text-left text-[17px] font-bold text-ink outline-none placeholder:font-medium"
        {...props}
      />
      {hint && <span id={id}>{hint}</span>}
    </label>
  )
}

interface ChoiceProps<T> {
  label: string
  options: readonly { id: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  className?: string
}

/** Un choix parmi quelques options, côte à côte. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className = '',
}: ChoiceProps<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille
    <div
      role="group"
      aria-label={label}
      className={`grid auto-cols-fr grid-flow-col rounded-[30px] bg-soft p-1.25 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`flex h-12 items-center justify-center gap-2 rounded-3xl px-2 text-base font-bold transition-colors duration-200 ${
            o.id === value ? 'bg-primary text-primary-ink' : 'text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Panneau qui monte du bas de l'écran. Fermé par Échap, le fond ou la croix. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Échap ferme déjà le dialogue
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet-up mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[34px] bg-bg px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink backdrop:bg-[rgb(12_6_28/0.55)] sm:mb-auto sm:rounded-[34px]"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[25px] leading-[1.05] font-extrabold">{title}</h2>
        <Round label="Fermer" onClick={onClose}>
          <X size={22} />
        </Round>
      </div>
      {children}
    </dialog>
  )
}

/** Page plate avec un titre et un retour. */
export function Page({
  title,
  back,
  action,
  children,
}: {
  title: string
  back?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-32">
      <header className="flex items-center gap-3.5">
        {back}
        <h1 className="flex-1 text-[28px] leading-none font-extrabold tracking-[-0.02em]">{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}

export function Loading() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center text-lg text-sec">
      Un instant…
    </div>
  )
}

export function Problem({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-5 px-6 text-center">
      <p className="text-xl font-bold">{message}</p>
      {children}
    </main>
  )
}

// ---- Messages brefs

const ToastContext = createContext<(message: string) => void>(() => {})
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = useCallback((text: string) => {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = setTimeout(() => setMessage(''), 4000)
  }, [])
  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex justify-center px-5"
      >
        {message && (
          <p className="rounded-3xl bg-night px-5 py-3 text-center font-semibold text-white shadow-[0_10px_24px_rgb(0_0_0/0.3)]">
            {message}
          </p>
        )}
      </div>
    </ToastContext>
  )
}
