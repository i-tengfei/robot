import { builder } from '../builder';
import { db } from '../db';

export const Tag = builder.prismaNode('Tag', {
  id: { field: 'id' },
  fields: (t) => ({
    id: t.exposeID('id'),
    name: t.exposeString('name'),
    isGroup: t.exposeBoolean('isGroup'),
    createdAt: t.expose('createdAt', { type: 'DateTime' }),
  }),
});

const PaginatedTag = builder.simpleObject('PaginatedTag', {
  fields: (t) => ({
    size: t.int(),
    page: t.int(),
    count: t.int(),
    data: t.field({
      type: [Tag],
    }),
  }),
});

builder.queryFields((t) => ({
  tags: t.field({
    type: PaginatedTag,
    args: {
      size: t.arg.int({ defaultValue: 20, required: true }),
      page: t.arg.int({ defaultValue: 1, required: true }),
      name: t.arg.string(),
      isGroup: t.arg.boolean(),
    },
    resolve: async (_root, args) => {
      const count = await db.tag.count({
        where: {
          name: args.name ? { contains: args.name } : undefined,
          isGroup: args.isGroup ?? undefined,
        },
      });
      const data = await db.tag.findMany({
        where: {
          name: args.name ? { contains: args.name } : undefined,
          isGroup: args.isGroup ?? undefined,
        },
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
  tagsConnection: t.prismaConnection({
    type: Tag,
    cursor: 'id',
    resolve: (query) =>
      db.tag.findMany({
        ...query,
      }),
  }),
}));

builder.mutationFields((t) => ({
  createTag: t.field({
    type: Tag,
    args: {
      name: t.arg.string({ required: true }),
      isGroup: t.arg.boolean({ required: true }),
    },
    resolve: async (_root, args) => {
      const tag = await db.tag.create({
        data: {
          name: args.name,
          isGroup: args.isGroup,
        },
      });
      return tag;
    },
  }),
  updateTag: t.field({
    type: Tag,
    args: {
      id: t.arg.id({ required: true }),
      name: t.arg.string({ required: true }),
    },
    resolve: async (_root, args) => {
      const tag = await db.tag.update({
        where: { id: Number(args.id) },
        data: {
          name: args.name,
        },
      });
      return tag;
    },
  }),
  deleteTag: t.field({
    type: 'ID',
    args: {
      id: t.arg.id({ required: true }),
    },
    resolve: async (_root, args) => {
      const tag = await db.tag.delete({
        where: { id: Number(args.id) },
      });
      return tag.id;
    },
  }),
}));
