import { Smartphone, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { device, hideHint, hintHidden, useInstall } from '@/lib/install'
import { Round } from './kit'

/** Sur l'accueil, tant que l'app n'est pas installée. Jamais sur un ordinateur. */
export function InstallHint() {
  const { installed } = useInstall()
  const [hidden, setHidden] = useState(hintHidden)
  if (installed || hidden || device() === 'computer') return null
  return (
    <aside aria-label="Installer l’app" className="flex items-center gap-2 rounded-3xl bg-soft py-2 pr-2 pl-4.5">
      <Link to="/installer" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-ink no-underline">
        <Smartphone size={24} className="flex-none" />
        <span>
          <strong className="block text-lg leading-tight">Installe l’app</strong>
          <span className="text-sec">Elle s’ouvre depuis ton écran d’accueil.</span>
        </span>
      </Link>
      <Round
        label="Ne plus proposer l’installation"
        onClick={() => {
          hideHint()
          setHidden(true)
        }}
      >
        <X size={20} />
      </Round>
    </aside>
  )
}
