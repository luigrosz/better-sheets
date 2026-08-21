import { useEffect, useState } from 'react'
import type { MemberRole, RoomMemberView } from '../../shared/types/index'
import { api } from '../api/client'
import { memberRoleLabel } from '../i18n'

interface MembersPanelProps {
  members: RoomMemberView[]
  myRole: MemberRole
  onInvite: (invitedUserId: string, role: 'editor' | 'viewer') => Promise<void>
  onChangeRole: (userId: string, role: 'editor' | 'viewer') => Promise<void>
  onRemove: (userId: string) => Promise<void>
}

interface DirectoryUser {
  id: string
  name: string
  email: string
}

export function MembersPanel({ members, myRole, onInvite, onChangeRole, onRemove }: MembersPanelProps) {
  const isOwner = myRole === 'owner'
  const [directory, setDirectory] = useState<DirectoryUser[]>([])
  const [inviteUserId, setInviteUserId] = useState('')
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor')
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isOwner) return
    void api<{ users: DirectoryUser[] }>('/api/users')
      .then((data) => setDirectory(data.users))
      .catch(() => undefined)
  }, [isOwner])

  const memberIds = new Set(members.map((m) => m.userId))
  const candidates = directory.filter((u) => !memberIds.has(u.id))

  const onInviteSubmit = async () => {
    if (!inviteUserId) return
    setMessage(null)
    try {
      await onInvite(inviteUserId, inviteRole)
      setInviteUserId('')
      setMessage('Convite enviado.')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Falha ao convidar.')
    }
  }

  return (
    <section className="card members-panel">
      <h2>Membros</h2>
      <ul className="member-list">
        {members.map((m) => (
          <li key={m.userId}>
            <span className="member-name">
              {m.name} <span className="muted">({m.email})</span>
            </span>
            {isOwner && m.role !== 'owner' ? (
              <span className="member-controls">
                <select
                  value={m.role}
                  onChange={(e) => void onChangeRole(m.userId, e.target.value as 'editor' | 'viewer')}
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Leitor</option>
                </select>
                <button className="btn btn-ghost btn-sm" onClick={() => void onRemove(m.userId)}>
                  Remover
                </button>
              </span>
            ) : (
              <span className="badge">{memberRoleLabel(m.role)}</span>
            )}
          </li>
        ))}
      </ul>

      {isOwner && (
        <div className="invite-form">
          <h3>Convidar um membro</h3>
          {message && <div className="alert alert-info">{message}</div>}
          {candidates.length === 0 ? (
            <p className="muted">Nenhuma outra conta para convidar.</p>
          ) : (
            <>
              <select value={inviteUserId} onChange={(e) => setInviteUserId(e.target.value)}>
                <option value="">Selecione um usuário…</option>
                {candidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}>
                <option value="editor">Editor</option>
                <option value="viewer">Leitor</option>
              </select>
              <button className="btn btn-primary" disabled={!inviteUserId} onClick={onInviteSubmit}>
                Convidar
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
