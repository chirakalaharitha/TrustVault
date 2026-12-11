import { describe, expect, it } from 'vitest';
import { normalizeMongoUri } from '../src/config/env.js';

describe('normalizeMongoUri', () => {
  it('encodes unescaped @ inside the password while preserving the @ host separator', () => {
    const raw = 'mongodb+srv://demo_user:abc@xyz@cluster0.example.mongodb.net/trustvault?retryWrites=true';
    expect(normalizeMongoUri(raw)).toBe(
      'mongodb+srv://demo_user:abc%40xyz@cluster0.example.mongodb.net/trustvault?retryWrites=true'
    );
  });

  it('leaves already percent-encoded passwords and standard URIs unchanged', () => {
    const encoded = 'mongodb+srv://demo_user:abc%40xyz@cluster0.example.mongodb.net/trustvault';
    expect(normalizeMongoUri(encoded)).toBe(encoded);

    const standard = '  "mongodb+srv://demo_user:plainpass@cluster0.example.mongodb.net/"  ';
    expect(normalizeMongoUri(standard)).toBe(
      'mongodb+srv://demo_user:plainpass@cluster0.example.mongodb.net/'
    );
  });
});
