import axios from 'axios';

const callbackUrl = process.env.ROBOT_CALLBACK_URL || '';
const api = axios.create({
  baseURL: process.env.ROBOT_API_BASE_URL || '',
});

api.interceptors.response.use((response) => {
  if (response.data.code !== 200) {
    throw new Error(response.data.message || 'API Error');
  }
  return response;
});

export const online = async (robotId: string) => {
  const { data } = await api({
    url: '/robot/robotInfo/online',
    params: { robotId },
  });
  return data;
};

export const sendTextMessage = async (robotId: string, to: string[] | string, text: string) => {
  const { data } = await api({
    url: '/wework/sendRawMessage',
    method: 'post',
    params: { robotId },
    data: {
      socketType: 2,
      list: [
        {
          type: 203,
          titleList: typeof to === 'string' ? [to] : to,
          receivedContent: text,
        },
      ],
    },
  });
  return data;
};

export const sendImageMessage = async (robotId: string, to: string[] | string, url: string) => {
  const { data } = await api({
    url: '/wework/sendRawMessage',
    method: 'post',
    params: { robotId },
    data: {
      socketType: 2,
      list: [
        {
          type: 218,
          titleList: typeof to === 'string' ? [to] : to,
          objectName: url.split('/').pop() || 'image.jpg',
          fileUrl: url,
          fileType: 'image',
        },
      ],
    },
  });
  return data;
};

export const updateInfo = async (robotId: string) => {
  const { data } = await api({
    url: '/robot/robotInfo/update',
    method: 'post',
    params: { robotId },
    data: {
      openCallback: 1,
      replyAll: 1,
      callbackUrl: callbackUrl + '?robotId=' + robotId,
    },
  });
  return data;
};
