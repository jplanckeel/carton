import { CalendarPlus, Copy, FileDown, Share2 } from 'lucide-react'
import { googleCalendar, icsFile, isApple, outlookCalendar, whatsapp } from '@/lib/share'
import type { Evening } from '@/lib/types'
import { PrimaryAnchor, Secondary, Sheet, useToast } from './kit'

/** Le logo n'est pas dans la bibliothèque d'icônes : une bulle avec un combiné. */
export function WhatsAppIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M3.5 20.5l1.3-4.4A8.6 8.6 0 1 1 8 19.3z" strokeLinejoin="round" />
      <path
        d="M9 8.2c-.7 1.6.3 3.500 1.700 4.900s3.300 2.400 4.900 1.700l.3-1.700-2-.9-.9.900c-1-.4-1.800-1.200-2.200-2.200l.900-.900-.9-2z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  )
}

/** Envoyer un texte : WhatsApp d'abord, puis tout ce que propose le téléphone. */
export function ShareSheet({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast('C’est copié')
    } catch {
      toast('La copie n’est pas autorisée ici')
    }
    onClose()
  }
  const share = async () => {
    try {
      await navigator.share({ text })
      onClose()
    } catch {
      // La personne a fermé le partage : rien à faire.
    }
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="max-h-52 overflow-y-auto rounded-3xl bg-soft px-4.5 py-4 break-words whitespace-pre-line">{text}</p>
      <div className="mt-4 flex flex-col gap-2.5">
        <PrimaryAnchor href={whatsapp(text)} target="_blank" rel="noreferrer" onClick={onClose}>
          <WhatsAppIcon /> Envoyer sur WhatsApp
        </PrimaryAnchor>
        {'share' in navigator && (
          <Secondary onClick={share}>
            <Share2 size={20} /> Une autre application
          </Secondary>
        )}
        <Secondary onClick={copy}>
          <Copy size={20} /> Copier le message
        </Secondary>
      </div>
    </Sheet>
  )
}

const ROW = 'flex min-h-16 items-center gap-3.5 rounded-3xl bg-soft px-4.5 py-3 text-ink no-underline'

/** Ajouter la soirée à son agenda. L'agenda du téléphone passe devant. */
export function CalendarSheet({ evening, onClose }: { evening: Evening; onClose: () => void }) {
  const google = (
    <a key="google" className={ROW} href={googleCalendar(evening)} target="_blank" rel="noreferrer" onClick={onClose}>
      <CalendarPlus size={24} />
      <span className="text-lg font-bold">Google Agenda</span>
    </a>
  )
  const device = (
    <a key="device" className={ROW} href={icsFile(evening)} onClick={onClose}>
      <FileDown size={24} />
      <span>
        <strong className="block text-lg leading-tight">{isApple() ? 'Agenda Apple' : 'Agenda du téléphone'}</strong>
        Samsung, Proton et les autres
      </span>
    </a>
  )
  return (
    <Sheet title="Ajouter à mon agenda" onClose={onClose}>
      <div className="flex flex-col gap-2.5">
        {isApple() ? [device, google] : [google, device]}
        <a className={ROW} href={outlookCalendar(evening)} target="_blank" rel="noreferrer" onClick={onClose}>
          <CalendarPlus size={24} />
          <span className="text-lg font-bold">Outlook</span>
        </a>
      </div>
      <p className="mt-4 text-sec">
        L’agenda ne suit pas les changements tout seul. Si l’heure ou le lieu bouge, refais cette étape.
      </p>
    </Sheet>
  )
}
