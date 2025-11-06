import { builder } from '../builder';
import { db } from '../db';
import { getAllGroups, getGroup } from '../wecom';
import pLimit from 'p-limit';

const Group = builder.prismaNode('Group', {
  id: { field: 'id' },
  fields: (t) => ({
    id: t.exposeID('id'),
    name: t.exposeString('name'),
    time: t.expose('time', { type: 'DateTime' }),
    members: t.relation('members'),
    tags: t.relation('tags'),
  }),
});

const PaginatedGroup = builder.simpleObject('PaginatedGroup', {
  fields: (t) => ({
    size: t.int(),
    page: t.int(),
    count: t.int(),
    data: t.field({
      type: [Group],
    }),
  }),
});

builder.mutationFields((t) => ({
  syncGroups: t.field({
    type: 'Boolean',
    resolve: async (root, args, ctx) => {
      const limit = pLimit(5);
      const groups = await getAllGroups();
      // 标记已经删除的群
      await db.group.updateMany({
        where: { chatId: { notIn: groups.map((x) => x.chat_id) } },
        data: { status: 0 },
      });
      // TODO: 如果群很多，可能很耗时，未来可以考虑改成异步
      await Promise.all(
        groups.map(({ chat_id }) => {
          return limit(async () => {
            const group = await getGroup(chat_id);
            const info = {
              name: group.name,
              owner: group.owner,
              time: new Date(group.create_time * 1000),
            };
            const groupDoc = await db.group.upsert({
              where: {
                chatId: group.chat_id,
              },
              update: info,
              create: {
                ...info,
                chatId: group.chat_id,
              },
            });

            await Promise.all(
              group.member_list.map(async (member) => {
                let personId: number | undefined;
                if (member.type === 2) {
                  const personDoc = await db.groupPerson.upsert({
                    where: {
                      userId: member.userid,
                    },
                    update: {
                      name: member.name,
                    },
                    create: {
                      userId: member.userid,
                      name: member.name,
                    },
                  });
                  personId = personDoc.id;
                }
                const memberData = {
                  groupId: groupDoc.id,
                  personId,
                  type: member.type,
                  userId: member.userid,
                  joinScene: member.join_scene,
                  joinTime: new Date(member.join_time * 1000),
                  groupNickname: member.group_nickname,
                };
                await db.groupMember.upsert({
                  where: {
                    groupId_userId: {
                      groupId: groupDoc.id,
                      userId: member.userid,
                    },
                  },
                  update: memberData,
                  create: memberData,
                });
              }),
            );
          });
        }),
      );
      return true;
    },
  }),

  setGroupTags: t.field({
    type: Group,
    args: {
      id: t.arg.id({ required: true }),
      tagIds: t.arg.idList({ required: true }),
    },
    resolve: async (_root, args) => {
      const group = await db.group.update({
        where: { id: Number(args.id) },
        data: {
          tags: {
            set: [],
            connect: args.tagIds.map((tagId) => ({ id: Number(tagId) })),
          },
        },
      });
      return group;
    },
  }),
}));

builder.queryFields((t) => ({
  groups: t.field({
    type: PaginatedGroup,
    args: {
      size: t.arg.int({ defaultValue: 20, required: true }),
      page: t.arg.int({ defaultValue: 1, required: true }),
      owners: t.arg.idList(),
      tags: t.arg.idList(),
    },
    resolve: async (_root, args) => {
      const count = await db.group.count({
        where: {
          AND: [
            args.owners?.length
              ? {
                  owner: {
                    in: args.owners.map((id) => String(id)),
                  },
                }
              : {},
            args.tags?.length
              ? {
                  tags: {
                    some: {
                      id: {
                        in: args.tags.map((id) => Number(id)),
                      },
                    },
                  },
                }
              : {},
          ],
        },
      });
      const data = await db.group.findMany({
        where: {
          AND: [
            args.owners?.length
              ? {
                  owner: {
                    in: args.owners.map((id) => String(id)),
                  },
                }
              : {},
            args.tags?.length
              ? {
                  tags: {
                    some: {
                      id: {
                        in: args.tags.map((id) => Number(id)),
                      },
                    },
                  },
                }
              : {},
          ],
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
  groupsConnection: t.prismaConnection({
    type: Group,
    cursor: 'id',
    resolve: (query) =>
      db.group.findMany({
        ...query,
      }),
  }),
}));
