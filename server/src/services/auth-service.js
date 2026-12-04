import { createHmac } from 'node:crypto';
import {
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  GetUserCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  RevokeTokenCommand,
  SignUpCommand,
  UpdateUserAttributesCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { cognitoClient } from '../config/aws.config.js';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

function requireCognito() {
  if (!environment.cognito.userPoolId || !environment.cognito.clientId) {
    throw new AppError(503, 'Authentication is not configured for this deployment.', 'AUTH_NOT_CONFIGURED');
  }
}

function secretHash(username) {
  if (!environment.cognito.clientSecret) return undefined;
  return createHmac('sha256', environment.cognito.clientSecret)
    .update(`${username}${environment.cognito.clientId}`)
    .digest('base64');
}

function authParameters(username, extras = {}) {
  return {
    USERNAME: username,
    ...extras,
    ...(environment.cognito.clientSecret ? { SECRET_HASH: secretHash(username) } : {}),
  };
}

function authConfigurationError(error) {
  const message = error?.message || '';
  if (error?.name === 'FeatureUnavailableInTierException') {
    const appError = new AppError(
      503,
      'Cognito does not support this sign-in flow with the current user-pool feature tier. Check the Cognito feature plan.',
      'COGNITO_AUTH_CONFIGURATION'
    );
    appError.cause = error;
    return appError;
  }

  if (
    error?.name === 'InvalidParameterException' &&
    /auth(?:entication)? flow|flow.*not enabled|not enabled.*flow/i.test(message)
  ) {
    const appError = new AppError(
      503,
      'Cognito rejected the configured sign-in flow. Check the app client authentication settings.',
      'COGNITO_AUTH_CONFIGURATION'
    );
    appError.cause = error;
    return appError;
  }

  if (
    ['NotAuthorizedException', 'SecretHashDoesNotMatchException'].includes(error?.name) &&
    /secret hash|client secret/i.test(message)
  ) {
    const appError = new AppError(
      503,
      'Cognito rejected the server app-client secret configuration.',
      'COGNITO_SECRET_CONFIGURATION'
    );
    appError.cause = error;
    return appError;
  }

  return error;
}

function challengeError(challengeName) {
  if (challengeName === 'NEW_PASSWORD_REQUIRED') {
    return new AppError(
      409,
      'This account must change its password before signing in. Use Forgot password or contact an administrator.',
      'NEW_PASSWORD_REQUIRED'
    );
  }

  return new AppError(
    403,
    'This account requires an additional sign-in challenge that this application does not support.',
    'AUTH_CHALLENGE'
  );
}

async function respondToPasswordChallenge(username, password, challenge) {
  if (!challenge.Session) {
    throw new AppError(502, 'Cognito returned an incomplete sign-in challenge.', 'AUTH_CHALLENGE_INVALID');
  }

  if (challenge.ChallengeName === 'SELECT_CHALLENGE') {
    if (
      Array.isArray(challenge.AvailableChallenges) &&
      !challenge.AvailableChallenges.includes('PASSWORD')
    ) {
      throw challengeError(challenge.ChallengeName);
    }

    return cognitoClient.send(
      new RespondToAuthChallengeCommand({
        ClientId: environment.cognito.clientId,
        ChallengeName: 'SELECT_CHALLENGE',
        Session: challenge.Session,
        ChallengeResponses: authParameters(username, {
          ANSWER: 'PASSWORD',
          PASSWORD: password,
        }),
      })
    );
  }

  if (challenge.ChallengeName === 'PASSWORD') {
    return cognitoClient.send(
      new RespondToAuthChallengeCommand({
        ClientId: environment.cognito.clientId,
        ChallengeName: 'PASSWORD',
        Session: challenge.Session,
        ChallengeResponses: authParameters(username, { PASSWORD: password }),
      })
    );
  }

  throw challengeError(challenge.ChallengeName);
}

async function completePasswordSignIn(username, password, initialResult) {
  let result = initialResult;
  if (!result.AuthenticationResult && result.ChallengeName === 'SELECT_CHALLENGE') {
    result = await respondToPasswordChallenge(username, password, result);
  }
  if (!result.AuthenticationResult && result.ChallengeName === 'PASSWORD') {
    result = await respondToPasswordChallenge(username, password, result);
  }
  if (!result.AuthenticationResult) throw challengeError(result.ChallengeName);
  return result.AuthenticationResult;
}

export function getAccessToken(request) {
  return request.accessToken || request.cookies?.elara_access || null;
}

export async function register({ firstName, lastName, email, password }) {
  requireCognito();
  await cognitoClient.send(
    new SignUpCommand({
      ClientId: environment.cognito.clientId,
      Username: email,
      Password: password,
      SecretHash: secretHash(email),
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'given_name', Value: firstName },
        { Name: 'family_name', Value: lastName },
      ],
    })
  );
  return { message: 'Check your email for the verification code to finish creating your account.' };
}

