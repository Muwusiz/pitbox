import {
  alreadyOut,
  findInviteCode,
  findRecoveryCode,
  garageEnded,
  inviteLink,
  inviteWebLink,
  removePerson,
} from './api';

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

describe('when the garage is gone', () => {
  const realFetch = globalThis.fetch;
  const answer = (status: number, error: string) => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status,
      json: async () => ({ error }),
    })) as never;
  };
  const leave = () =>
    removePerson({ garageId: 'g', memberId: 'm', key: 'k' }, 'm').catch((error: unknown) => error);

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('knows a garage that stopped from one that still answers', async () => {
    answer(404, 'no-garage');
    expect(await garageEnded('g')).toBe(true);
    expect(alreadyOut(await leave())).toBe(true);
    answer(401, 'not-member');
    expect(await garageEnded('g')).toBe(false);
    expect(alreadyOut(await leave())).toBe(true);
  });

  it('never takes being offline or a server error for it', async () => {
    answer(500, '');
    expect(await garageEnded('g')).toBe(false);
    expect(alreadyOut(await leave())).toBe(false);
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as never;
    expect(await garageEnded('g')).toBe(false);
    expect(alreadyOut(await leave())).toBe(false);
  });
});
