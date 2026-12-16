import { findInviteCode, findRecoveryCode, inviteLink, inviteWebLink } from './api';

it('finds the invite in either link', () => {
  const code = 'dbb72c8e-48b6-42fd-88ba-8be6e1545437.0123456789abcdef0123456789abcdef';

  expect(findInviteCode(inviteLink(code))).toBe(code);
  expect(findInviteCode(`Join my garage: ${inviteWebLink(code)}`)).toBe(code);
});

it.each([
  'BQ2X-VNHX-KDVX-99MX-Y610',
  ' bq2x vnhx kdvx 99mx y610\n',
  'bq2xvnhxkdvx99mxy6lo',
])('reads %j as a recovery code', (text) => {
  expect(findRecoveryCode(text)).toBe('BQ2X-VNHX-KDVX-99MX-Y610');
});

it.each(['', 'BQ2X-VNHX', 'BQ2X-VNHX-KDVX-99MX-Y6100'])('refuses %j', (text) => {
  expect(findRecoveryCode(text)).toBeNull();
});
