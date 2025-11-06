import { builder } from '../builder';
import { getJsSignature } from '../wecom';
import { agentId, corpId } from '../wecom';

export const Wecom = builder.simpleObject(
  'Wecom',
  {
    fields: (t) => ({
      corpId: t.string(),
      agentId: t.string(),
      callbackUrl: t.string(),
    }),
  },
  (t) => ({
    signature: t.field({
      type: Signature,
      args: {
        url: t.arg.string({ required: true }),
        timestamp: t.arg.int(),
        nonce: t.arg.string(),
      },
      resolve: async (_root, args) => {
        return getJsSignature(args.url, args.timestamp ?? undefined, args.nonce ?? undefined);
      },
    }),
  }),
);

const Signature = builder.simpleObject('Signature', {
  fields: (t) => ({
    timestamp: t.int(),
    nonce: t.string(),
    signature: t.string(),
  }),
});

builder.queryFields((t) => ({
  wecom: t.field({
    type: Wecom,
    resolve: () => ({
      corpId,
      agentId,
      callbackUrl: process.env.WECOM_CALLBACK_URL || '',
    }),
  }),
}));
