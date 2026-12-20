const projectTones = [
  ['Yet to start', 'neutral'], ['In progress', 'blue'], ['Hold', 'amber'], ['Completed', 'green'],
]

export const projectStatuses = projectTones.map(([status]) => status)

export const statusConfig = new Map([
  ...projectTones,
  ['user', 'neutral'], ['admin', 'blue'],
  ['Daily', 'green'], ['Weekly', 'blue'], ['Monthly', 'amber'], ['Yearly', 'neutral'],
])
