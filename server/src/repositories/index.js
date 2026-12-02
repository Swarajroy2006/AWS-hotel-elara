import { environment } from '../config/environment.js';
import { DynamoRepository } from './dynamodb-repository.js';
import { MemoryRepository } from './memory-repository.js';
import { AppError } from '../utils/app-error.js';

export function createRepository(options = {}) {
  if (environment.dataStore === 'memory') {
    if (environment.nodeEnv === 'production') {
      throw new Error('The in-memory data store cannot be used in production.');
    }
    return new MemoryRepository(options);
  }
  if (environment.dataStore === 'dynamodb') {
    if (!environment.aws.region || !environment.dynamodb.tableName) {
      throw new Error('DATA_STORE=dynamodb requires AWS_REGION and DYNAMODB_TABLE_NAME.');
    }
    return new DynamoRepository();
  }
  throw new Error('DATA_STORE must be either "memory" or "dynamodb".');
}

export function assertRoomExists(room) {
  if (!room) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  return room;
}
