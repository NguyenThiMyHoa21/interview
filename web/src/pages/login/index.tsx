import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '@/api/client'
import { useLogin, useMe, useSignup } from '@/api/hooks'
import { LIMITS } from '@/api/types'
import { Card } from '@/components/Card'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/PasswordInput'
import { Input } from '@/components/ui/input'
import {
  EMAIL_CHARACTERS_ERROR,
  PASSWORD_CHARACTERS_ERROR,
  hasUnsupportedCharacters,
  newPasswordError,
} from '@/features/auth/credentials'
import { NEXT_PARAM, safeNextPath } from '@/features/auth/next-path'
import { useCredentialInput } from '@/features/auth/use-credential-input'
import { Field } from '@/features/library/fields'
import { errorMessage } from '@/lib/errors'
import { notifySaved } from '@/lib/notify'

type Kind = 'login' | 'signup'
type FieldName = 'email' | 'password' | 'confirm'
type Errors = Partial<Record<FieldName, string>>

const TEXT: Record<
  Kind,
  { title: string; submit: string; switchText: string; switchLink: string }
> = {
  login: {
    title: 'Đăng nhập',
    submit: 'Đăng nhập',
    switchText: 'Chưa có tài khoản?',
    switchLink: 'Đăng ký',
  },
  signup: {
    title: 'Tạo tài khoản',
    submit: 'Đăng ký',
    switchText: 'Đã có tài khoản?',
    switchLink: 'Đăng nhập',
  },
}

// [11] Login / signup (docs/design/ui-pages.md, page 11). BlankLayout, no sidebar.
export const LoginPage = () => <AuthPage kind="login" />
export const SignupPage = () => <AuthPage kind="signup" />

function AuthPage({ kind }: { kind: Kind }) {
  const me = useMe()
  const location = useLocation()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get(NEXT_PARAM))

  // Already logged in, or login is off (MVP-1 default user): nothing to do here.
  if (me.data && (!me.data.auth_enabled || me.data.user)) return <Navigate to={next} replace />

  return (
    <div className="grid w-full max-w-sm gap-6 py-8">
      <div className="grid gap-1 text-center">
        <p className="text-xl font-semibold text-accent">Intervia</p>
        <p className="text-sm text-ink2">Luyện phỏng vấn với AI, theo CV và JD của bạn</p>
      </div>
      <Card className="grid gap-5 p-6">
        <h1 className="text-lg font-semibold text-ink">{TEXT[kind].title}</h1>
        <AuthForm key={`${kind}:${location.key}`} kind={kind} next={next} />
      </Card>
      <p className="text-center text-sm text-ink2">
        {TEXT[kind].switchText}{' '}
        <Link
          to={{
            pathname: kind === 'login' ? '/signup' : '/login',
            search: params.get(NEXT_PARAM) ? `?${NEXT_PARAM}=${encodeURIComponent(next)}` : '',
          }}
          className="font-medium text-accent underline-offset-4 hover:underline"
        >
          {TEXT[kind].switchLink}
        </Link>
      </p>
    </div>
  )
}

