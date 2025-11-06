import { builder } from '../builder';
import { db } from '../db';
import { online, updateInfo } from '../robot';
import { getUser } from '../wecom';
import { User } from './user';

export enum ModelType {
  Hangxiaoxiao = 'hangxiaoxiao',
}

builder.enumType(ModelType, {
  name: 'ModelType',
});

export const Robot = builder.prismaNode('Robot', {
  id: { field: 'id' },
  fields: (t) => ({
    id: t.exposeID('id'),
    token: t.exposeString('token'),
    welcomeMessage: t.exposeString('welcomeMessage'),
    realUserSensitiveWords: t.exposeString('realUserSensitiveWords'),
    userId: t.exposeString('userId'),
    model: t.exposeString('model'),
    createdAt: t.expose('createdAt', { type: 'DateTime' }),
    user: t.field({
      type: User,
      resolve: (robot) => getUser(robot.userId),
    }),
    online: t.field({
      type: 'Boolean',
      resolve: async (robot) => {
        const data = await online(robot.token);
        return data.data === true;
      },
    }),
  }),
});

const PaginatedRobot = builder.simpleObject('PaginatedRobot', {
  fields: (t) => ({
    size: t.int(),
    page: t.int(),
    count: t.int(),
    data: t.field({
      type: [Robot],
    }),
  }),
});

builder.queryFields((t) => ({
  robots: t.field({
    type: PaginatedRobot,
    args: {
      size: t.arg.int({ defaultValue: 20, required: true }),
      page: t.arg.int({ defaultValue: 1, required: true }),
    },
    resolve: async (_root, args) => {
      const count = await db.robot.count();
      const data = await db.robot.findMany({
        skip: args.size * (args.page - 1),
        take: args.size,
      });
      return {
        size: args.size,
        page: args.page,
        count,
        data,
      };
    },
  }),
}));

builder.mutationFields((t) => ({
  updateRobot: t.field({
    type: Robot,
    args: {
      user: t.arg.string({ required: true }),
      token: t.arg.string({ required: true }),
      model: t.arg.string({ required: true }),
      welcomeMessage: t.arg.string(),
      realUserSensitiveWords: t.arg.string(),
    },
    resolve: async (_root, args) => {
      const info = {
        model: args.model,
        token: args.token,
        welcomeMessage: args.welcomeMessage,
        realUserSensitiveWords: args.realUserSensitiveWords,
      };

      await online(args.token);
      await updateInfo(args.token);

      const robot = await db.robot.upsert({
        where: { userId: args.user },
        update: info,
        create: {
          userId: args.user,
          ...info,
        },
      });
      return robot;
    },
  }),
}));
