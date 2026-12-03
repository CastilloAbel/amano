import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import App from './App'
import { setAccessToken } from './services/api'

afterEach(() => {
  cleanup()
  setAccessToken(null)
})

describe('A Mano', () => {
  it('muestra el formulario de inicio de sesión', () => {
    render(
      <MemoryRouter initialEntries={['/iniciar-sesion']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('redirige al inicio de sesión al abrir la raíz sin una sesión', async () => {
    setAccessToken(null)
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

})
