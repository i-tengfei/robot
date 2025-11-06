import type { Message } from './types';
import { decrypt, getSignature, handleMessage, parseMessage } from './wecom';

export const routes = {
  '/callback/robot': {
    POST: async (req: Request) => {
      const body = (await req.json()) as Message;
      return Response.json({ code: 0, message: '参数接收成功' });
    },
  },
  '/callback/wecom': {
    GET: async (req: Request) => {
      const params = new URL(req.url).searchParams;
      const echostr = params.get('echostr') || '';
      const msgSignature = params.get('msg_signature') || '';
      const timestamp = params.get('timestamp') || '';
      const nonce = params.get('nonce') || '';
      if (getSignature(timestamp, nonce, echostr) !== msgSignature) {
        return new Response('签名验证失败', { status: 400 });
      }
      const { message } = decrypt(echostr);
      return new Response(message);
    },
    POST: async (req: Request) => {
      const params = new URL(req.url).searchParams;
      const msgSignature = params.get('msg_signature') || '';
      const timestamp = params.get('timestamp') || '';
      const nonce = params.get('nonce') || '';
      const body = await req.text();
      const { ToUserName: toUserName, Encrypt: encrypt, AgentID: agentId } = parseMessage(body);
      if (getSignature(timestamp, nonce, encrypt) !== msgSignature) {
        return new Response('签名验证失败', { status: 400 });
      }
      const { message } = decrypt(encrypt);
      handleMessage(parseMessage(message));
      return new Response('');
    },
  },
};
