import { hashPassword } from './passwords.js';

const hash = await hashPassword('12345678');

console.log(hash);