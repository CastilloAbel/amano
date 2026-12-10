import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import { useTheme } from '../hooks/useTheme'
import { setAccessToken } from '../services/api'
import { BottleHandIcon } from './BottleHandIcon'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function Shell() {
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [showIosGuide, setShowIosGuide] = useState(false)

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    if (isStandalone) setInstallPrompt(null)

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
  }, [])

  async function installApp() {
    if (!installPrompt) {
      setShowIosGuide(true)
      return
    }
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  const navigation = [
    { to: '/', label: 'Inicio', icon: <BottleHandIcon className="nav-icon" /> },
    { to: '/ventas', label: 'Ventas', icon: <span aria-hidden="true">$</span> },
    { to: '/productos', label: 'Productos', icon: <span aria-hidden="true">▦</span> },
    { to: '/categorias', label: 'Categorías', icon: <span aria-hidden="true">◫</span> },
    { to: '/stock', label: 'Stock', icon: <span aria-hidden="true">⇅</span> },
    { to: '/fiados', label: 'Fiados', icon: <span aria-hidden="true">◷</span> },
    { to: '/clientes', label: 'Clientes', icon: <span aria-hidden="true">♙</span> },
  ]

  return (
    <div className="min-h-dvh bg-surface-50 pb-20 dark:bg-surface-950 lg:pb-0">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-surface-200 bg-white px-3 dark:border-surface-800 dark:bg-surface-900 sm:px-6 lg:pl-64">
        <strong className="text-lg font-extrabold tracking-tight text-primary-700 dark:text-primary-300">
          A Mano
        </strong>
        <div className="flex items-center gap-1 sm:gap-3">
          <button
            type="button"
            className="min-h-11 rounded-lg px-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-surface-800 sm:px-3"
            onClick={() => void installApp()}
          >
            Instalar app
          </button>
          <button
            type="button"
            className="min-h-11 rounded-lg px-2 text-sm font-semibold text-surface-600 hover:bg-surface-100 dark:text-surface-300 dark:hover:bg-surface-800 sm:px-3"
            onClick={() => {
              setAccessToken(null)
              navigate('/iniciar-sesion', { replace: true })
            }}
          >
            Cerrar sesión
          </button>
          <button
            type="button"
            className="min-h-11 w-11 rounded-xl text-lg text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-surface-800"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
          >
            {theme === 'light' ? '◐' : '☀'}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-7 lg:ml-60 lg:px-8">
        <Outlet />
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-surface-200 bg-white/95 px-1 py-2 pb-[env(safe-area-inset-bottom)] shadow-lg backdrop-blur dark:border-surface-800 dark:bg-surface-900/95 lg:inset-y-16 lg:right-auto lg:w-60 lg:flex-col lg:overflow-x-visible lg:border-r lg:border-t-0 lg:p-4"
        aria-label="Navegación principal"
      >
        {navigation.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => [
              'flex min-h-11 min-w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-medium text-surface-500 transition hover:bg-surface-100 hover:text-primary-700 dark:text-surface-400 dark:hover:bg-surface-800 sm:text-xs lg:min-w-0 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm',
              isActive && 'bg-primary-50 font-bold text-primary-700 dark:bg-surface-800 dark:text-primary-300',
            ].filter(Boolean).join(' ')}
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-black/40 p-3 sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="install-title">
          <section className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-xl dark:bg-surface-900">
            <h2 id="install-title" className="text-lg font-bold">Instalar A Mano</h2>
            <p className="text-sm text-surface-600 dark:text-surface-300">
              En iPhone o iPad: abrí el menú Compartir de Safari y elegí <strong>Agregar a Inicio</strong>.
            </p>
            <p className="text-sm text-surface-600 dark:text-surface-300">
              En Android: usá el menú del navegador y elegí <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong>.
            </p>
            <button type="button" className="min-h-11 w-full rounded-xl bg-primary-600 px-4 font-bold text-white" onClick={() => setShowIosGuide(false)}>
              Entendido
            </button>
          </section>
        </div>
      )}
    </div>
  )
}
