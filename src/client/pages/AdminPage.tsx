import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { siteRoleLabel } from '../i18n'

interface AdminUser {
  id: string
  name: string
  email: string
  role: 'admin' | 'user'
  createdAt: string
}

export function AdminPage() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void api<{ users: AdminUser[] }>('/api/admin/users')
      .then((data) => setUsers(data.users))
      .catch((err) => setError(err instanceof Error ? err.message : 'Falha ao carregar usuários.'))
  }, [])

  return (
    <div className="page">
      <h1>Administração</h1>
      <div className="grid">
        <Link className="card tile" to="/admin/invitations">
          <h2>Convites do site</h2>
          <p className="muted">Crie e revogue convites do site.</p>
        </Link>
      </div>

      <section className="card">
        <h2>Usuários</h2>
        {error && <div className="alert alert-error">{error}</div>}
        <table className="table">
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Função</th>
              <th>Criado em</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{siteRoleLabel(u.role)}</td>
                <td>{new Date(u.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
