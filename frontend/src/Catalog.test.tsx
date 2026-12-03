import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

import App from './App'
import { setAccessToken } from './services/api'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Gestión de categorías', () => {
  let categories: { id: string; name: string; is_active: boolean }[]

  beforeEach(() => {
    categories = []
    setAccessToken('token-de-prueba')
    vi.stubGlobal(
      'fetch',
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const path = String(input)
        if (path.endsWith('/auth/me')) return jsonResponse({ id: 'test-user' })
        if (path.includes('/catalog/categories')) {
          if (init?.method === 'POST') {
            const payload = JSON.parse(String(init.body)) as { name: string }
            const category = { id: 'category-1', name: payload.name, is_active: true }
            categories.push(category)
            return jsonResponse(category, 201)
          }
          return jsonResponse(categories)
        }
        if (path.endsWith('/catalog/products')) return jsonResponse([])
        return jsonResponse([])
      },
    )
  })

  afterEach(() => {
    cleanup()
    setAccessToken(null)
    vi.unstubAllGlobals()
  })

  it('permite crear una categoría desde su sección', async () => {
    render(
      <MemoryRouter initialEntries={['/categorias']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('Nombre de categoría'), {
      target: { value: 'Bebidas' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar categoría' }))

    expect(await screen.findByText('Bebidas')).toBeInTheDocument()
  })
})
