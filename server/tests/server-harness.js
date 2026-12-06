const TEST_HOST = '127.0.0.1';

function describeError(error) {
  if (!error) return 'unknown error';
  const details = [error.code, error.message].filter(Boolean).join(': ');
  return details || String(error);
}

export async function startTestServer(context, app, name = 'integration test server') {
  const server = app.listen(0, TEST_HOST);
  const listening = new Promise((resolve, reject) => {
    const onError = (error) => {
      reject(new Error(`${name} failed to start on ${TEST_HOST}: ${describeError(error)}`, { cause: error }));
    };
    server.once('error', onError);
    server.once('listening', () => {
      server.removeListener('error', onError);
      resolve();
    });
  });

  const close = () => new Promise((resolve, reject) => {
    if (!server.listening) {
      resolve();
      return;
    }
    server.close((error) => (error ? reject(error) : resolve()));
  });

  context.after(close);
  await listening;
  const address = server.address();
  if (!address || typeof address === 'string') {
    await close();
    throw new Error(`${name} started without a usable address.`);
  }

  return { server, baseUrl: `http://${TEST_HOST}:${address.port}` };
}

export async function fetchWithDiagnostics(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    const method = options?.method || 'GET';
    throw new Error(`HTTP integration request failed: ${method} ${url}: ${describeError(error)}`, {
      cause: error,
    });
  }
}
