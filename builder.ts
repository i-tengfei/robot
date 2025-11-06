import SchemaBuilder from '@pothos/core';
import PrismaPlugin from '@pothos/plugin-prisma';
import RelayPlugin from '@pothos/plugin-relay';
import SimpleObjectsPlugin from '@pothos/plugin-simple-objects';
import ScopeAuthPlugin from '@pothos/plugin-scope-auth';
import ErrorsPlugin from '@pothos/plugin-errors';
import { DateResolver, DateTimeResolver, JSONObjectResolver, JSONResolver } from 'graphql-scalars';
import type PrismaTypes from './prisma/generated';
import { db } from './db';
import type { Context } from './context';

export const builder = new SchemaBuilder<{
  PrismaTypes: PrismaTypes;
  Context: Context;
  AuthScopes: {
    isAuthenticated: boolean;
  };
  Scalars: {
    Date: {
      Input: Date;
      Output: Date;
    };
    DateTime: {
      Input: Date;
      Output: Date;
    };
    JSON: {
      Input: any;
      Output: any;
    };
    JSONObject: {
      Input: any;
      Output: any;
    };
    File: { Input: File; Output: never };
  };
}>({
  plugins: [ErrorsPlugin, PrismaPlugin, RelayPlugin, SimpleObjectsPlugin, ScopeAuthPlugin],
  errors: {
    defaultTypes: [],
    // onResolvedError: (error) => console.error('Handled error:', error),
  },
  relay: {
    idFieldName: 'gid',
  },
  prisma: {
    client: db,
  },
  scopeAuth: {
    authScopes: async (context) => ({
      isAuthenticated: !!context.user,
      // isAdmin: (context.viewer?.roles?.length ?? 0) > 0,
      // hasPermission: (permission) =>
      //   !!context.viewer?.roles?.some((role) =>
      //     role.permissions.includes(permission)
      //   ),
    }),
  },
});

builder.addScalarType('Date', DateResolver);
builder.addScalarType('DateTime', DateTimeResolver);
builder.addScalarType('JSONObject', JSONObjectResolver);
builder.addScalarType('JSON', JSONResolver);
builder.scalarType('File', {
  serialize: () => {
    throw new Error('Uploads can only be used as input types');
  },
});
