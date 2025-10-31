import type { ClickUpTeam, ClickUpSpace, ClickUpFolder, ClickUpList, ClickUpTask, ClickUpComment, ClickUpCustomTaskType } from '../types';
import { callFunction } from './backend';

// Todas as chamadas ao ClickUp agora são feitas via backend autenticado (Cloud Functions).
// Não há mais suporte a API Key no cliente.

export const getTeams = async (): Promise<ClickUpTeam[]> => {
  const data = await callFunction<{ teams: ClickUpTeam[] }>(`/clickup/teams`);
  return data.teams;
};

export const getSpaces = async (teamId: string): Promise<ClickUpSpace[]> => {
  const data = await callFunction<{ spaces: ClickUpSpace[] }>(`/clickup/spaces/${teamId}`);
  return data.spaces;
};

export const getFolders = async (spaceId: string): Promise<ClickUpFolder[]> => {
  const data = await callFunction<{ folders: ClickUpFolder[] }>(`/clickup/folders/${spaceId}`);
  return data.folders;
};

export const getLists = async (folderId: string): Promise<ClickUpList[]> => {
  const data = await callFunction<{ lists: ClickUpList[] }>(`/clickup/lists/${folderId}`);
  return data.lists;
};

export const getTasksForList = async (listId: string): Promise<ClickUpTask[]> => {
  // paginação no backend é suportada via query page, aqui agregamos como antes
  let allTasks: ClickUpTask[] = [];
  let page = 0;
  let hasMoreTasks = true;
  while (hasMoreTasks) {
    const data = await callFunction<{ tasks: ClickUpTask[] }>(`/clickup/tasks/${listId}?page=${page}`);
    if (data.tasks && data.tasks.length > 0) {
      allTasks = allTasks.concat(data.tasks);
      page++;
    } else {
      hasMoreTasks = false;
    }
  }
  return allTasks;
};

export const getTaskComments = async (taskId: string): Promise<ClickUpComment[]> => {
  const data = await callFunction<{ comments: ClickUpComment[] }>(`/clickup/task-comments/${taskId}`);
  return data.comments;
};

export const getCustomTaskTypes = async (teamId: string): Promise<ClickUpCustomTaskType[]> => {
  const data = await callFunction<{ custom_items: ClickUpCustomTaskType[] }>(`/clickup/custom-task-types/${teamId}`);
  return data.custom_items;
};
