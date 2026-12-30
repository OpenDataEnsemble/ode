import { connectionErrorKey } from './connectionErrorKey';
test('only recognized network codes select specific guidance', () => {
  expect(connectionErrorKey({ code: 'ETIMEDOUT' })).toBe('profiles.timeout');
  expect(connectionErrorKey({ code: 'ERR_NETWORK' })).toBe(
    'profiles.unreachable',
  );
  expect(connectionErrorKey(new Error('private'))).toBe('profiles.loginFailed');
});
