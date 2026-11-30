import { NavLink, useNavigate } from 'react-router-dom'

import { useTheme } from '../hooks/useTheme'
import { setAccessToken } from '../services/api'
import { BottleHandIcon } from './BottleHandIcon'

export function Shell() {
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()

  const navigation = [
    { to: '/', label: 'Inicio', icon: <BottleHandIcon className="nav-icon" /> },
    { to: '/ventas', label: 'Ventas', icon: <span aria-hidden="true">+</span> },
    { to: '/stock', label: 'Stock', icon: <span aria-hidden="true">▦</span> },
    { to: '/fiados', label: 'Fiados', icon: <span aria-hidden="true">◷</span> },
    { to: '/mas', label: 'Más', icon: <span aria-hidden="true">•••</span> },
  ]

  function logout() {
    setAccessToken(null)
    navigate('/iniciar-sesion')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <strong>A Mano</strong>
        <div className="topbar-actions">
          <button
            type="button"
            className="theme-button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
            title={theme === 'light' ? 'Modo oscuro' : 'Modo claro'}
          >
            {theme === 'light' ? '◐' : '☀'}
          </button>
          <button type="button" className="text-button" onClick={logout}>Salir</button>
        </div>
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
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
