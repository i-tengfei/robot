import { schema } from './schema';
import { createContext } from './context';
import { yoga } from '@elysiajs/graphql-yoga';

export default yoga({
  schema,
  context: ({ request }) => createContext(request),
  maskedErrors: {
    maskError(error, message, isDev) {
      return error as Error;
    },
  },
});
