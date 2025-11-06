import yoga from './yoga';
import dotenv from 'dotenv';
import { Elysia } from 'elysia';
import { staticPlugin } from '@elysiajs/static';
import { join } from 'path';
import { v4 as uuid } from 'uuid';
import type { Message } from './types';
import { decrypt, getSignature, handleMessage, parseMessage } from './wecom';

import { sendTextMessage } from './robot';
import { responseImage, responseText } from './model';
import { writeFile } from 'fs/promises';

// const client = new OpenAI({
//   baseURL: 'https://dashscope.aliyuncs.com/api/v1/apps/d12cd4aeb19841139696ec394cb7803a/completion',
//   apiKey: 'sk-63404ce6f5e64db2a50e4886bcbf52f9',
// });

dotenv.config();

const handleRobotTextMessage = async (robotId: string, message: Message) => {
  switch (message.roomType) {
    case 1:
      console.log(message);
      break;
    default:
      if (message.spoken.startsWith(`我是${message.receivedName}`)) {
        console.log('忽略自我介绍消息', message.spoken);
        return;
      }
      const textData = await responseText(message.spoken);
      console.log(textData);
      await sendTextMessage(robotId, [message.receivedName], textData.output?.text);
      break;
  }
};

const handleRobotMessage = async (robotId: string, message: Message) => {
  switch (message.textType) {
    case 1:
      handleRobotTextMessage(robotId, message);
      break;
    case 2:
      if (!message.fileBase64) {
        console.warn('缺少文件内容的消息', message);
        return;
      }
      const receivedName =
        message.receivedName === '未知用户'
          ? message.groupName.replace(', ＠微信', '')
          : message.receivedName;
      const filename = uuid();
      await writeFile(
        join(__dirname, 'uploads', filename),
        Buffer.from(message.fileBase64, 'base64'),
      );
      const imageData = await responseImage('https://www.creatorsdaily.com/uploads/' + filename);
      await sendTextMessage(robotId, [receivedName], imageData.output?.text);
      break;
    default:
      console.warn('未处理的消息类型', message.textType, message);
      await sendTextMessage(robotId, [message.receivedName], '抱歉，我无法处理此类消息。');
      break;
  }
};

new Elysia()
  .use(
    staticPlugin({
      assets: 'uploads',
      prefix: '/uploads',
    }),
  )
  .group('/callback', (app) =>
    app
      .post('/robot', async ({ body, query }) => {
        const message = body as Message;
        if (message.receivedName === 'WorkTool') {
          console.log('忽略企业微信WorkTool消息', message);
        } else if (query.robotId) {
          console.log('收到机器人回调消息', message);
          handleRobotMessage(query.robotId, message);
        }
        // client.responses
        //   .create({
        //     input: message.spoken,
        //   })
        //   .then((response) => {
        //     console.log(response);
        //   });
        // spoken

        return { code: 0, message: '参数接收成功' };
      })
      .get('/wecom', ({ query, status }) => {
        const echostr = query['echostr'] || ('' as string);
        const msgSignature = query['msg_signature'] || ('' as string);
        const timestamp = query['timestamp'] || ('' as string);
        const nonce = query['nonce'] || ('' as string);
        if (getSignature(timestamp, nonce, echostr) !== msgSignature) {
          return status(400, '签名验证失败');
        }
        const { message } = decrypt(echostr);
        return message;
      })
      .post('/wecom', ({ query, body, status }) => {
        const msgSignature = query['msg_signature'] || ('' as string);
        const timestamp = query['timestamp'] || ('' as string);
        const nonce = query['nonce'] || ('' as string);

        const { ToUserName: toUserName, Encrypt: encrypt, AgentID: agentId } = parseMessage(body);
        if (getSignature(timestamp, nonce, encrypt) !== msgSignature) {
          return status(400, '签名验证失败');
        }
        const { message } = decrypt(encrypt);
        handleMessage(parseMessage(message));
        return '';
      }),
  )
  .use(yoga)
  .listen(3000);
