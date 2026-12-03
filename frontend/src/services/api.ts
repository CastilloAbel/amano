export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

const accessTokenKey = 'amano-bearer-token'

let accessToken = sessionStorage.getItem(accessTokenKey)

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export function getAccessToken() {
  return accessToken
}

export function setAccessToken(token: string | null) {
  accessToken = token
  if (token) sessionStorage.setItem(accessTokenKey, token)
  else sessionStorage.removeItem(accessTokenKey)
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (options.body) headers.set('Content-Type', 'application/json')

  const response = await fetch(`${apiBaseUrl}${path}`, { ...options, headers })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: string } | null
    throw new ApiError(body?.detail ?? 'No se pudo completar la operación', response.status)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
