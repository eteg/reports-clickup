import { callFunction } from './backend';

export const startClickUpOAuth = async (): Promise<string> => {
  // returns authorization URL to redirect user
  const { url } = await callFunction<{ url: string }>(`/clickup/init`);
  return url;
};

export const getClickUpConnectionStatus = async (): Promise<{ connected: boolean }> => {
  return await callFunction<{ connected: boolean }>(`/clickup/status`);
};