export async function confirmRegistration({ email, code }) {
  requireCognito();
  await cognitoClient.send(
    new ConfirmSignUpCommand({
      ClientId: environment.cognito.clientId,
      Username: email,
      ConfirmationCode: code,
      SecretHash: secretHash(email),
    })
  );
  return { message: 'Your account is verified. You can now sign in.' };
}

export async function login({ email, password }) {
  requireCognito();
  try {
    const result = await cognitoClient.send(
      new InitiateAuthCommand({
        AuthFlow: 'USER_AUTH',
        ClientId: environment.cognito.clientId,
        AuthParameters: authParameters(email, { PREFERRED_CHALLENGE: 'PASSWORD' }),
      })
    );
    const session = await completePasswordSignIn(email, password, result);
    if (!session?.AccessToken) {
      throw new AppError(502, 'Cognito returned an incomplete sign-in session.', 'AUTH_SESSION_INVALID');
    }
    return { ...session, username: email };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw authConfigurationError(error);
  }
}

export async function refreshSession(refreshToken, username) {
  requireCognito();
  if (!refreshToken || !username) {
    throw new AppError(401, 'Your session has expired. Sign in again.', 'SESSION_EXPIRED');
  }
  const result = await cognitoClient.send(
    new InitiateAuthCommand({
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: environment.cognito.clientId,
      AuthParameters: authParameters(username, { REFRESH_TOKEN: refreshToken }),
    })
  );
  if (!result.AuthenticationResult?.AccessToken) {
    throw new AppError(401, 'Your session has expired. Sign in again.', 'SESSION_EXPIRED');
  }
  return result.AuthenticationResult;
}

export async function revokeSession(refreshToken) {
  if (!refreshToken) return;
  requireCognito();
  await cognitoClient.send(
    new RevokeTokenCommand({
      ClientId: environment.cognito.clientId,
      ClientSecret: environment.cognito.clientSecret || undefined,
      Token: refreshToken,
    })
  );
}

export async function getProfile(accessToken) {
  const result = await cognitoClient.send(new GetUserCommand({ AccessToken: accessToken }));
  const attributes = Object.fromEntries((result.UserAttributes || []).map(({ Name, Value }) => [Name, Value]));
  return {
    sub: attributes.sub,
    email: attributes.email,
    firstName: attributes.given_name || '',
    lastName: attributes.family_name || '',
    phoneNumber: attributes.phone_number || '',
  };
}

export async function updateProfile(accessToken, fields) {
  const attributes = [];
  if (fields.firstName !== undefined) attributes.push({ Name: 'given_name', Value: fields.firstName });
  if (fields.lastName !== undefined) attributes.push({ Name: 'family_name', Value: fields.lastName });
  if (fields.phoneNumber !== undefined) attributes.push({ Name: 'phone_number', Value: fields.phoneNumber });
  if (attributes.length === 0) throw new AppError(400, 'Provide at least one profile field to update.', 'EMPTY_UPDATE');
  await cognitoClient.send(new UpdateUserAttributesCommand({ AccessToken: accessToken, UserAttributes: attributes }));
  return getProfile(accessToken);
}

export async function startPasswordReset(email) {
  requireCognito();
  try {
    await cognitoClient.send(
      new ForgotPasswordCommand({
        ClientId: environment.cognito.clientId,
        Username: email,
        SecretHash: secretHash(email),
      })
    );
  } catch (error) {
    if (error.name !== 'UserNotFoundException') throw error;
  }
  return { message: 'If this account exists, a verification code has been sent.' };
}

export async function finishPasswordReset({ email, code, newPassword }) {
  requireCognito();
  await cognitoClient.send(
    new ConfirmForgotPasswordCommand({
      ClientId: environment.cognito.clientId,
      Username: email,
      ConfirmationCode: code,
      Password: newPassword,
      SecretHash: secretHash(email),
    })
  );
  return { message: 'Password updated. You can now sign in.' };
}
