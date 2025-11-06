import { builder } from '../builder';

builder.prismaNode('GroupPerson', {
  id: { field: 'id' },
  fields: (t) => ({
    id: t.exposeID('id'),
    name: t.exposeString('name'),
  }),
});
