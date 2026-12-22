// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { request } from '@/api/client'
import { AdminPage } from './index'

vi.mock('@/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/client')>()),
  request: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('admin progress counts replies and distinguishes incomplete, ended, and finished sessions', async () => {
  const base = {
    role_name: 'Backend Engineer',
    level: 'junior',
    status: 'completed',
    asked: 10,
    planned: 10,
    created_at: '2026-12-21T10:00:00Z',
  }
  const responses = {
    '/auth/me': {
      auth_enabled: true,
      user: { id: 'admin', email: 'admin@example.com', role: 'ADMIN' },
    },
    '/admin/overview': {
      total_users: 1,
      total_admins: 1,
      total_sessions: 3,
      completed_sessions: 3,
      total_cvs: 0,
      total_jds: 0,
    },
    '/admin/users': [],
    '/admin/sessions': [
      { ...base, id: '1', user_email: 'skipped@example.com', answered: 8 },
      { ...base, id: '2', user_email: 'full@example.com', answered: 10 },
      { ...base, id: '3', user_email: 'old@example.com', answered: 1, planned: 0 },
    ],
  }
  vi.mocked(request).mockImplementation(async (path) => responses[path as keyof typeof responses])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await userEvent.click(await screen.findByRole('tab', { name: /Tất cả phiên phỏng vấn/ }))

  const incomplete = within(screen.getByRole('row', { name: /skipped@example.com/ }))
  expect(incomplete.getByText('Kết thúc, chưa đủ câu')).toBeTruthy()
  expect(incomplete.getByText('8/10 câu')).toBeTruthy()
  expect(
    within(screen.getByRole('row', { name: /full@example.com/ })).getByText('Hoàn thành'),
  ).toBeTruthy()
  expect(
    within(screen.getByRole('row', { name: /old@example.com/ })).getByText('Đã kết thúc'),
  ).toBeTruthy()
})
