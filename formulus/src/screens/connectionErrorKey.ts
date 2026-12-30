export function connectionErrorKey(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'ETIMEDOUT' || code === 'ECONNABORTED')
    return 'profiles.timeout';
  if (code === 'ERR_NETWORK' || code === 'ENETUNREACH')
    return 'profiles.unreachable';
  return 'profiles.loginFailed';
}
