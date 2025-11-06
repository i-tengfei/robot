import jwt from 'jsonwebtoken';
import type { WecomUser } from './types';
import { getUser } from './wecom';

export interface Context {
  user?: WecomUser;
}

export const createContext = async (request: Request) => {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.replace('Bearer ', '');
  if (!token) {
    return {};
  }
  try {
    const { sub } = jwt.verify(token, process.env.JWT_SECRET || '');
    const user = await getUser(sub as string);
    return { user };
  } catch (err) {
    return {};
  }
};
