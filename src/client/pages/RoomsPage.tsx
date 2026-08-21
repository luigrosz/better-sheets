import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { MemberRole, Room } from '../../shared/types/index'
import { memberRoleLabel } from '../i18n'

interface RoomRow extends Room {
  role: MemberRole
}

export function RoomsPage() {
  const [rooms, setRooms] = useState<RoomRow[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await api<{ rooms: RoomRow[] }>('/api/rooms')
      setRooms(data.rooms)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar as salas.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await api('/api/rooms', { method: 'POST', body: { name } })
      setName('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao criar a sala.')
    }
  }

  return (
    <div className="page">
      <h1>Salas</h1>
      <form className="inline-form" onSubmit={onCreate}>
        <input
          type="text"
          placeholder="Nome da nova sala"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <button className="btn btn-primary">Criar sala</button>
      </form>
      {error && <div className="alert alert-error">{error}</div>}
      {rooms.length === 0 ? (
        <p className="muted">Você ainda não é membro de nenhuma sala.</p>
      ) : (
        <div className="grid">
          {rooms.map((room) => (
            <Link key={room.id} className="card tile" to={`/rooms/${room.id}`}>
              <h2>{room.name}</h2>
              <p className="muted">Função: {memberRoleLabel(room.role)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
