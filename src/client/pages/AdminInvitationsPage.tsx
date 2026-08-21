import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'

interface InvitationRow {
  id: string
  expiresAt: string
  usedAt: string | null
  createdAt: string
  status: 'unused' | 'used' | 'expired'
}

interface CreatedInvitation {
  id: string
  inviteUrl: string
  expiresAt: string
}

const STATUS_LABEL: Record<InvitationRow['status'], string> = {
  unused: 'Não usado',
  used: 'Usado',
  expired: 'Expirado',
}

export function AdminInvitationsPage() {
  const [invitations, setInvitations] = useState<InvitationRow[]>([])
  const [created, setCreated] = useState<CreatedInvitation | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await api<{ invitations: InvitationRow[] }>('/api/admin/invitations')
      setInvitations(data.invitations)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar convites.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const createInvitation = async () => {
    setError(null)
    try {
      const data = await api<CreatedInvitation>('/api/admin/invitations', { method: 'POST' })
      setCreated(data)
      setCopied(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao criar convite.')
    }
  }

  const revokeInvitation = async (id: string) => {
    setError(null)
    try {
      await api(`/api/admin/invitations/${id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao revogar convite.')
    }
  }

  const copyLink = async () => {
    if (!created) return
    await navigator.clipboard.writeText(created.inviteUrl)
    setCopied(true)
  }

  return (
    <div className="page">
      <h1>Convites do site</h1>

      <button className="btn btn-primary" onClick={createInvitation}>
        Criar convite
      </button>

      {error && <div className="alert alert-error">{error}</div>}

      {created && (
        <div className="card invite-created">
          <h2>Convite criado</h2>
          <p className="muted">Compartilhe este link com a pessoa pretendida. Ele é exibido apenas uma vez.</p>
          <div className="invite-url-row">
            <code className="invite-url">{created.inviteUrl}</code>
            <button className="btn btn-primary" onClick={copyLink}>
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
          </div>
          <p className="muted">Expira em: {new Date(created.expiresAt).toLocaleString()}</p>
        </div>
      )}

      <section className="card">
        <h2>Convites pendentes</h2>
        {invitations.length === 0 ? (
          <p className="muted">Nenhum convite ainda.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Expira em</th>
                <th>Situação</th>
                <th>Criado em</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((inv) => (
                <tr key={inv.id}>
                  <td>{new Date(inv.expiresAt).toLocaleString()}</td>
                  <td>{STATUS_LABEL[inv.status]}</td>
                  <td>{new Date(inv.createdAt).toLocaleString()}</td>
                  <td>
                    {inv.status === 'unused' && (
                      <button className="btn btn-ghost btn-sm" onClick={() => void revokeInvitation(inv.id)}>
                        Revogar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
