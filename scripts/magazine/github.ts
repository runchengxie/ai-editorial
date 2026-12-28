import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
export type GhCall = (bin: string, args: string[], env: NodeJS.ProcessEnv) => Promise<string>;
const callGh: GhCall = async (bin, args, env) =>
  (await exec(bin, args, { env, timeout: 30_000, maxBuffer: 16_384 })).stdout;

// Resolve once so that account changes cannot switch the identity after the gate.
export async function magazineLogin(source: NodeJS.ProcessEnv = process.env, call: GhCall = callGh) {
  const gh = source.GH_BINARY || 'gh';
  const env: NodeJS.ProcessEnv = { ...source, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1' };
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  delete env.GH_DEBUG;
  const failure = () => new Error('Magazine GitHub login unavailable. Check GH_BINARY and the configured CLI login.');
  const token = (await call(gh, ['auth', 'token', '--hostname', 'github.com'], env).catch(() => { throw failure(); })).trim();
  if (!token || /\s/.test(token)) throw failure();
  env.GH_TOKEN = token;
  const login = await call(gh, ['api', 'user', '--jq', '.login'], env).catch(() => { throw failure(); });
  if (login.trim() !== 'runchengxie') throw new Error('Magazine GitHub account mismatch. Select the repository owner.');
  return { gh, env };
}
