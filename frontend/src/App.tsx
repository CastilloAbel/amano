import { Navigate, Route, Routes } from 'react-router-dom'

import { LoginPage } from './pages/LoginPage'
import { Shell } from './components/Shell'

export default function App() {
  return (
    <Routes>
      <Route path="/iniciar-sesion" element={<LoginPage />} />
      <Route path="/*" element={<Shell />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
