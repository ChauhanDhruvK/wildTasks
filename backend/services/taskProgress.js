const AppError = require('../utils/appError');

const initial = { taskStatus: 'Yet to start', taskCompletedPercentage: 0 };

// Only add fields to a patch when a transition actually changes an omitted value.
function resolveProgress(input, existing) {
  const before = existing ?? initial;
  let { taskStatus: status, taskCompletedPercentage: percent } = before;
  if (input.taskStatus !== undefined) {
    status = input.taskStatus;
    if (input.taskCompletedPercentage !== undefined) percent = input.taskCompletedPercentage;
    else if (status === 'Completed') percent = 100;
    else if (status === 'Yet to start') percent = 0;
  } else if (input.taskCompletedPercentage !== undefined) {
    percent = input.taskCompletedPercentage;
    if (percent === 100) status = 'Completed';
    else if (status === 'Completed' || status === 'Yet to start') {
      status = percent === 0 ? 'Yet to start' : 'In progress';
    }
  }

  const valid = (status === 'Completed' && percent === 100)
    || (status === 'Yet to start' && percent === 0)
    || (['Hold', 'In progress'].includes(status) && Number.isInteger(percent) && percent >= 0 && percent < 100);
  if (!valid) throw new AppError('TASK_PROGRESS_CONFLICT');

  const patch = { ...input };
  if (!existing || status !== before.taskStatus) patch.taskStatus = status;
  if (!existing || percent !== before.taskCompletedPercentage) patch.taskCompletedPercentage = percent;
  return patch;
}

module.exports = resolveProgress;
