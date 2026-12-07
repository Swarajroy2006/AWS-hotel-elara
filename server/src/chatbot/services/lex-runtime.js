import { createHash } from 'node:crypto';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import { SignatureV4 } from '@smithy/signature-v4';
import { environment } from '../../config/environment.js';
import { AppError } from '../../utils/app-error.js';

const credentialsProvider = defaultProvider();

class NodeSha256 {
  constructor(secret) {
    this.hash = createHash('sha256');
    if (secret) this.hash.update(secret);
  }

  update(data) {
    this.hash.update(data);
  }

  digest() {
    return Promise.resolve(this.hash.digest());
  }
}

export async function recognizeText({ sessionId, text, isAuthenticated = false, turnId }) {
  const { botId, botAliasId, localeId, region } = environment.lex;
  if (!botId || !botAliasId) {
    throw new AppError(503, 'The Hotel Elara chat service is not configured.', 'LEX_NOT_CONFIGURED');
  }

  const hostname = \`runtime-v2-lex.\${region}.amazonaws.com\`;
  const path = [
    '/bots', encodeURIComponent(botId),
    '/botAliases', encodeURIComponent(botAliasId),
    '/botLocales', encodeURIComponent(localeId),
    '/sessions', encodeURIComponent(sessionId),
    '/text',
  ].join('/');
  const body = JSON.stringify({
    text,
    requestAttributes: {
      elaraAuthenticated: isAuthenticated ? 'true' : 'false',
      elaraTurnId: turnId,
    },
  });
  const request = {
    protocol: 'https:',
    hostname,
    method: 'POST',
    path,
    headers: {
      host: hostname,
      'content-type': 'application/json; charset=utf-8',
    },
    body,
  };

  try {
    const credentials = await credentialsProvider();
    const signer = new SignatureV4({
      credentials,
      region,
      service: 'lex',
      sha256: NodeSha256,
    });
    const signed = await signer.sign(request);
    const headers = Object.fromEntries(
      Object.entries(signed.headers).filter(([name]) => name.toLowerCase() !== 'host')
    );
    const response = await fetch(\`https://\${hostname}\${path}\`, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new AppError(503, 'The Hotel Elara chat service is temporarily unavailable.', 'LEX_RUNTIME_UNAVAILABLE');
    }
    return await response.json();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(503, 'The Hotel Elara chat service is temporarily unavailable.', 'LEX_RUNTIME_UNAVAILABLE');
  }
}
