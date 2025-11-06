import { builder } from '../builder';
import { getDepartment, getDepartmentList, getUserByDepartment } from '../wecom';
import type { WecomDepartment } from '../types';
import { User } from './user';

export const Department = builder.objectRef<WecomDepartment>('Department');

builder.node(Department, {
  id: {
    resolve: (department) => department.id,
    parse: (id) => Number.parseInt(id, 10),
  },
  authScopes: {
    isAuthenticated: true,
  },
  loadOne: async (id) => await getDepartment(id),
  fields: (t) => ({
    id: t.exposeID('id', { nullable: false }),
    name: t.exposeString('name', { nullable: false }),
    order: t.exposeInt('order', { nullable: false }),
    parentId: t.exposeID('parentid', { nullable: false }),
    users: t.field({
      type: [User],
      resolve: (department) => getUserByDepartment(department.id),
    }),
  }),
});

builder.queryFields((t) => ({
  departments: t.field({
    type: [Department],
    args: {
      id: t.arg.id(),
    },
    authScopes: {
      isAuthenticated: true,
    },
    resolve: async (_root, args) => getDepartmentList(args.id ? Number(args.id) : undefined),
  }),
}));
