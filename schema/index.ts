import { extname, join } from 'path';
import { v4 as uuid } from 'uuid';
import { builder } from '../builder';
import jwt from 'jsonwebtoken';
import { getUserInfo } from '../wecom';

import { Auth } from './auth';
import './department';
import './user';
import './wecom';
import './person';
import './group';
import './group-member';
import './group-person';
import './robot';
import './tag';
import './message';

builder.queryType({});

builder.mutationType({
  fields: (t) => ({
    auth: t.field({
      type: Auth,
      args: {
        code: t.arg.string({ required: true }),
      },
      async resolve(_root, args, context) {
        const user = await getUserInfo(args.code);
        const token = jwt.sign({ sub: user.userid }, process.env.JWT_SECRET || '', {
          expiresIn: '7d',
        });
        context.user = user;
        return { user, token };
      },
    }),
    upload: t.field({
      type: 'String',
      args: {
        file: t.arg({
          type: 'File',
          required: true,
        }),
      },
      async resolve(_root, args, ctx) {
        const name = `${uuid()}${extname(args.file.name)}`;
        Bun.write(Bun.file(join(__dirname, '../uploads', name)), args.file);
        return `https://www.creatorsdaily.com/uploads/${name}`;
      },
    }),
  }),
});

export const schema = builder.toSchema();
