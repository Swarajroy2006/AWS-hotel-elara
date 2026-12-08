import test from 'node:test';
import assert from 'node:assert/strict';
import { NodeSha256 } from '../src/chatbot/services/lex-runtime.js';

test('SigV4 hash helper uses HMAC-SHA256 when given a key', async () => {
  const hash = new NodeSha256('key');
  hash.update('The quick brown fox jumps over the lazy dog');

  assert.equal(
    Buffer.from(await hash.digest()).toString('hex'),
    'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8'
  );
});

test('SigV4 hash helper uses SHA-256 without a key', async () => {
  const hash = new NodeSha256();
  hash.update('The quick brown fox jumps over the lazy dog');

  assert.equal(
    Buffer.from(await hash.digest()).toString('hex'),
    'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592'
  );
});
