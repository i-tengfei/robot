import { builder } from '../builder';
import { db } from '../db';
import { getAllExternalContacts, getUser } from '../wecom';
import { User } from './user';

export enum Gender {
  Unknown = 0,
  Male = 1,
  Female = 2,
}

export enum PersonType {
  Wechat = 1,
  Wecom = 2,
}

builder.enumType(PersonType, {
  name: 'PersonType',
});

builder.enumType(Gender, {
  name: 'Gender',
});

const Person = builder.prismaNode('Person', {
  id: { field: 'id' },
  fields: (t) => ({
    id: t.exposeID('id'),
    externalId: t.exposeString('externalId'),
    name: t.exposeString('name'),
    gender: t.field({
      type: Gender,
      resolve: (person) => person.gender,
    }),
    type: t.field({
      type: PersonType,
      resolve: (person) => person.type,
    }),
    avatar: t.exposeString('avatar'),
    user: t.field({
      type: User,
      resolve: async (person) => {
        if (!person.userId) {
          return null;
        }
        return getUser(person.userId);
      },
    }),
    tags: t.relation('tags'),
  }),
});

const PaginatedPerson = builder.simpleObject('PaginatedPerson', {
  fields: (t) => ({
    size: t.int(),
    page: t.int(),
    count: t.int(),
    data: t.field({
      type: [Person],
    }),
  }),
});

builder.mutationFields((t) => ({
  syncPersons: t.field({
    type: 'Boolean',
    resolve: async (root, args, ctx) => {
      const contacts = await getAllExternalContacts();
      console.log(contacts);
      const ids = contacts.map((x) => x.external_contact.external_userid);
      await db.$transaction([
        ...contacts.map((contact) => {
          const info = {
            name: contact.external_contact.name,
            avatar: contact.external_contact.avatar,
            type: contact.external_contact.type,
            gender: contact.external_contact.gender,
            addWay: contact.follow_info.add_way,
            userId: contact.follow_info.userid,
            remark: contact.follow_info.remark,
            description: contact.follow_info.description,
            time: new Date(contact.follow_info.createtime * 1000),
          };
          return db.person.upsert({
            where: { externalId: contact.external_contact.external_userid },
            update: info,
            create: {
              ...info,
              externalId: contact.external_contact.external_userid,
            },
          });
        }),
        db.person.updateMany({
          where: { externalId: { notIn: ids } },
          data: { status: 0 },
        }),
      ]);
      return true;
    },
  }),

  setPersonTags: t.field({
    type: Person,
    args: {
      id: t.arg.id({ required: true }),
      tagIds: t.arg.idList({ required: true }),
    },
    resolve: async (_root, args) => {
      const person = await db.person.update({
        where: { id: Number(args.id) },
        data: {
          tags: {
            set: [],
            connect: args.tagIds.map((tagId) => ({ id: Number(tagId) })),
          },
        },
      });
      return person;
    },
  }),
}));

builder.queryFields((t) => ({
  persons: t.field({
    type: PaginatedPerson,
    args: {
      size: t.arg.int({ defaultValue: 20, required: true }),
      page: t.arg.int({ defaultValue: 1, required: true }),
      users: t.arg.idList(),
      tags: t.arg.idList(),
    },
    resolve: async (_root, args) => {
      const count = await db.person.count({
        where: {
          AND: [
            args.users?.length
              ? {
                  userId: {
                    in: args.users.map((id) => String(id)),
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
      const data = await db.person.findMany({
        where: {
          AND: [
            args.users?.length
              ? {
                  userId: {
                    in: args.users.map((id) => String(id)),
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
  personsConnection: t.prismaConnection({
    type: Person,
    cursor: 'id',
    resolve: (query) =>
      db.person.findMany({
        ...query,
      }),
  }),
}));
