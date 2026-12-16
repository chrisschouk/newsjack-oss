// Core types for NewsJack Chrome Extension

export interface User {
  id: string;
  email: string;
  name?: string | null;
}

export interface ExtractedArticle {
  title: string;
  description: string;
  url: string;
  source: string;
  date?: string;
  image?: string;
}

export interface GeneratedContent {
  content: string;
  platform: 'twitter' | 'linkedin';
  articleUrl: string;
}

export interface GenerationUsage {
  used: number;
  limit: number;
  tier: 'free' | 'creator' | 'pro' | 'agency';
}

// API types
export interface ApiResponse<T> {
  data?: T;
  error?: string;
  status: number;
}

export interface GenerateRequest {
  source: 'extension';
  article: ExtractedArticle;
  platform: 'twitter' | 'linkedin';
}

export interface GenerateResponse {
  content: string;
  usage: GenerationUsage;
}

// Message types for extension communication
export type MessageType =
  | 'GET_USER'
  | 'LOGOUT'
  | 'AUTH_FROM_WEB'
  | 'GET_ARTICLE'
  | 'ARTICLE_EXTRACTED';

export interface ExtensionMessage {
  type: MessageType;
  payload?: unknown;
}