function AuthForm({ kind, next }: { kind: Kind; next: string }) {
  const navigate = useNavigate()
  const login = useLogin()
  const signup = useSignup()
  const isLogin = kind === 'login'
  const mutation = isLogin ? login : signup
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  // Ask browsers to wait for interaction before filling credentials on a fresh login page.
  const [emailFocused, setEmailFocused] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const emailInput = useCredentialInput(
    email,
    (value) => {
      setEmail(value)
      if (errors.email) setErrors((current) => ({ ...current, email: undefined }))
    },
    isLogin,
  )
  const passwordInput = useCredentialInput(
    password,
    (value) => {
      setPassword(value)
      if (errors.password) setErrors((current) => ({ ...current, password: undefined }))
    },
    isLogin,
  )
  const confirmInput = useCredentialInput(confirm, setConfirm)
  const enteredEmail = email.trim()
  const emailHasUnsupportedCharacters = !isLogin && hasUnsupportedCharacters(enteredEmail)
  const passwordHasUnsupportedCharacters = !isLogin && hasUnsupportedCharacters(password)
  const emailError =
    emailInput.blocked || emailHasUnsupportedCharacters ? EMAIL_CHARACTERS_ERROR : errors.email
  const passwordError =
    passwordInput.blocked || passwordHasUnsupportedCharacters
      ? PASSWORD_CHARACTERS_ERROR
      : errors.password
  const confirmError = confirmInput.blocked ? PASSWORD_CHARACTERS_ERROR : errors.confirm
  const emailPattern = isLogin ? /^\S+@\S+\.\S+$/ : /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  const validate = (): Errors => ({
    email:
      emailInput.blocked || emailHasUnsupportedCharacters
        ? EMAIL_CHARACTERS_ERROR
        : !enteredEmail
          ? 'Nhập email.'
          : !emailPattern.test(enteredEmail)
            ? 'Email chưa đúng dạng, ví dụ ten@example.com.'
            : undefined,
    // Verify existing passwords exactly as entered, including passwords set before this policy.
    password: passwordInput.blocked
      ? PASSWORD_CHARACTERS_ERROR
      : !password
        ? 'Nhập mật khẩu.'
        : isLogin
          ? undefined
          : newPasswordError(password),
    confirm: confirmInput.blocked
      ? PASSWORD_CHARACTERS_ERROR
      : !isLogin && confirm !== password
        ? 'Mật khẩu nhập lại không khớp.'
        : undefined,
  })

  const showErrors = (found: Errors) => {
    setErrors(found)
    requestAnimationFrame(() =>
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mutation.isPending) return
    setFormError(null)
    const found = validate()
    if (Object.values(found).some(Boolean)) return showErrors(found)
    setErrors({})
    mutation.mutate(
      { email: enteredEmail, password },
      {
        onSuccess: () => {
          setEmail('')
          setPassword('')
          setConfirm('')
          if (isLogin) {
            navigate(next, { replace: true })
            return
          }
          notifySaved('Đăng ký thành công. Bạn có thể đăng nhập bằng tài khoản vừa tạo.')
          navigate(
            {
              pathname: '/login',
              search: next === '/' ? '' : `?${NEXT_PARAM}=${encodeURIComponent(next)}`,
            },
            { replace: true },
          )
        },
        onError: (err) => {
          if (err instanceof ApiError && err.code === 'validation_error' && err.fields)
            return showErrors({ email: err.fields.email, password: err.fields.password })
          setFormError(errorMessage(err))
        },
      },
    )
  }

  const pending = mutation.isPending
  return (
    <form
      ref={formRef}
      onSubmit={submit}
      autoComplete={isLogin ? 'off' : undefined}
      noValidate
      className="grid gap-4"
    >
      <Field label="Email" error={emailError}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            type="email"
            autoComplete={isLogin ? 'off' : 'email'}
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            readOnly={pending || (isLogin && !emailFocused)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={describedBy}
            onFocus={() => setEmailFocused(true)}
            onChange={emailInput.onChange}
            onPaste={emailInput.onPaste}
          />
        )}
      </Field>
      <Field
        label="Mật khẩu"
        error={passwordError}
        hint={!isLogin ? `Ít nhất ${LIMITS.passwordMinChars} ký tự, dùng chữ không dấu` : undefined}
      >
        {({ id, describedBy }) => (
          <PasswordInput
            id={id}
            autoComplete={isLogin ? 'off' : 'new-password'}
            value={password}
            readOnly={pending || (isLogin && !passwordFocused)}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={describedBy}
            onFocus={() => setPasswordFocused(true)}
            onChange={passwordInput.onChange}
            onPaste={passwordInput.onPaste}
          />
        )}
      </Field>
      {kind === 'login' && import.meta.env.VITE_DISABLE_DEMO_PASSWORD_RESET !== 'true' && (
        <div className="-mt-2 text-right">
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-accent underline-offset-4 hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>
      )}
      {kind === 'signup' && (
        <Field label="Nhập lại mật khẩu" error={confirmError}>
          {({ id, describedBy }) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              value={confirm}
              readOnly={pending}
              aria-invalid={confirmError ? true : undefined}
              aria-describedby={describedBy}
              onChange={confirmInput.onChange}
              onPaste={confirmInput.onPaste}
            />
          )}
        </Field>
      )}
      {formError && (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      )}
      <Button type="submit" loading={pending} className="w-full">
        {TEXT[kind].submit}
      </Button>
    </form>
  )
}
