const projectTones = [
  ['Yet to start', 'neutral'], ['In progress', 'blue'], ['Hold', 'amber'], ['Completed', 'green'],
]

export const projectStatuses = projectTones.map(([status]) => status)

export const taskStatuses = ['Yet to start', 'In progress', 'Hold', 'Completed']
const frequencyTones = [['Daily', 'green'], ['Weekly', 'blue'], ['Monthly', 'amber'], ['Yearly', 'neutral']]
export const taskFrequencies = frequencyTones.map(([frequency]) => frequency)

export const userTypes = [
  { value: 'user', label: 'User', tone: 'neutral' },
  { value: 'admin', label: 'Admin', tone: 'blue' },
]

export const statusConfig = new Map([
  ...projectTones,
  ...userTypes.map(({ value, tone }) => [value, tone]),
  ...frequencyTones,
])
