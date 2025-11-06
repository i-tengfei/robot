import { builder } from '../builder';
import { getUser } from '../wecom';
import { User } from './user';

builder.prismaNode('GroupMember', {
  id: { field: 'groupId_userId' },
  fields: (t) => ({
    nickname: t.exposeString('groupNickname', { nullable: true }),
    joinTime: t.expose('joinTime', { type: 'DateTime' }),
    type: t.exposeInt('type'),
    person: t.relation('person', { nullable: true }),
    user: t.field({
      type: User,
      nullable: true,
      resolve: async (member) => {
        if (member.type !== 1) {
          return null;
        }
        return getUser(member.userId);
      },
    }),
  }),
});
