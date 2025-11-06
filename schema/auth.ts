import { builder } from '../builder';
import { User } from './user';

export const Auth = builder.simpleObject('Auth', {
  fields: (t) => ({
    user: t.field({ type: User }),
    token: t.string(),
  }),
});

builder.queryFields((t) => ({
  me: t.field({
    type: User,
    nullable: true,
    resolve: async (_root, _args, ctx) => {
      return ctx.user || null;
    },
  }),
}));
