import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

function list(value, fallback = []) {
  return value
    ? value.split(',').map((item) => item.trim()).filter(Boolean)
    : fallback;
}

export const environment = Object.freeze({
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  clientOrigins: list(process.env.CLIENT_ORIGINS || process.env.CLIENT_URL, [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]),
  aws: {
    region: process.env.AWS_REGION || '',
  },
  dataStore: process.env.DATA_STORE || (nodeEnv === 'production' ? 'dynamodb' : 'memory'),
  dynamodb: {
    tableName: process.env.DYNAMODB_TABLE_NAME || '',
    roomsIndex: process.env.DYNAMODB_ROOMS_INDEX || 'GSI1',
    guestBookingsIndex: process.env.DYNAMODB_GUEST_BOOKINGS_INDEX || 'GSI1',
    adminBookingsIndex: process.env.DYNAMODB_ADMIN_BOOKINGS_INDEX || 'GSI2',
  },
  cognito: {
    userPoolId: process.env.COGNITO_USER_POOL_ID || '',
    clientId: process.env.COGNITO_APP_CLIENT_ID || '',
    clientSecret: process.env.COGNITO_APP_CLIENT_SECRET || '',
    adminGroup: process.env.COGNITO_ADMIN_GROUP || 'Admins',
  },
  s3: {
    bucketName: process.env.S3_BUCKET_NAME || '',
    uploadMaxBytes: Number(process.env.S3_UPLOAD_MAX_BYTES || 5242880),
  },
});

export default environment;
