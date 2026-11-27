import { NavLink, useNavigate } from 'react-router-dom'

import { setAccessToken } from '../services/api'

const navigation = [
  { to: '/', label: 'Inicio', icon: '⌂' },
  { to: '/ventas', label: 'Ventas', icon: '+' },
  { to: '/stock', label: 'Stock', icon: '▦' },
  { to: '/fiados', label: 'Fiados', icon: '◷' },
  { to: '/mas', label: 'Más', icon: '•••' },
]

export function Shell() {
  const navigate = useNavigate()

  function logout() {
    setAccessToken(null)
    navigate('/iniciar-sesion')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <strong>A Mano</strong>
        <button type="button" className="text-button" onClick={logout}>Salir</button>
      </header>
      <main className="content">
        <section className="welcome-card">
          <p className="eyebrow">Operación principal</p>
          <h1>Bienvenido</h1>
          <p>La plataforma está preparada para comenzar la gestión.</p>
        </section>
      </main>
      <nav className="bottom-nav" aria-label="Navegación principal">
        {navigation.map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
            <span aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
