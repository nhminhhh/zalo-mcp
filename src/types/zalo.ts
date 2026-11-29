export interface ZaloApiResponse<T = unknown> {
  error: number;
  message: string;
  data?: T;
}

export interface ZaloTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: string | number;
  error?: number;
  error_name?: string;
  error_description?: string;
}

export interface ZaloOaInfo {
  oa_id: string;
  name: string;
  description?: string;
  is_verified?: boolean;
  avatar?: string;
  cover?: string;
  oa_type?: number;
  cate_name?: string;
  num_follower?: number;
  package_name?: string;
  package_valid_through_date?: string;
  package_auto_renew_date?: string;
  linked_zca?: string;
}

export interface ZaloSendMessageResult {
  message_id: string;
  user_id?: string;
}

export interface ZaloFollower {
  user_id: string;
}

export interface ZaloFollowersData {
  total: number;
  count: number;
  offset: number;
  followers: ZaloFollower[];
}

export interface ZaloFollowerProfile {
  user_id: string;
  user_id_by_app?: string;
  display_name?: string;
  avatar?: string;
  avatars?: Record<string, string>;
  user_gender?: number;
  is_sensitive?: boolean;
  user_is_follower?: boolean;
  user_last_interaction_date?: string;
  tags_and_notes_info?: {
    notes?: string[];
    tag_names?: string[];
  };
  shared_info?: {
    address?: string;
    city?: string;
    district?: string;
    phone?: number | string;
    name?: string;
    user_dob?: string;
  };
}

export interface ZaloTag {
  id?: string;
  name: string;
}

export interface ZaloConversationMessage {
  src: number;
  time: number;
  sent_time: string;
  from_id: string;
  to_id: string;
  message_id: string;
  type: string;
  message?: string;
  url?: string;
  thumb?: string;
  from_display_name?: string;
  from_avatar?: string;
  to_display_name?: string;
  to_avatar?: string;
}

export interface ZaloUploadResult {
  attachment_id?: string;
  token?: string;
}

export interface ZaloArticleSummary {
  id: string;
  type: string;
  title: string;
  status: string;
  create_date: number;
  update_date?: number;
  total_view?: number;
  total_share?: number;
  thumb?: string;
}

export interface ZaloZnsSendResult {
  msg_id: string;
  sent_time: string;
  sending_mode?: string;
  quota?: {
    remainingQuota?: string;
    dailyQuota?: string;
  };
}

export interface ZaloZnsTemplateSummary {
  templateId: number;
  templateName: string;
  createdTime: number;
  status: string;
  templateQuality?: string;
}

export interface ZaloZnsTemplateDetail {
  templateId: number;
  templateName: string;
  status: string;
  listParams: Array<{
    name: string;
    require: boolean;
    type: string;
    maxLength?: number;
    minLength?: number;
    acceptNull?: boolean;
  }>;
  timeout: number;
  previewUrl?: string;
  templateQuality?: string;
  templateTag?: string;
  price?: string;
}

export interface ZaloZnsMessageStatus {
  msg_id: string;
  status: number;
  delivery_time?: number;
  error_code?: number;
  error_description?: string;
}
