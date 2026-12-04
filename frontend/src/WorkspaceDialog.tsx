import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import type { Account } from './workspaceApi'
import { workspaceApi } from './workspaceApi'

export function WorkspaceDialog({
  title, blocked, onClose, children, className,
}: {
  title: string
  blocked?: boolean
  onClose: () => void
  children: ReactNode
  className?: string
}) {
  const element = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = element.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus()
    }
  }, [])

  function close() {
    element.current?.close()
  }

  return (
    <dialog
      className={className ? `workspace-dialog ${className}` : 'workspace-dialog'}
      ref={element}
      aria-labelledby={titleId}
      onCancel={(event) => { if (blocked) event.preventDefault() }}
      onClose={onClose}
    >
      <header className="workspace-dialog__heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="button button--icon" aria-label="Cerrar ventana" disabled={blocked} onClick={close}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  )
}

export function AccountDialog({ onClose, onSignIn }: { onClose: () => void; onSignIn: (user: Account) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const registration = mode === 'register'
  const title = registration ? 'Crear cuenta' : 'Iniciar sesión'
  const passwordId = registration ? 'new-password' : 'current-password'

  useEffect(() => () => pending.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const dialog = event.currentTarget.closest('dialog')
    if (pending.current) return
    const values = new FormData(event.currentTarget)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      const { user } = await workspaceApi.authenticate(
        mode, String(values.get('email')).trim(), String(values.get('password')), controller.signal,
      )
      if (controller.signal.aborted) return
      dialog?.close()
      onSignIn(user)
    } catch (problem) {
      if (!controller.signal.aborted) {
        setError(problem instanceof Error ? problem.message : 'No se pudo abrir la sesión.')
      }
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  function changeMode() {
    setMode(registration ? 'login' : 'register')
    setShowPassword(false)
    setError('')
  }

  const PasswordIcon = showPassword ? EyeOff : Eye
  return (
    <WorkspaceDialog title={title} blocked={busy} onClose={onClose}>
      <form className="workspace-dialog__form" onSubmit={(event) => { void submit(event) }}>
          <fieldset disabled={busy} className="workspace-dialog__fields">
            <div className="field">
              <label htmlFor="account-email">Correo electrónico</label>
              <input id="account-email" name="email" type="email" autoComplete="username" spellCheck={false} maxLength={254} data-initial-focus required />
            </div>
            <div className="field">
              <label htmlFor={passwordId}>Contraseña</label>
              <div className="account-password">
                <input
                  key={passwordId}
                  id={passwordId}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={passwordId}
                  autoCapitalize="none"
                  spellCheck={false}
                  minLength={registration ? 12 : 1}
                  maxLength={128}
                  enterKeyHint="done"
                  aria-describedby={registration ? 'password-hint' : undefined}
                  required
                />
                <button
                  type="button"
                  className="button button--icon"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  <PasswordIcon size={18} aria-hidden="true" />
                </button>
              </div>
              {registration ? <small id="password-hint">Usa entre 12 y 128 caracteres.</small> : null}
            </div>
            <p role="alert" className="workspace-alert">{error}</p>
            <button type="submit" className="button button--primary">{busy ? 'Conectando…' : title}</button>
            <div className="workspace-dialog__switch">
              <span>{registration ? '¿Ya tienes una cuenta?' : '¿Primera vez en FlowLab?'}</span>
              <button type="button" className="button button--text" onClick={changeMode}>
                {registration ? 'Iniciar sesión' : 'Crear cuenta'}
              </button>
            </div>
          </fieldset>
      </form>
    </WorkspaceDialog>
  )
}
