import axios from 'axios';

const api = axios.create({
  baseURL: 'https://dashscope.aliyuncs.com/api/v1/apps/d12cd4aeb19841139696ec394cb7803a/completion',
  headers: {
    Authorization: `Bearer sk-63404ce6f5e64db2a50e4886bcbf52f9`,
  },
});

export const responseText = async (text: string) => {
  const { data } = await api({
    method: 'POST',
    data: {
      input: {
        prompt: text,
      },
      parameters: {},
      debug: {},
    },
  });
  return data;
};

export const responseImage = async (image: string) => {
  const { data } = await api({
    method: 'POST',
    data: {
      input: {
        prompt: '检测一下这张图片中的消防隐患',
        image_list: [image],
      },
      parameters: {},
      debug: {},
    },
  });
  return data;
};
