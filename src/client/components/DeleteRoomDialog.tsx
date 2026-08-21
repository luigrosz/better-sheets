import { useState } from 'react'

interface DeleteRoomDialogProps {
  roomName: string
  onConfirm: () => Promise<boolean>
  onCancel: () => void
}

export function DeleteRoomDialog({ roomName, onConfirm, onCancel }: DeleteRoomDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false)

  const confirmDeletion = async () => {
    setIsDeleting(true)
    const deleted = await onConfirm()
    if (!deleted) setIsDeleting(false)
  }

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-room-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="delete-room-title">Excluir sala?</h2>
        <p>
          Você está prestes a excluir permanentemente a sala <strong>“{roomName}”</strong>.
        </p>
        <p className="muted">
          Esta ação não pode ser desfeita e excluirá todos os cartões, membros e convites desta sala.
        </p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel} disabled={isDeleting}>
            Cancelar
          </button>
          <button className="btn btn-danger" onClick={() => void confirmDeletion()} disabled={isDeleting}>
            {isDeleting ? 'Excluindo…' : 'Excluir sala'}
          </button>
        </div>
      </div>
    </div>
  )
}
