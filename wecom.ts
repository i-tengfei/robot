import axios from 'axios';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { sha1 } from './utils';
import { XMLParser } from 'fast-xml-parser';
import type { ExternalContact, WecomDepartment, WecomUser } from './types';
import { db } from './db';

export const corpId = process.env.WECOM_CORP_ID || '';
export const agentId = process.env.WECOM_AGENT_ID || '';
const corpSecret = process.env.WECOM_CORP_SECRET || '';

const wecomCallbackToken = process.env.WECOM_CALLBACK_TOKEN;
const wecomAESKey = process.env.WECOM_AES_KEY;

const api = axios.create({
  baseURL: process.env.WECOM_API_BASE_URL || '',
});

api.interceptors.response.use((response) => {
  if (response.data.errcode) {
    throw new Error(`WeCom API Error: ${response.data.errmsg} (code: ${response.data.errcode})`);
  }
  return response;
});

let currentToken: string | null = null;
let currentTicket: string | null = null;

let tokenTimer: NodeJS.Timeout | null = null;
let ticketTimer: NodeJS.Timeout | null = null;

let tokenPromise: Promise<string> | null = null;
let ticketPromise: Promise<string> | null = null;

export const getJsSignature = async (
  url: string,
  timestamp = Math.floor(Date.now() / 1000),
  nonce = Math.random().toString(36).slice(2),
) => {
  const signature = sha1(
    `jsapi_ticket=${await ticket()}&noncestr=${nonce}&timestamp=${timestamp}&url=${url}`,
  );
  return { timestamp, nonce, signature };
};

export const getSignature = (timestamp: string, nonce: string, encrypt: string) =>
  sha1([wecomCallbackToken, timestamp, nonce, encrypt].sort().join(''));

export const parseMessage = (message: string) => {
  const parser = new XMLParser();
  const { xml } = parser.parse(message);
  return xml;
};

export const decrypt = (encrypt: string) => {
  const { key, iv } = parseEncodingAESKey(wecomAESKey || '');
  const decipher = createDecipheriv('aes-256-cbc', key, iv);
  decipher.setAutoPadding(false);
  const deciphered = pkcs7Unpad(
    Buffer.concat([decipher.update(encrypt, 'base64'), decipher.final()]),
  );
  const length = deciphered.readUInt32BE(16);
  return {
    message: deciphered.slice(20, length + 20).toString(),
    id: deciphered.slice(length + 20).toString(),
    random: deciphered.slice(0, 16),
  };
};

export const encrypt = (message: string, id: string, random = randomBytes(16)) => {
  const { key, iv } = parseEncodingAESKey(wecomAESKey || '');
  const msg = Buffer.from(message);
  const msgLength = Buffer.allocUnsafe(4);
  msgLength.writeUInt32BE(msg.length, 0);
  const deciphered = pkcs7Pad(Buffer.concat([random, msgLength, msg, Buffer.from(id)]));
  const cipher = createCipheriv('aes-256-cbc', key, iv);
  cipher.setAutoPadding(false);
  const ciphered = Buffer.concat([cipher.update(deciphered), cipher.final()]);
  // 返回加密数据的base64编码
  return ciphered.toString('base64');
};

function pkcs7Pad(data: Buffer) {
  const padLength = 32 - (data.length % 32);
  const result = Buffer.allocUnsafe(padLength);
  result.fill(padLength);
  return Buffer.concat([data, result]);
}

function pkcs7Unpad(data: Buffer) {
  const padLength = data[data.length - 1];
  if (!padLength) {
    throw new Error('invalid padding');
  }
  if (padLength < 1 || padLength > 32) {
    return data;
  }
  return data.slice(0, data.length - padLength);
}

function parseEncodingAESKey(encodingAESKey: string) {
  const key = Buffer.from(`${encodingAESKey}=`, 'base64');
  if (key.length !== 32) {
    throw new Error('invalid encodingAESKey');
  }
  const iv = key.slice(0, 16);
  return { key, iv };
}

export const ticket = async () => {
  if (currentTicket) {
    return currentTicket;
  }
  if (!ticketPromise) {
    ticketPromise = getTicket().then(({ ticket, expiresIn }) => {
      if (ticketTimer) {
        clearTimeout(ticketTimer);
      }
      ticketTimer = setTimeout(() => {
        currentTicket = null;
      }, expiresIn * 1000);
      currentTicket = ticket;
      ticketPromise = null;
      return ticket;
    });
  }
  return ticketPromise;
};

