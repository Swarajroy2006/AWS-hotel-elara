import dotenv from 'dotenv';

dotenv.config();

/**
 * Centralized environment configuration placeholder.
 */
export const environment = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  aws: {
    region: process.env.AWS_REGION || '',
  },
  dynamodb: {
    tablePrefix: process.env.DYNAMODB_TABLE_PREFIX || 'hotel-elara-',
  },
};

export default environment;
