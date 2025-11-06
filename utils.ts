import { createHash } from 'crypto';

export const sha1 = (text: string) => createHash('sha1').update(text).digest('hex');
