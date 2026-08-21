import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { api } from '../api/client'

export function RegisterPage() {
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite') ?? ''
  const navigate = useNavigate()
  const { refresh } = useAuth()

  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!inviteToken) {
      setError('O cadastro é apenas por convite. Solicite um convite a um administrador.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api('/api/auth/register', { method: 'POST', body: { email, name, password, inviteToken } })
      await refresh()
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao cadastrar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="card form" onSubmit={onSubmit}>
        <h1>Crie sua conta</h1>
        {!inviteToken && (
          <div className="alert alert-info">
            O cadastro é apenas por convite. Solicite um convite a um administrador.
          </div>
        )}
        {error && <div className="alert alert-error">{error}</div>}
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          Nome
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </label>
        <label>
          Senha
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Criando conta…' : 'Criar conta'}
        </button>
        <p className="form-foot">
          Já tem conta? <Link to="/login">Entrar</Link>
        </p>
      </form>
    </div>
  )
}
