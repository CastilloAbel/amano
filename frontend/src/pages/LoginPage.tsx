import { FormEvent, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { apiRequest, setAccessToken } from '../services/api'
import { useTheme } from '../hooks/useTheme'

interface TokenResponse {
  access_token: string
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { theme, toggleTheme } = useTheme()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const result = await apiRequest<TokenResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      setAccessToken(result.access_token)
      const returnPath = (
        location.state as { from?: { pathname?: string } } | null
      )?.from?.pathname
      navigate(returnPath?.startsWith('/') ? returnPath : '/', { replace: true })
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo iniciar sesión')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-surface-50 p-4 dark:bg-surface-950">
      <section
        className="w-full max-w-md rounded-2xl border border-surface-200 bg-white p-6 shadow-xl dark:border-surface-800 dark:bg-surface-900 sm:p-8"
        aria-labelledby="titulo-ingreso"
      >
        <div className="flex items-center justify-between">
          <p className="text-xl font-extrabold text-primary-700 dark:text-primary-300">A Mano</p>
          <button
            type="button"
            className="min-h-11 w-11 rounded-xl text-lg text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-surface-800"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
            title={theme === 'light' ? 'Modo oscuro' : 'Modo claro'}
          >
            {theme === 'light' ? '◐' : '☀'}
          </button>
        </div>
        <h1 id="titulo-ingreso" className="mb-6 mt-3 text-2xl font-extrabold text-surface-900 dark:text-white">
          Iniciar sesión
        </h1>
        <form className="grid gap-3" onSubmit={submit}>
          <label className="grid gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200" htmlFor="email">
            Correo electrónico
            <input
              className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200" htmlFor="password">
            Contraseña
            <input
              className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {error && <p className="text-sm font-medium text-red-700 dark:text-red-400" role="alert">{error}</p>}
          <button
            className="mt-2 min-h-12 rounded-xl bg-primary-600 px-4 font-bold text-white hover:bg-primary-700 disabled:cursor-wait disabled:opacity-60"
            type="submit"
            disabled={loading}
          >
            {loading ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
      </section>
    </main>
  )
}
