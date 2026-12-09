import { profilePhotos } from '../../data/profilePhotos'
import type { UserRole } from '../../types'
import { Avatar } from '../profile/Avatar'
import { ShareButton } from './ShareButton'

interface HeaderProps {
  role: UserRole
  onRequestAdmin: () => void
  onExitAdmin: () => void
  onOpenNotifications: () => void
  onOpenHistory: () => void
}

export function Header({ role, onRequestAdmin, onExitAdmin, onOpenNotifications, onOpenHistory }: HeaderProps) {
  const isAdmin = role === 'admin'
  return (
    <header className={`sticky top-0 z-10 border-b bg-zinc-950/85 backdrop-blur-md transition-colors duration-500 ${isAdmin ? 'border-amber-400/40' : 'border-white/10'}`}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={isAdmin ? (profilePhotos.admin ?? profilePhotos.avatar) : profilePhotos.avatar} glowing={isAdmin} />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-lg leading-tight font-bold sm:text-xl">
              <img src="/images/profile/logo.png" alt="" width={32} height={32} className="size-7 shrink-0 rounded-lg ring-1 ring-amber-300/30 sm:size-8" />
              <span className="min-w-0">Agenda Agustín</span>
            </h1>
            <p key={role} className={`fade-in mt-0.5 inline-block rounded-full border px-2 text-xs ${isAdmin ? 'border-amber-400/50 bg-amber-400/10 text-amber-300' : 'border-white/10 text-zinc-400'}`}>
              {isAdmin ? 'Agustín Brites · Control total' : 'Vista Invitado'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ShareButton />
          {isAdmin ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={onOpenHistory}>
                Historial / Deshacer
              </button>
              <button type="button" className="btn btn-ghost" onClick={onOpenNotifications}>
                Configurar y probar avisos
              </button>
              <button type="button" className="btn btn-ghost" onClick={onExitAdmin}>
                Volver a Invitado
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-gold" onClick={onRequestAdmin}>
              Soy Agustín Brites
            </button>
          )}
        </div>

      </div>
    </header>
  )
}
