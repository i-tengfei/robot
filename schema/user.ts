import { builder } from '../builder';
import { getDepartmentList, getUser, getUserByDepartment } from '../wecom';
import type { WecomUser } from '../types';
import { Robot } from './robot';
import { db } from '../db';
import { uniqBy } from 'lodash';

export const User = builder.objectRef<WecomUser>('User');

builder.node(User, {
  id: {
    resolve: (user) => user.userid,
  },
  authScopes: {
    isAuthenticated: true,
  },
  loadOne: async (id) => await getUser(id),
  fields: (t) => ({
    id: t.exposeID('userid'),
    name: t.exposeString('name'),
    mainDepartment: t.exposeID('main_department'),
    robot: t.field({
      type: Robot,
      resolve: async (user) => {
        const robot = await db.robot.findUnique({
          where: { userId: user.userid },
        });
        return robot;
      },
    }),
  }),
});

builder.queryFields((t) => ({
  users: t.field({
    type: [User],
    args: {
      department: t.arg.id({ required: true }),
    },
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async (_root, args) => getUserByDepartment(Number(args.department)),
  }),
  allUsers: t.field({
    type: [User],
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async () => {
      const departments = await getDepartmentList();
      const allUsers = await Promise.all(departments.map((item) => getUserByDepartment(item.id)));
      return uniqBy(
        allUsers.flatMap((item) => item),
        'userid',
      );
    },
  }),
}));
