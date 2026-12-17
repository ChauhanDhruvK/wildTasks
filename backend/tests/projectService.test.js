const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createProjectService } = require('../services/projectService');
const { DatabaseError } = require('../database/errors');
const { input, first, second, third, related, memory } = require('./projectFixture');

function setup(projects, tasks) {
  const repositories = memory(projects, tasks);
  const service = createProjectService({
    projectRepository: repositories.projects,
    taskRepository: repositories.tasks,
  });
  return { ...repositories, service };
}

const id = first.projectId;
const all = [first, second, third];
const validation = { code: 'VALIDATION_ERROR' };
const missing = { code: 'PROJECT_NOT_FOUND' };

test('empty project list has default pagination and zero pages', async () => {
  const { service } = setup();
  assert.deepEqual(await service.getAllProjects(), {
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});

test('multiple projects default to ascending project name', async () => {
  const { service } = setup(all);
  const result = await service.getAllProjects({});
  assert.deepEqual(result.items, [second, first, third]);
  assert.deepEqual(result.pagination, { page: 1, limit: 10, totalItems: 3, totalPages: 1 });
});

test('lookup uses the project UUID', async () => {
  const { service } = setup(all);
  assert.deepEqual(await service.getProjectById(id), first);
});

test('missing project rejects lookup, update and deletion before checking tasks', async (t) => {
  const { service, tasks } = setup();
  const lookup = t.mock.method(tasks, 'findByField');
  await assert.rejects(service.getProjectById(id), missing);
  await assert.rejects(service.updateProject(id, { status: 'Hold' }), missing);
  await assert.rejects(service.deleteProject(id), missing);
  assert.equal(lookup.mock.callCount(), 0);
});

test('create trims a valid name, keeps an explicit status and allows repeated names', async () => {
  const { service, projects } = setup([first]);
  const project = await service.createProject({ ...input, projectName: '  Forest census  ', status: 'In progress' });
  assert.deepEqual(project, { ...input, projectId: project.projectId, status: 'In progress' });
  assert.match(project.projectId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(project.projectId, id);
  assert.deepEqual(await projects.getById(project.projectId), project);
  assert.equal(await projects.count(), 2);
});

test('create applies Yet to start only when omitted', async () => {
  const { service } = setup();
  assert.equal((await service.createProject(input)).status, 'Yet to start');
  await assert.rejects(service.createProject({ ...input, status: '' }), validation);
});

test('create rejects a reversed interval before writing', async () => {
  const { service, projects } = setup();
  await assert.rejects(service.createProject({ ...input, endDate: '2026-12-31' }), validation);
  assert.equal(await projects.count(), 0);
});

test('a one-day project is valid, including a leap day', async () => {
  const { service } = setup();
  const project = await service.createProject({ ...input, startDate: '2028-02-29', endDate: '2028-02-29' });
  assert.equal(project.startDate, project.endDate);
});

test('partial update forwards only supplied fields and preserves the original status and dates', async (t) => {
  const { service, projects } = setup([first]);
  const write = t.mock.method(projects, 'update');
  const updated = await service.updateProject(id, { projectName: '  River  ' });
  assert.deepEqual(updated, { ...first, projectName: 'River' });
  assert.deepEqual(write.mock.calls[0].arguments, [id, { projectName: 'River' }]);
  assert.deepEqual(await projects.getById(id), updated);
});

test('both boundaries of a partial update must fit the final merged range', async () => {
  const { service, projects } = setup([first]);
  await assert.rejects(service.updateProject(id, { startDate: '2027-02-01' }), validation);
  await assert.rejects(service.updateProject(id, { endDate: '2026-12-31' }), validation);
  assert.deepEqual(await projects.getById(id), first);
  const patch = { startDate: '2028-04-10', endDate: '2028-04-10' };
  assert.deepEqual(await service.updateProject(id, patch), { ...first, ...patch });
});

test('caller cannot supply a primary ID on create or change it on update', async () => {
  const { service, projects } = setup([first]);
  await assert.rejects(service.createProject(first), validation);
  await assert.rejects(service.updateProject(id, { ...input, projectId: second.projectId }), validation);
  assert.deepEqual(await projects.getAll(), [first]);
});

test('deleting a project without related tasks leaves unrelated projects and tasks intact', async () => {
  const { service, projects, tasks } = setup([first, second], [related]);
  const before = await tasks.getAll();
  assert.deepEqual(await service.deleteProject(second.projectId), { id: second.projectId, deleted: true });
  assert.deepEqual(await projects.getAll(), [first]);
  assert.deepEqual(await tasks.getAll(), before);
});

test('related tasks block deletion and both records survive unchanged', async (t) => {
  const { service, projects, tasks } = setup([first], [related]);
  const before = await tasks.getAll();
  const remove = t.mock.method(projects, 'delete');
  await assert.rejects(service.deleteProject(id), { code: 'PROJECT_HAS_TASKS' });
  assert.equal(remove.mock.callCount(), 0);
  assert.deepEqual(await projects.getById(id), first);
  assert.deepEqual(await tasks.getAll(), before);
});

test('failed task lookup prevents deletion', async (t) => {
  const { service, projects, tasks } = setup([first]);
  t.mock.method(tasks, 'findByField', async () => { throw new DatabaseError('DATABASE_UNAVAILABLE'); });
  await assert.rejects(service.deleteProject(id), { code: 'DATABASE_UNAVAILABLE' });
  assert.deepEqual(await projects.getById(id), first);
});

test('row disappearance during either write becomes PROJECT_NOT_FOUND', async (t) => {
  const { service, projects } = setup([first]);
  const gone = async () => { throw new DatabaseError('RECORD_NOT_FOUND'); };
  t.mock.method(projects, 'update', gone);
  t.mock.method(projects, 'delete', gone);
  await assert.rejects(service.updateProject(id, { status: 'Completed' }), missing);
  await assert.rejects(service.deleteProject(id), missing);
});

test('search is a case-insensitive substring of the project name only', async () => {
  const { service } = setup(all);
  assert.deepEqual((await service.getAllProjects({ search: '  CeNSu  ' })).items, [first]);
  assert.deepEqual((await service.getAllProjects({ search: 'hold' })).items, []);
});

test('status filtering requires an exact supported value', async () => {
  const { service } = setup(all);
  assert.deepEqual((await service.getAllProjects({ status: 'Hold' })).items, [second, first]);
  await assert.rejects(service.getAllProjects({ status: 'hold' }), validation);
});

test('date sorting works in either direction', async () => {
  const { service } = setup(all);
  assert.deepEqual((await service.getAllProjects({ sortBy: 'startDate' })).items, [third, first, second]);
  const result = await service.getAllProjects({ sortBy: 'endDate', sortOrder: 'desc' });
  assert.deepEqual(result.items, [second, first, third]);
});

test('ties sort by ascending UUID even when source order and primary sort are reversed', async () => {
  const { service } = setup([third, second, first]);
  const result = await service.getAllProjects({ sortBy: 'status', sortOrder: 'desc' });
  assert.deepEqual(result.items, [first, second, third]);
});

test('pagination reports total matches, partial final pages and out-of-range pages', async () => {
  const { service } = setup(all);
  assert.deepEqual(await service.getAllProjects({ page: 2, limit: 2 }), {
    items: [third], pagination: { page: 2, limit: 2, totalItems: 3, totalPages: 2 },
  });
  assert.deepEqual(await service.getAllProjects({ page: 3, limit: 2 }), {
    items: [], pagination: { page: 3, limit: 2, totalItems: 3, totalPages: 2 },
  });
});

test('one project scan supplies filtered totals and sorted items before slicing', async (t) => {
  const { service, projects } = setup([...all, { ...first, projectId: related.taskId, projectName: 'Acre' }]);
  const read = t.mock.method(projects, '_readRecords');
  const result = await service.getAllProjects({ search: 'FOREST', status: 'Hold', limit: 1, page: 2 });
  assert.deepEqual(result, {
    items: [first], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  assert.equal(read.mock.callCount(), 1);
});

test('empty filtered results have zero matches and zero pages', async () => {
  const { service } = setup(all);
  assert.deepEqual(await service.getAllProjects({ status: 'In progress' }), {
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});
