const AppError = require('../utils/appError');
const parseInput = require('../validators/parseInput');
const {
  createProjectSchema, updateProjectSchema, projectDatesSchema, projectIdSchema, listProjectsSchema,
} = require('../validators/projectValidator');

const alphabetical = new Intl.Collator('en', { sensitivity: 'base' });

function createProjectService({ projectRepository, taskRepository }) {
  async function getAllProjects(query = {}) {
    const { search, status, page, limit, sortBy, sortOrder } = parseInput(listProjectsSchema, query);
    const term = search?.toLowerCase();
    const projects = await projectRepository.getAll();
    const matches = projects.filter((project) =>
      (!status || project.status === status)
      && (!term || project.projectName.toLowerCase().includes(term)));

    const direction = sortOrder === 'asc' ? 1 : -1;
    matches.sort((a, b) => {
      const comparison = alphabetical.compare(a[sortBy], b[sortBy]);
      if (comparison) return direction * comparison;
      // Always break ties by ascending ID, independent of the sheet's row order.
      return a.projectId.localeCompare(b.projectId, 'en');
    });

    const offset = (page - 1) * limit;
    return {
      items: matches.slice(offset, offset + limit),
      pagination: { page, limit, totalItems: matches.length, totalPages: Math.ceil(matches.length / limit) },
    };
  }

  async function getProjectById(id) {
    parseInput(projectIdSchema, { id });
    const project = await projectRepository.getById(id);
    if (!project) throw new AppError('PROJECT_NOT_FOUND');
    return project;
  }

  async function createProject(data) {
    return projectRepository.create(parseInput(createProjectSchema, data));
  }

  // A row can disappear between the service lookup and the repository's own check.
  async function mutateExisting(operation) {
    try {
      return await operation();
    } catch (error) {
      if (error.code === 'RECORD_NOT_FOUND') throw new AppError('PROJECT_NOT_FOUND');
      throw error;
    }
  }

  async function updateProject(id, data) {
    const patch = parseInput(updateProjectSchema, data);
    const existing = await getProjectById(id);
    parseInput(projectDatesSchema, { ...existing, ...patch });
    return mutateExisting(() => projectRepository.update(id, patch));
  }

  async function deleteProject(id) {
    await getProjectById(id);
    // A cross-tab check and a delete are separate operations in Sheets.
    const tasks = await taskRepository.findByField('projectId', id);
    if (tasks.length) throw new AppError('PROJECT_HAS_TASKS');
    return mutateExisting(() => projectRepository.delete(id));
  }

  return { getAllProjects, getProjectById, createProject, updateProject, deleteProject };
}

module.exports = { createProjectService };
