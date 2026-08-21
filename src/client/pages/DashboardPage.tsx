import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export function DashboardPage() {
  const { user } = useAuth()
  return (
    <div className="page">
      <h1>Painel</h1>
      <p className="muted">
        Conectado como <strong>{user?.name}</strong> ({user?.email})
      </p>
      <div className="grid">
        <Link className="card tile" to="/rooms">
          <h2>Salas</h2>
          <p className="muted">Veja suas salas Kanban compartilhadas.</p>
        </Link>
        {user?.role === 'admin' && (
          <Link className="card tile" to="/admin/invitations">
            <h2>Convites</h2>
            <p className="muted">Convide pessoas para o site.</p>
          </Link>
        )}
      </div>
    </div>
  )
}
