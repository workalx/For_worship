import { describe, expect, test } from 'vitest';
import { parseShared } from '../library/shareTarget';
import { findSongSelectPayload, songSelectPayloadFromShared } from './shareImport';

describe('findSongSelectPayload', () => {
  test('знаходить payload у тексті з маркером', () => {
    expect(findSongSelectPayload('for-worship:songselect=zAbC-_9')).toBe('zAbC-_9');
  });
  test('маркер серед іншого тексту (Android дописав адресу)', () => {
    expect(findSongSelectPayload('Amazing Grace\nfor-worship:songselect=rQUJD\nhttps://songselect.ccli.com/x')).toBe('rQUJD');
  });
  test.each([[''], [null], ['Em C\nСвята любов'], ['for-worship:songselect='], ['for-worship:songselect=x123']])(
    'без коректного маркера %j → null', (t) => expect(findSongSelectPayload(t)).toBeNull());
});

describe('songSelectPayloadFromShared', () => {
  test('текст', () => {
    expect(songSelectPayloadFromShared({ kind: 'text', text: 'for-worship:songselect=zAA' })).toBe('zAA');
  });
  test('посилання', () => {
    expect(songSelectPayloadFromShared({ kind: 'url', url: 'for-worship:songselect=zAA' })).toBe('zAA');
  });
  test('звичайний текст пісні → null', () => {
    expect(songSelectPayloadFromShared({ kind: 'text', text: 'Em C\nСвята любов' })).toBeNull();
    expect(songSelectPayloadFromShared(null)).toBeNull();
  });
  test('маркер переживає розбір параметрів share_target', () => {
    const shared = parseShared('?text=' + encodeURIComponent('for-worship:songselect=zAA'));
    expect(songSelectPayloadFromShared(shared)).toBe('zAA');
  });
});
