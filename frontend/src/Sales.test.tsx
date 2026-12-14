import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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

describe('Fiar productos desde ventas', () => {
  let creditRequest: { path: string; payload: Record<string, unknown> } | null

  beforeEach(() => {
    creditRequest = null
    setAccessToken('token-de-prueba')
    vi.stubGlobal(
      'fetch',
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const path = String(input)
        if (path.endsWith('/auth/me')) return jsonResponse({ id: 'operator' })
        if (path.endsWith('/catalog/products')) {
          return jsonResponse([
            {
              id: 'product-1',
              name: 'Leche',
              owner: { id: 'owner-1', name: 'Abel' },
              category: { id: 'category-1', name: 'Almacén', is_active: true },
              sale_unit: 'unidad',
              stock_quantity: '5.000',
              track_stock: true,
              current_price: '100.00',
            },
          ])
        }
        if (path.endsWith('/catalog/people')) {
          return jsonResponse([{ id: 'seller-1', name: 'Abel', is_owner: true, is_seller: true }])
        }
        if (path.endsWith('/customers')) {
          return jsonResponse([{ id: 'customer-1', name: 'Cliente registrado' }])
        }
        if (path.endsWith('/sales')) return jsonResponse([])
        if (path.endsWith('/credits') && init?.method === 'POST') {
          creditRequest = {
            path,
            payload: JSON.parse(String(init.body)) as Record<string, unknown>,
          }
          return jsonResponse({ id: 'credit-1' }, 201)
        }
        return jsonResponse([])
      },
    )
  })

  afterEach(() => {
    cleanup()
    setAccessToken(null)
    vi.unstubAllGlobals()
  })

  it('requiere cliente registrado y crea un retiro fiado con sus productos', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/ventas']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByRole('checkbox', { name: /Fiar productos/ })).toBeDisabled()
    await screen.findByRole('option', { name: 'Cliente registrado' })
    const customerSelect = screen.getByLabelText('Cliente') as HTMLSelectElement
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(
      customerSelect,
      'customer-1',
    )
    fireEvent.change(customerSelect)
    await waitFor(() => expect(screen.getByLabelText('Cliente')).toHaveValue('customer-1'))
    fireEvent.click(screen.getByRole('checkbox', { name: /Fiar productos/ }))
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar producto' }))
    fireEvent.change(screen.getByLabelText('Producto'), { target: { value: 'product-1' } })
    fireEvent.change(screen.getByLabelText('Cantidad Leche'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar fiado' }))

    await waitFor(() => expect(creditRequest).not.toBeNull())
    expect(await screen.findByText('El fiado se registró correctamente.')).toBeInTheDocument()
    expect(creditRequest?.path).toBe('/api/v1/credits')
    expect(creditRequest?.payload).toEqual({
      customer_id: 'customer-1',
      seller_id: 'seller-1',
      items: [{ product_id: 'product-1', quantity: '2' }],
    })
  })
})
