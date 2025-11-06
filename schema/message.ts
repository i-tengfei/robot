import { builder } from '../builder';
import { db } from '../db';
import { sendImageMessage, sendTextMessage } from '../robot';
import { getUser } from '../wecom';
import { User } from './user';

const Message = builder.prismaNode('Message', {
  id: { field: 'id' },
  fields: (t) => ({
    id: t.exposeID('id'),
    content: t.field({
      type: 'JSON',
      resolve: (message) => JSON.parse(message.content),
    }),
    createdAt: t.expose('createdAt', { type: 'DateTime' }),
    createdBy: t.field({
      type: User,
      resolve: async (message) => {
        return getUser(message.createdBy);
      },
    }),
    persons: t.relation('persons'),
    groups: t.relation('groups'),
  }),
});

const PaginatedMessage = builder.simpleObject('PaginatedMessage', {
  fields: (t) => ({
    size: t.int(),
    page: t.int(),
    count: t.int(),
    data: t.field({
      type: [Message],
    }),
  }),
});

builder.queryFields((t) => ({
  messages: t.field({
    type: PaginatedMessage,
    args: {
      size: t.arg.int({ defaultValue: 20, required: true }),
      page: t.arg.int({ defaultValue: 1, required: true }),
    },
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async (_root, args) => {
      const count = await db.message.count();
      const data = await db.message.findMany({
        skip: (args.page - 1) * args.size,
        take: args.size,
        orderBy: {
          createdAt: 'desc',
        },
      });
      return {
        size: args.size,
        page: args.page,
        count,
        data,
      };
    },
  }),
  message: t.field({
    type: Message,
    nullable: true,
    args: {
      id: t.arg.id({ required: true }),
    },
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async (_root, args) => {
      const message = await db.message.findUnique({
        where: { id: Number(args.id) },
      });
      return message;
    },
  }),
}));

builder.mutationFields((t) => ({
  createMessage: t.field({
    type: Message,
    args: {
      content: t.arg({
        type: 'JSON',
        required: true,
      }),
      persons: t.arg.idList(),
      groups: t.arg.idList(),
    },
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async (_root, args, ctx) => {
      if (!ctx.user) {
        throw new Error('Unauthorized');
      }

      const persons = await db.person.findMany({
        where: {
          id: {
            in: args.persons?.map((id) => Number(id)) || [],
          },
        },
      });

      const groups = await db.group.findMany({
        where: {
          id: {
            in: args.groups?.map((id) => Number(id)) || [],
          },
        },
        include: {
          members: true,
        },
      });

      const robots = await db.robot.findMany();

      await Promise.all(
        groups.map(async (group) => {
          const robot = robots.find((robot) =>
            group.members.some((member) => member.userId === robot.userId),
          );
          if (!robot) return;
          await Promise.all(
            args.content.map(async (item: any) => {
              switch (item.type) {
                case 'TEXT':
                  await sendTextMessage(robot.token, group.name, item.content);
                  break;
                case 'IMAGE':
                  await sendImageMessage(robot.token, group.name, item.content);
                  break;
                default:
                  break;
              }
            }),
          );
        }),
      );

      await Promise.all(
        persons.map(async (person) => {
          if (!person.userId) return;
          const robot = await db.robot.findUnique({
            where: { userId: person.userId },
          });
          if (!robot) return;

          await Promise.all(
            args.content.map(async (item: any) => {
              switch (item.type) {
                case 'TEXT':
                  await sendTextMessage(robot.token, person.name, item.content);
                  break;
                case 'IMAGE':
                  await sendImageMessage(robot.token, person.name, item.content);
                  break;
                default:
                  break;
              }
            }),
          );
        }),
      );

      const message = await db.message.create({
        data: {
          content: JSON.stringify(args.content),
          createdBy: ctx.user.userid,
          persons: args.persons?.length
            ? {
                connect: args.persons.map((id) => ({ id: Number(id) })),
              }
            : undefined,
          groups: args.groups?.length
            ? {
                connect: args.groups.map((id) => ({ id: Number(id) })),
              }
            : undefined,
        },
      });

      return message;
    },
  }),
  deleteMessage: t.field({
    type: 'ID',
    args: {
      id: t.arg.id({ required: true }),
    },
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async (_root, args) => {
      await db.message.delete({
        where: { id: Number(args.id) },
      });
      return args.id;
    },
  }),
}));
