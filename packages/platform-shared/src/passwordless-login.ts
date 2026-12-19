const PASSWORDLESS_LOGIN_PHONES = new Set(['13800000001', '13800000002']);

export function isPasswordlessLoginPhone(phone: string) {
  return PASSWORDLESS_LOGIN_PHONES.has(phone.trim());
}
