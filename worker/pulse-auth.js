import { readSession } from './index-core.js';

export async function getPulseSession(request, env) {
  return readSession(request, env);
}