export const token = async () => {
  if (currentToken) {
    return currentToken;
  }
  if (!tokenPromise) {
    tokenPromise = getToken().then(({ accessToken, expiresIn }) => {
      if (tokenTimer) {
        clearTimeout(tokenTimer);
      }
      tokenTimer = setTimeout(() => {
        currentToken = null;
      }, expiresIn * 1000);
      currentToken = accessToken;
      tokenPromise = null;
      return accessToken;
    });
  }
  return tokenPromise;
};

export const getTicket = async () => {
  const { data } = await api<{
    ticket: string;
    expires_in: number;
  }>({
    url: '/get_jsapi_ticket',
    params: { access_token: await token() },
  });
  return {
    ticket: data.ticket,
    expiresIn: data.expires_in,
  };
};

export const getToken = async (secret = corpSecret) => {
  const { data } = await api<{
    errcode: number;
    errmsg: string;
    access_token: string;
    expires_in: number;
  }>({
    url: '/gettoken',
    params: {
      corpid: corpId,
      corpsecret: secret,
    },
  });
  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in,
  };
};

export const getUserInfo = async (code: string) => {
  const { data } = await api<{
    userid: string;
  }>({
    url: '/auth/getuserinfo',
    params: { access_token: await token(), code },
  });
  if (!data.userid) {
    throw new Error('获取用户信息失败');
  }
  return getUser(data.userid);
};

export const getAllGroups = async () => {
  const groups = [];
  let cursor: string | undefined = undefined;
  while (true) {
    const { next_cursor, group_chat_list } = await getGroupList(1000, cursor);
    groups.push(...group_chat_list);
    if (!next_cursor) {
      break;
    }
    cursor = next_cursor;
  }
  return groups;
};

export const getGroup = async (id: string) => {
  const { data } = await api<{
    group_chat: {
      chat_id: string;
      name: string;
      owner: string;
      create_time: number;
      member_list: {
        userid: string;
        type: number;
        join_time: number;
        join_scene: number;
        invitor: {
          userid: string;
        };
        group_nickname: string;
        name: string;
      }[];
      admin_list: {
        userid: string;
      }[];
      member_version: string;
    };
  }>({
    url: '/externalcontact/groupchat/get',
    method: 'post',
    params: { access_token: await token() },
    data: {
      chat_id: id,
      need_name: 1,
    },
  });
  return data.group_chat;
};

export const getGroupList = async (limit: number = 1000, cursor?: string) => {
  const { data } = await api<{
    group_chat_list: {
      chat_id: string;
      status: number;
    }[];
    next_cursor: string;
  }>({
    url: '/externalcontact/groupchat/list',
    method: 'post',
    params: { access_token: await token() },
    data: {
      cursor,
      limit,
    },
  });
  return data;
};

export const getAllExternalContacts = async () => {
  const userIds = await getFollowUserList();
  const result = [];
  const unlicensedUserIds = [];
  let cursor: string | undefined = undefined;
  while (true) {
    const { next_cursor, external_contact_list, fail_info } = await getExternalContacts(
      userIds,
      100,
      cursor,
    );
    result.push(...external_contact_list);
    if (fail_info?.unlicensed_userid_list?.length) {
      unlicensedUserIds.push(...fail_info.unlicensed_userid_list);
    }
    if (!next_cursor) {
      break;
    }
    cursor = next_cursor;
  }
  if (unlicensedUserIds.length) {
    console.warn('无有效互通许可', unlicensedUserIds);
  }
  return result;
};

export const getExternalContacts = async (userIds: string[], limit?: number, cursor?: string) => {
  const { data } = await api<{
    external_contact_list: [
      {
        external_contact: ExternalContact;
        follow_info: {
          userid: string;
          remark: string;
          description: string;
          createtime: number;
          add_way: number;
        };
      },
    ];
    next_cursor?: string;
    fail_info?: {
      unlicensed_userid_list: string[];
    };
  }>({
    url: '/externalcontact/batch/get_by_user',
    params: { access_token: await token() },
    method: 'post',
    data: {
      userid_list: userIds,
      cursor,
      limit,
    },
  });
  return data;
};

export const getExternalContactIds = async (userid: string) => {
  const { data } = await api<{ external_userid: string[] }>({
    url: '/externalcontact/list',
    params: { access_token: await token(), userid },
  });
  return data.external_userid;
};

export const getExternalContact = async (id: string) => {
  const { data } = await api<{
    external_contact: ExternalContact;
    follow_user: ExternalContact['follow_user'];
  }>({
    url: '/externalcontact/get',
    params: { access_token: await token(), external_userid: id },
  });
  return {
    ...data.external_contact,
    follow_user: data.follow_user,
  };
};

export const getFollowUserList = async () => {
  const { data } = await api<{ follow_user: string[] }>({
    url: '/externalcontact/get_follow_user_list',
    params: { access_token: await token() },
  });
  return data.follow_user;
};

