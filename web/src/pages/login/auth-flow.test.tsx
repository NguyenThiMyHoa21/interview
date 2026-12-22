// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { request } from '@/api/client'
import { qk } from '@/api/keys'
import { RequireAuth } from '@/features/auth/AuthRoot'
import { useLogout } from '@/api/hooks'
import { LoginPage, SignupPage } from './index'

vi.mock('@/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/client')>()),
  request: vi.fn(),
}))

const api = vi.mocked(request)
const demoUser = { id: 'demo', email: 'demo@example.com', role: 'USER' }

function SignedInPage() {
  const logout = useLogout()
  return <button onClick={() => logout.mutate()}>Đăng xuất</button>
}

function renderAuth(path: string, loggedIn = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(qk.me, { auth_enabled: true, user: loggedIn ? demoUser : null })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/account" element={<SignedInPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('signup returns to a blank sign-in form without setting a logged-in user', async () => {
  api.mockResolvedValue({ user: demoUser })
  const client = renderAuth('/signup?next=%2Faccount')
  const user = userEvent.setup()

  await user.type(screen.getByLabelText('Email'), demoUser.email)
  await user.type(screen.getByLabelText('Mật khẩu', { exact: true }), 'DemoPass!123')
  await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'DemoPass!123')
  await user.click(screen.getByRole('button', { name: 'Đăng ký' }))

  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(api).toHaveBeenCalledExactlyOnceWith('/auth/signup', {
    method: 'POST',
    body: { email: demoUser.email, password: 'DemoPass!123' },
  })
  expect(client.getQueryData(qk.me)).toMatchObject({ user: null })
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('')
  expect((screen.getByLabelText('Mật khẩu', { exact: true }) as HTMLInputElement).value).toBe('')
})

test('logout starts with blank protected inputs and lets the user type immediately after focus', async () => {
  api.mockResolvedValue(undefined)
  renderAuth('/account', true)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Đăng xuất' }))

  const email = (await screen.findByLabelText('Email')) as HTMLInputElement
  const password = screen.getByLabelText('Mật khẩu', { exact: true }) as HTMLInputElement
  expect(email.value).toBe('')
  expect(password.value).toBe('')
  expect(email.readOnly).toBe(true)
  expect(password.readOnly).toBe(true)
  await user.type(email, demoUser.email)
  await user.type(password, 'DemoPass!123')
  expect(email.value).toBe(demoUser.email)
  expect(password.value).toBe('DemoPass!123')
})

test.each(['/signup', '/login'])('blocks typing accents into credentials at %s', async (path) => {
  renderAuth(path)
  const user = userEvent.setup()
  const email = screen.getByLabelText('Email') as HTMLInputElement
  const password = screen.getByLabelText('Mật khẩu', { exact: true }) as HTMLInputElement
  await user.type(email, 'demo@example.com')
  await user.type(password, 'DemoPass!123')
  if (path === '/signup') {
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'DemoPass!123')
  }

  await user.type(email, 'à')
  await user.type(password, 'ậ')
  expect(email.value).toBe('demo@example.com')
  expect(password.value).toBe('DemoPass!123')
  await user.click(
    screen.getByRole('button', { name: path === '/signup' ? 'Đăng ký' : 'Đăng nhập' }),
  )

  await waitFor(() => {
    expect(screen.getByText('Email cần viết bằng ký tự không dấu.')).toBeTruthy()
    expect(screen.getByText(/Mật khẩu cần dùng chữ không dấu/)).toBeTruthy()
  })
  expect(api).not.toHaveBeenCalled()
})

test('signup also rejects pasted accented passwords', async () => {
  renderAuth('/signup')
  const user = userEvent.setup()
  const password = screen.getByLabelText('Mật khẩu', { exact: true }) as HTMLInputElement
  await user.click(password)
  await user.paste('MậtKhẩu!123')
  expect(password.value).toBe('')
  expect(screen.getByText(/Mật khẩu cần dùng chữ không dấu/)).toBeTruthy()
})

test('an existing account can still submit exact legacy credentials by pasting', async () => {
  api.mockResolvedValue({ user: demoUser })
  renderAuth('/login?next=%2Faccount')
  const user = userEvent.setup()
  await user.click(screen.getByLabelText('Email'))
  await user.paste('hòa@example.com')
  await user.click(screen.getByLabelText('Mật khẩu', { exact: true }))
  await user.paste('MậtKhẩu!123')
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))

  await screen.findByRole('button', { name: 'Đăng xuất' })
  expect(api).toHaveBeenCalledExactlyOnceWith('/auth/login', {
    method: 'POST',
    body: { email: 'hòa@example.com', password: 'MậtKhẩu!123' },
  })
})
