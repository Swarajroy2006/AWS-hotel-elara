import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATA_STORE = 'memory';
process.env.AWS_REGION = 'ap-south-1';
process.env.COGNITO_USER_POOL_ID = 'ap-south-1_TestPool';
process.env.COGNITO_APP_CLIENT_ID = 'hotel-elara-test-client';
process.env.COGNITO_APP_CLIENT_SECRET = 'test-only-client-secret';
process.env.COGNITO_ADMIN_GROUP = 'Admins';

const { createApp } = await import('../src/app.js');
const { cognitoClient } = await import('../src/config/aws.config.js');
const { environment } = await import('../src/config/environment.js');
const { accessTokenVerifier } = await import('../src/middleware/auth.js');
const {
  confirmRegistration,
  login,
  refreshSession,
  register,
  revokeSession,
} = await import('../src/services/auth-service.js');
const { MemoryRepository } = await import('../src/repositories/memory-repository.js');

const credentials = {
  email: 'admin@example.test',
  password: 'unit-test-password',
};

function authResult() {
  return {
    AccessToken: 'test-access-token',
    RefreshToken: 'test-refresh-token',
    ExpiresIn: 3600,
  };
}

async function createApi(context) {
  const server = createApp({ repository: new MemoryRepository() }).listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));
  return `http://127.0.0.1:${server.address().port}/api`;
}