export const sendWelcomeMessage = async (welcomeCode: string, text: string) => {
  const { data } = await api({
    url: '/externalcontact/send_welcome_msg',
    params: { access_token: await token() },
    method: 'post',
    data: {
      welcome_code: welcomeCode,
      text: {
        content: text,
      },
    },
  });
  console.log('发送欢迎消息返回：', data);
};

export const getUser = async (id: string) => {
  const { data } = await api<WecomUser>({
    url: '/user/get',
    params: { access_token: await token(), userid: id },
  });
  return data;
};

export const getUserByDepartment = async (id: number) => {
  const { data } = await api<{ userlist: WecomUser[] }>({
    url: '/user/list',
    params: { access_token: await token(), department_id: id },
  });
  return data.userlist;
};

export const getDepartment = async (id: number) => {
  const { data } = await api<{ department: WecomDepartment }>({
    url: '/department/get',
    params: { access_token: await token(), id },
  });
  return data.department;
};

export const getDepartmentList = async (id?: number) => {
  const { data } = await api<{ department: WecomDepartment[] }>({
    url: '/department/list',
    params: { access_token: await token(), id },
  });
  return data.department;
};

export const handleAddExternalContact = async (message: any) => {
  // {
  //   ToUserName: "wwe807a08a5981872d",
  //   FromUserName: "sys",
  //   CreateTime: 1759390734,
  //   MsgType: "event",
  //   Event: "change_external_contact",
  //   ChangeType: "add_external_contact",
  //   UserID: "PanWangZhiMao",
  //   ExternalUserID: "wm8cn2CQAAnlvcbYSOIl3E8JABEFiMBg",
  //   WelcomeCode: "tyV0D3sc-qJgkt9tLSgtN64p4dGj6BsFbWmAUfW3vkY",
  // }
  console.log('新增外部联系人', message);

  getExternalContact(message.ExternalUserID).then(async (contact) => {
    if (contact && contact.follow_user && contact.follow_user.length > 0) {
      let tag = await db.tag.findFirst({ where: { name: '群众', isGroup: false } });

      if (!tag) {
        tag = await db.tag.create({
          data: {
            name: '群众',
            isGroup: false,
          },
        });
      }

      const follow_user = contact.follow_user[0]!;
      const info = {
        name: contact.name,
        avatar: contact.avatar,
        type: contact.type,
        gender: contact.gender,
        addWay: follow_user.add_way,
        userId: follow_user.userid,
        remark: follow_user.remark,
        description: follow_user.description,
        time: new Date(follow_user.createtime * 1000),
      };
      const person = await db.person.upsert({
        where: { externalId: message.ExternalUserID },
        update: info,
        create: {
          ...info,
          externalId: message.ExternalUserID,
        },
      });

      await db.person.update({
        where: { id: person.id },
        data: {
          tags: {
            connect: { id: tag.id },
          },
        },
      });

      console.log('已添加外部联系人', person);
    } else {
      console.warn('该外部联系人暂无跟进信息，未添加成功', contact);
    }
  });

  const robot = await db.robot.findUnique({ where: { userId: message.UserID } });
  try {
    await sendWelcomeMessage(
      message.WelcomeCode,
      robot?.welcomeMessage ?? '感谢添加我为好友！有什么可以帮您的吗？',
    );
  } catch (error) {
    console.error('发送欢迎消息失败', error);
  }
};

export const handleDelFollowUser = (message: any) => {
  // {
  //   ToUserName: "wwe807a08a5981872d",
  //   FromUserName: "sys",
  //   CreateTime: 1759391655,
  //   MsgType: "event",
  //   Event: "change_external_contact",
  //   ChangeType: "del_follow_user",
  //   UserID: "PanWangZhiMao",
  //   ExternalUserID: "wm8cn2CQAAnlvcbYSOIl3E8JABEFiMBg",
  // }
  console.log('删除外部联系人', message);
};

export const handleChangeExternalContact = async (message: any) => {
  switch (message.ChangeType) {
    case 'add_external_contact':
      await handleAddExternalContact(message);
      break;
    case 'del_follow_user':
      handleDelFollowUser(message);
      break;
    default:
      console.warn('未处理的外部联系人变更类型', message.ChangeType, message);
      break;
  }
};

export const handleEvent = async (message: any) => {
  switch (message.Event) {
    case 'change_external_contact':
      await handleChangeExternalContact(message);
      break;
    default:
      console.warn('未处理的事件类型', message.Event, message);
      break;
  }
};

export const handleMessage = async (message: any) => {
  switch (message.MsgType) {
    case 'event':
      await handleEvent(message);
      break;
    default:
      console.warn('未处理的消息类型', message.MsgType, message);
      break;
  }
};
