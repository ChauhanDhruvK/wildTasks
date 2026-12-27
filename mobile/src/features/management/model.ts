import type { Account, Project } from '../../database/types';
import type { Profile } from '../../api/auth';
import { ApiError } from '../../api/errors';

export type Member = Pick<Profile, 'userId' | 'type' | 'email' | 'mobile'> & { isActive: boolean; lastLoginAt?: string };
export type Entity = Project | Member;
export type Resource = 'projects' | 'users';
export type Query = { search: string; filter: string; sort: string; descending: boolean; page: number; limit: number };
export type Page = { items: Entity[]; pagination: { page: number; limit: number; totalItems: number; totalPages: number } };
export const statuses: Project['status'][] = ['Yet to start', 'In progress', 'Hold', 'Completed'];
export const roles: Account['type'][] = ['user', 'admin'];
export const sorts = {
  projects: { projectName: 'Name', status: 'Status', startDate: 'Start date', endDate: 'End date' },
  users: { email: 'Email', mobile: 'Mobile', type: 'Role' },
};
export const keyOf = (row: Entity) => 'projectId' in row ? row.projectId : row.userId;
export const titleOf = (row: Entity) => 'projectId' in row ? row.projectName : row.email;
export const roleName = (role: string) => role === 'admin' ? 'Admin' : 'User';
export const canWrite = (actor: Account, resource: Resource, id?: string) =>
  actor.type === 'admin' && !(resource === 'users' && id?.toLowerCase() === actor.userId.toLowerCase());
export function initialQuery(resource: Resource): Query {
  return { search: '', filter: '', sort: resource === 'users' ? 'email' : 'projectName', descending: false, page: 1, limit: 10 };
}
export function parameters(resource: Resource, q: Query) {
  if (!Object.hasOwn(sorts[resource], q.sort)) throw new ApiError('BAD_REQUEST');
  const params: Record<string, string | number> = {
    page: q.page, limit: q.limit, sortBy: q.sort, sortOrder: q.descending ? 'desc' : 'asc',
  };
  if (q.search.trim()) params.search = q.search.trim();
  if (q.filter) params[resource === 'projects' ? 'status' : 'type'] = q.filter;
  return params;
}
export function idCheck(id: unknown): asserts id is string {
  if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) throw new ApiError('INVALID');
}
function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value + 'T00:00:00Z');
  return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === value;
}
export function decode(resource: Resource, raw: unknown, expected?: string): Entity {
  const invalid = new ApiError('INVALID');
  if (resource === 'projects') {
    const { projectId, projectName, status, startDate, endDate } = raw as Project;
    idCheck(projectId);
    if ((expected && expected !== projectId) || typeof projectName !== 'string' || !statuses.includes(status)
      || !date(startDate) || !date(endDate) || startDate > endDate) throw invalid;
    return { projectId, projectName, status, startDate, endDate };
  }
  const { userId, email, mobile, type, isActive, lastLoginAt } = raw as Member;
  idCheck(userId);
  if ((expected && expected !== userId) || typeof email !== 'string' || typeof mobile !== 'string' ||
    !roles.includes(type) || (isActive !== undefined && typeof isActive !== 'boolean')) throw invalid;
  return { userId, email, mobile, type, isActive: isActive === true,
    lastLoginAt: typeof lastLoginAt === 'string' && Number.isFinite(Date.parse(lastLoginAt)) ? lastLoginAt : undefined };
}
export function decodePage(resource: Resource, raw: unknown, q: Query): Page {
  const { items, pagination } = raw as Page;
  const { page, limit, totalItems, totalPages } = pagination;
  if (!Array.isArray(items) || page !== q.page || limit !== q.limit || !Number.isSafeInteger(totalItems) ||
      totalItems < 0 || totalPages !== Math.ceil(totalItems / limit) ||
      items.length !== Math.max(0, Math.min(limit, totalItems - (page - 1) * limit))) throw new ApiError('INVALID');
  const rows = items.map(item => decode(resource, item));
  if (new Set(rows.map(keyOf)).size !== rows.length) throw new ApiError('INVALID');
  return { items: rows, pagination: { page, limit, totalItems, totalPages } };
}

export type Fields = Omit<Project, 'projectId'> & Omit<Member, 'userId' | 'lastLoginAt'>;
export function fields(row?: Entity): Fields {
  const base: Fields = { projectName: '', status: 'Yet to start', startDate: '', endDate: '',
    email: '', mobile: '', type: 'user', isActive: false };
  if (!row) return base;
  return 'projectId' in row ? { ...base, projectName: row.projectName, startDate: row.startDate, endDate: row.endDate, status: row.status }
    : { ...base, email: row.email, mobile: row.mobile, type: row.type, isActive: row.isActive };
}
const emailPattern = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
export function validate(resource: Resource, values: Fields, original?: Entity) {
  const errors: Record<string, string> = {};
  const changes: Partial<Fields> = {};
  const before = original && fields(original);
  if (resource === 'projects') {
    const { status, startDate, endDate } = values;
    const name = values.projectName.trim();
    if (!name || name.length > 150) errors.projectName = 'Enter a name of 1–150 characters.';
    if (!statuses.includes(status)) errors.status = 'Choose a status.';
    if (!date(startDate)) errors.startDate = 'Enter a real date in YYYY-MM-DD format.';
    if (!date(endDate)) errors.endDate = 'Enter a real date in YYYY-MM-DD format.';
    if (!errors.startDate && !errors.endDate && endDate < startDate) errors.endDate = 'End date must be on or after start date.';
    if (before?.projectName !== name) changes.projectName = name;
    if (before?.status !== status) changes.status = status;
    if (before?.startDate !== startDate) changes.startDate = startDate;
    if (before?.endDate !== endDate) changes.endDate = endDate;
  } else {
    const email = values.email.trim().toLowerCase();
    const mobile = values.mobile.trim();
    if (before?.email.trim().toLowerCase() !== email) {
      changes.email = email;
      if (email.length > 254 || !emailPattern.test(email)) errors.email = 'Enter a valid email address of up to 254 characters.';
    }
    if (before?.mobile.trim() !== mobile) {
      changes.mobile = mobile;
      if (!/^(?:[6-9]\d{9}|\+\d{8,15})$/.test(mobile)) errors.mobile = 'Use 10 digits starting with 6–9 or + followed by 8–15 digits.';
    }
    if (!roles.includes(values.type)) errors.type = 'Choose a role.';
    if (before?.type !== values.type) changes.type = values.type;
    if (before?.isActive !== values.isActive) changes.isActive = values.isActive;
  }
  return { changes, errors };
}
