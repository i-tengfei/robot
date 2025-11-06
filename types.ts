export type Message = {
  groupName: string;
  fileName: string;
  atMe: 'true' | 'false';
  filePath: string;
  groupRemark: string;
  spoken: string;
  messageId: string;
  textType: 1 | 2; // 消息类型 0=未知 1=文本 2=图片 3=语音 5=视频 7=小程序 8=链接 9=文件 13=合并记录 15=带回复文本
  rawSpoken: string;
  receivedName: string;
  roomType: 1 | 2; // QA所在房间类型 1=外部群 2=外部联系人 3=内部群 4=内部联系人
  fileBase64?: string;
};

export interface WecomDepartment {
  id: number;
  name: string;
  order: number;
  parentid: number;
}

export interface WecomUser {
  userid: string;
  name: string;
  department: number[];
  position: string;
  mobile: string;
  avatar: string;
  thumb_avatar: string;
  qr_code: string;
  main_department: number;
}

export interface ExternalContact {
  external_userid: string;
  name: string;
  avatar: string;
  type: 1 | 2;
  gender: 0 | 1 | 2;
  follow_user?: {
    userid: string;
    remark: string;
    add_way: number;
    description: string;
    createtime: number;
  }[];
}
