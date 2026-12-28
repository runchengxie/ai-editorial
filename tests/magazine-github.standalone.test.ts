import test from 'node:test';
import assert from 'node:assert/strict';
import { magazineLogin, type GhCall } from '../scripts/magazine/github.ts';

test('magazine pins the CLI credential, skips inherited overrides and checks identity', async () => {
  const calls: string[][] = [];
  const call: GhCall = async (bin, args, env) => {
    assert.equal(bin, '/fixture/gh');
    assert.equal(env.GH_HOST, 'github.com');
    assert.equal(env.GITHUB_TOKEN, undefined);
    calls.push(args);
    if (args[0] === 'auth') {
      assert.equal(env.GH_TOKEN, undefined);
      return 'fixture-login\n';
    }
    assert.equal(env.GH_TOKEN, 'fixture-login');
    return 'runchengxie\n';
  };
  const source = { GH_BINARY: '/fixture/gh', GH_TOKEN: 'override', GITHUB_TOKEN: 'other', GH_HOST: 'example.invalid', MAGAZINE_GITHUB_TOKEN_FILE: '/missing' };
  const result = await magazineLogin(source, call);
  assert.equal(result.env.GH_TOKEN, 'fixture-login');
  assert.equal(source.GH_TOKEN, 'override');
  assert.deepEqual(calls, [['auth','token','--hostname','github.com'], ['api','user','--jq','.login']]);
});

test('wrong account, empty credential and CLI errors stop without disclosing subprocess output', async () => {
  for (const token of ['', 'a b', 'fixture-login', 'error']) {
    await assert.rejects(magazineLogin({}, async (bin, args) => {
      assert.equal(bin, 'gh');
      if (token === 'error') throw Error('sensitive stderr');
      return args[0] === 'auth' ? token : 'other-account';
    }), (error: Error) => /^Magazine GitHub/.test(error.message) && !/sensitive|fixture-login/.test(error.message));
  }
});
