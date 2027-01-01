import { CalendarDays, LibraryBig, Plus, UserRound } from 'lucide-react'
import { Link, NavLink } from 'react-router'

const ITEMS = [
  { to: '/', label: 'Soirées', icon: CalendarDays },
  { to: '/jeux', label: 'Jeux', icon: LibraryBig },
  { to: '/profil', label: 'Moi', icon: UserRound },
]

export function Nav() {
  return (
    <nav
      aria-label="Navigation"
      className="fixed bottom-[max(1.1rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex -translate-x-1/2 gap-0.5 rounded-[32px] bg-nav p-1.5 whitespace-nowrap shadow-[0_10px_24px_rgb(0_0_0/0.28)]"
    >
      {ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          className={({ isActive }) =>
            `flex h-13 items-center gap-2 rounded-full font-bold no-underline ${
              isActive ? 'bg-sun px-4.5 text-night' : 'px-3.5 text-white'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon size={22} />
              <span className={isActive ? '' : 'max-[389px]:sr-only'}>{label}</span>
            </>
          )}
        </NavLink>
      ))}
      <Link
        to="/soirees/nouvelle"
        aria-label="Organiser une soirée"
        className="flex size-13 items-center justify-center rounded-full text-white"
      >
        <Plus size={26} strokeWidth={2.4} />
      </Link>
    </nav>
  )
}
