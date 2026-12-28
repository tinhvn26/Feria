import { randomInt } from 'node:crypto';

const CHARACTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function randomReadableCode(length: number): string {
  return Array.from(
    { length },
    () => CHARACTERS[randomInt(CHARACTERS.length)],
  ).join('');
}