async function postAdminLogin(baseUrl) {
  return fetch(`${baseUrl}/auth/admin-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });
}

async function postGuestLogin(baseUrl) {
  return fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });
}

test('guest registration and email confirmation use Cognito commands with SECRET_HASH', async (context) => {
  const commands = [];
  context.mock.method(cognitoClient, 'send', async (command) => {
    commands.push(command);
    return {};
  });

  await register({
    firstName: 'Guest',
    lastName: 'Example',
    email: credentials.email,
    password: credentials.password,
  });
  await confirmRegistration({ email: credentials.email, code: '123456' });

  const expectedSecretHash = createHmac('sha256', 'test-only-client-secret')
    .update(`${credentials.email}${environment.cognito.clientId}`)
    .digest('base64');
  assert.deepEqual(commands.map((command) => command.constructor.name), [
    'SignUpCommand',
    'ConfirmSignUpCommand',
  ]);
  assert.equal(commands[0].input.Username, credentials.email);
  assert.equal(commands[0].input.SecretHash, expectedSecretHash);
  assert.equal(commands[1].input.SecretHash, expectedSecretHash);
});

test('admin login completes the enabled USER_AUTH password selection and verifies admin claims', async (context) => {
  const commands = [];
  context.mock.method(cognitoClient, 'send', async (command) => {
    commands.push(command);
    if (command.constructor.name === 'InitiateAuthCommand') {
      return {
        ChallengeName: 'SELECT_CHALLENGE',
        AvailableChallenges: ['PASSWORD', 'PASSWORD_SRP'],
        Session: 'test-selection-session',
      };
    }
    if (command.constructor.name === 'RespondToAuthChallengeCommand') {
      return { AuthenticationResult: authResult() };
    }
    throw new Error(`Unexpected Cognito command: ${command.constructor.name}`);
  });
  context.mock.method(accessTokenVerifier, 'verify', async (token) => {
    assert.equal(token, 'test-access-token');
    return { sub: 'admin-sub', 'cognito:groups': ['Admins'] };
  });

  const response = await postAdminLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.match(response.headers.get('set-cookie'), /elara_access=/);
  assert.equal(commands.length, 2);
  assert.equal(commands[0].input.AuthFlow, 'USER_AUTH');
  assert.equal(commands[0].input.AuthParameters.PREFERRED_CHALLENGE, 'PASSWORD');
  assert.equal(commands[1].input.ChallengeName, 'SELECT_CHALLENGE');
  assert.equal(commands[1].input.ChallengeResponses.ANSWER, 'PASSWORD');
  assert.equal(commands[1].input.ChallengeResponses.PASSWORD, credentials.password);

  const expectedSecretHash = createHmac('sha256', 'test-only-client-secret')
    .update(`${credentials.email}${environment.cognito.clientId}`)
    .digest('base64');
  assert.equal(commands[0].input.AuthParameters.SECRET_HASH, expectedSecretHash);
  assert.equal(commands[1].input.ChallengeResponses.SECRET_HASH, expectedSecretHash);
});

test('admin login responds to a direct PASSWORD challenge', async (context) => {
  let responseCommand;
  context.mock.method(cognitoClient, 'send', async (command) => {
    if (command.constructor.name === 'InitiateAuthCommand') {
      return { ChallengeName: 'PASSWORD', Session: 'test-password-session' };
    }
    responseCommand = command;
    return { AuthenticationResult: authResult() };
  });

  const session = await login(credentials);

  assert.equal(session.AccessToken, 'test-access-token');
  assert.equal(responseCommand.input.ChallengeName, 'PASSWORD');
  assert.equal(responseCommand.input.ChallengeResponses.PASSWORD, credentials.password);
});

test('guest login remains functional through the enabled USER_AUTH flow', async (context) => {
  context.mock.method(cognitoClient, 'send', async (command) => {
    if (command.constructor.name === 'InitiateAuthCommand') {
      return { ChallengeName: 'PASSWORD', Session: 'test-guest-password-session' };
    }
    return { AuthenticationResult: authResult() };
  });
  context.mock.method(accessTokenVerifier, 'verify', async () => {
    throw new Error('Guest sign-in should not verify admin claims.');
  });

  const baseUrl = await createApi(context);
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });

  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /elara_access=/);
});

test('guest login accepts an access-token session without a refresh token', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => ({
    AuthenticationResult: { AccessToken: 'test-access-token', ExpiresIn: 3600 },
  }));

  const response = await postGuestLogin(await createApi(context));
  const cookies = response.headers.get('set-cookie');

  assert.equal(response.status, 200);
  assert.match(cookies, /elara_access=test-access-token/);
  assert.match(cookies, /elara_refresh=;/);
  assert.match(cookies, /elara_username=;/);
});

test('unconfirmed guest accounts receive verification guidance', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => {
    const error = new Error('Unconfirmed user');
    error.name = 'UserNotConfirmedException';
    throw error;
  });

  const response = await postGuestLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.error.code, 'ACCOUNT_UNVERIFIED');
  assert.match(body.error.message, /verify your email/i);
});

test('invalid Cognito credentials return 401 without retrying', async (context) => {
  let calls = 0;
  assert.equal(await cognitoClient.config.maxAttempts(), 1);
  context.mock.method(cognitoClient, 'send', async () => {
    calls += 1;
    const error = new Error('Invalid credentials');
    error.name = 'NotAuthorizedException';
    throw error;
  });

  const response = await postGuestLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, 'INVALID_CREDENTIALS');
  assert.equal(calls, 1);
});

test('Cognito throttling returns a specific 429 response', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => {
    const error = new Error('Throttled');
    error.name = 'TooManyRequestsException';
    throw error;
  });

  const response = await postAdminLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 429);
  assert.equal(body.error.code, 'AUTH_THROTTLED');
  assert.match(body.error.message, /wait before trying again/i);
});

test('a Cognito client secret mismatch is reported as server configuration, not bad credentials', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => {
    const error = new Error('Unable to verify secret hash for client');
    error.name = 'NotAuthorizedException';
    throw error;
  });

  const response = await postAdminLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'COGNITO_SECRET_CONFIGURATION');
  assert.doesNotMatch(JSON.stringify(body), /secret hash/i);
});

test('NEW_PASSWORD_REQUIRED returns an actionable challenge without setting session cookies', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => ({
    ChallengeName: 'NEW_PASSWORD_REQUIRED',
    ChallengeParameters: { USER_ID_FOR_SRP: credentials.email },
    Session: 'test-new-password-session',
  }));

  const response = await postAdminLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.error.code, 'NEW_PASSWORD_REQUIRED');
  assert.match(body.error.message, /password/i);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('authenticated non-admin users receive 403 and no session cookies', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => ({
    AuthenticationResult: authResult(),
  }));
  context.mock.method(accessTokenVerifier, 'verify', async () => ({
    sub: 'guest-sub',
    'cognito:groups': ['Guests'],
  }));

  const response = await postAdminLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.error.code, 'ADMIN_REQUIRED');
  assert.equal(response.headers.get('set-cookie'), null);
});

test('missing Cognito configuration is rejected before sending a request', async (context) => {
  let calls = 0;
  const previousClientId = environment.cognito.clientId;
  environment.cognito.clientId = '';
  context.after(() => { environment.cognito.clientId = previousClientId; });
  context.mock.method(cognitoClient, 'send', async () => { calls += 1; });

  await assert.rejects(login(credentials), (error) => (
    error.status === 503 && error.code === 'AUTH_NOT_CONFIGURED'
  ));
  assert.equal(calls, 0);
});

test('an unsupported Cognito sign-in flow is reported as a configuration error', async (context) => {
  let logArguments;
  context.mock.method(console, 'error', (...args) => { logArguments = args; });
  context.mock.method(cognitoClient, 'send', async () => {
    const error = new Error('USER_AUTH flow is not enabled for this client');
    error.name = 'InvalidParameterException';
    throw error;
  });

  const response = await postAdminLogin(await createApi(context));
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'COGNITO_AUTH_CONFIGURATION');
  assert.doesNotMatch(JSON.stringify(body), /not enabled for this client/i);
  assert.doesNotMatch(JSON.stringify(logArguments), /test-only-client-secret|unit-test-password/i);
});

test('a Cognito feature-tier restriction is reported as configuration, not an internal error', async (context) => {
  context.mock.method(cognitoClient, 'send', async () => {
    const error = new Error('Feature unavailable for the current tier');
    error.name = 'FeatureUnavailableInTierException';
    throw error;
  });

  await assert.rejects(login(credentials), (error) => (
    error.status === 503 &&
    error.code === 'COGNITO_AUTH_CONFIGURATION' &&
    error.cause?.name === 'FeatureUnavailableInTierException'
  ));
});

test('refresh and logout use Cognito refresh-token operations', async (context) => {
  const commands = [];
  context.mock.method(cognitoClient, 'send', async (command) => {
    commands.push(command);
    if (command.constructor.name === 'InitiateAuthCommand') {
      return { AuthenticationResult: { AccessToken: 'refreshed-access-token' } };
    }
    return {};
  });

  const session = await refreshSession('test-refresh-token', credentials.email);
  await revokeSession('test-refresh-token');

  assert.equal(session.AccessToken, 'refreshed-access-token');
  assert.equal(commands[0].input.AuthFlow, 'REFRESH_TOKEN_AUTH');
  assert.equal(commands[0].input.AuthParameters.REFRESH_TOKEN, 'test-refresh-token');
  assert.equal(commands[1].constructor.name, 'RevokeTokenCommand');
  assert.equal(commands[1].input.Token, 'test-refresh-token');
  assert.equal(commands[1].input.ClientSecret, 'test-only-client-secret');
});
