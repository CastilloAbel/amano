import { useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'

import { Shell } from './components/Shell'
import { CatalogPage } from './pages/CatalogPage'
import { CategoriesPage } from './pages/CategoriesPage'
import { CreditsPage } from './pages/CreditsPage'
import { CustomersPage } from './pages/CustomersPage'
import { InventoryPage } from './pages/InventoryPage'
import { LoginPage } from './pages/LoginPage'
import { SalesPage } from './pages/SalesPage'
import { ApiError, apiRequest, getAccessToken, setAccessToken } from './services/api'

type SessionStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'error'

function RequireAuthentication() {
  const location = useLocation()
  const [status, setStatus] = useState<SessionStatus>(() =>
    getAccessToken() ? 'checking' : 'unauthenticated',
  )
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    if (!getAccessToken()) {
      setStatus('unauthenticated')
      return () => {
        active = false
      }
    }

    setStatus('checking')
    void apiRequest<unknown>('/auth/me')
      .then(() => {
        if (active) setStatus('authenticated')
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) {
          setAccessToken(null)
          setStatus('unauthenticated')
          return
        }
        setStatus('error')
      })

    return () => {
      active = false
    }
  }, [retry])

  if (status === 'checking') {
    return (
      <main
        className="grid min-h-dvh place-items-center bg-surface-50 p-6 text-surface-600 dark:bg-surface-950 dark:text-surface-300"
        aria-live="polite"
      >
        Verificando sesión…
      </main>
    )
  }
  if (status === 'unauthenticated') {
    return <Navigate to="/iniciar-sesion" state={{ from: location }} replace />
  }
  if (status === 'error') {
    return (
      <main className="grid min-h-dvh place-items-center bg-surface-50 p-4 dark:bg-surface-950">
        <section
          className="w-full max-w-md space-y-4 rounded-2xl border border-surface-200 bg-white p-6 shadow-lg dark:border-surface-800 dark:bg-surface-900 sm:p-8"
          aria-labelledby="session-error-title"
        >
          <h1 id="session-error-title" className="text-xl font-bold text-surface-900 dark:text-white">
            No se pudo verificar la sesión
          </h1>
          <p className="text-surface-600 dark:text-surface-300" role="alert">
            Revisá la conexión con el servidor e intentá nuevamente.
          </p>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl bg-primary-600 px-4 font-bold text-white hover:bg-primary-700"
            onClick={() => setRetry((value) => value + 1)}
          >
            Reintentar
          </button>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl border border-surface-300 px-4 font-bold text-surface-700 hover:bg-surface-100 dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800"
            onClick={() => {
              setAccessToken(null)
              setStatus('unauthenticated')
            }}
          >
            Ir al inicio de sesión
          </button>
        </section>
      </main>
    )
  }
  return <Outlet />
}

function HomePage() {
  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-surface-200 bg-white p-6 shadow-md dark:border-surface-800 dark:bg-surface-900 sm:p-8">
      <p className="font-bold text-primary-700 dark:text-primary-300">Operación principal</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
        Bienvenido a A Mano
      </h1>
      <p className="mt-3 text-surface-600 dark:text-surface-300">
        Administrá tus productos, categorías y stock desde un solo lugar.
      </p>
    </section>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/iniciar-sesion" element={<LoginPage />} />
      <Route element={<RequireAuthentication />}>
        <Route element={<Shell />}>
          <Route index element={<HomePage />} />
          <Route path="/productos" element={<CatalogPage />} />
          <Route path="/categorias" element={<CategoriesPage />} />
          <Route path="/stock" element={<InventoryPage />} />
          <Route path="/ventas" element={<SalesPage />} />
          <Route path="/fiados" element={<CreditsPage />} />
          <Route path="/clientes" element={<CustomersPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
