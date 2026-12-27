import type { Profile } from '../api/auth';

export type Account = Pick<Profile, 'userId' | 'type'>;
type Status = 'Yet to start' | 'Hold' | 'In progress' | 'Completed';
type Period = { startDate: string; endDate: string };
export type Project = Period & { projectId: string; projectName: string; status: Status };
export type Task = Period & {
  taskId: string; taskName: string; desc: string; taskType: string; projectId: string;
  taskFreq: 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';
  taskStatus: Status; userIds: string[]; taskCompletedPercentage: number;
};
// Cache only the minimum display projection. Photo URLs may carry credentials.
export type Observation = {
  id: string; div: string; range: string; round: string; beat: string; village: string;
  surveyno: string; logType: string; logSubType: string; desc: string;
  lat: number | ''; long: number | ''; createdBy?: string; createdAt?: string; updatedAt?: string;
};
export type Records = { projects: Project; tasks: Task; users: Account; logs: Observation };
export type Snapshot = { [K in keyof Records]: Records[K][] };
export type Query<T> = {
  search?: string; filter?: { field: keyof T; value: string | number };
  sort?: keyof T; descending?: boolean; page?: number; limit?: number;
};
export type DraftState = 'pending' | 'review';
export type Draft = {
  operationId: string; entityId: string; userId: string; entity: 'task'; operation: 'progress';
  percentage: number; createdAt: number; status: DraftState; retryCount: number; lastError: 'review_required' | null;
};
export class StorageError extends Error {
  constructor() { super('Local storage unavailable or request rejected.'); }
}
export function requireValid(value: unknown): asserts value {
  if (!value) throw new StorageError();
}
export function uuid(value: unknown): asserts value is string {
  requireValid(typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value));
}
