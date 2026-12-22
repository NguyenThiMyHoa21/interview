import { LIMITS } from '@/api/types'

export const EMAIL_CHARACTERS_ERROR = 'Email cần viết bằng ký tự không dấu.'
export const PASSWORD_CHARACTERS_ERROR =
  'Mật khẩu cần dùng chữ không dấu, số hoặc ký tự bàn phím thông dụng.'

export const hasUnsupportedCharacters = (value: string) => /[^\x20-\x7e]/.test(value)

export function newPasswordError(password: string) {
  if (hasUnsupportedCharacters(password)) return PASSWORD_CHARACTERS_ERROR
  if (password.length < LIMITS.passwordMinChars)
    return `Mật khẩu cần ít nhất ${LIMITS.passwordMinChars} ký tự.`
  return undefined
}
