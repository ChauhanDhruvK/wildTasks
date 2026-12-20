// These checks follow the Express list and delete response contracts.
export function isPage(data) {
  const page = data?.pagination
  return Array.isArray(data?.items) && page
    && [page.page, page.limit, page.totalItems, page.totalPages].every(Number.isSafeInteger)
    && page.page >= 1 && page.limit >= 1 && page.totalItems >= 0
    && page.totalPages === Math.ceil(page.totalItems / page.limit)
}

export function confirmsDeletion(data, id) {
  return data?.id === id && data?.deleted === true
}

export function isUuid(value) {
  // Match z.uuid() on the server, including the nil and max UUIDs.
  return typeof value === 'string' && (
    /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)
    || value === '00000000-0000-0000-0000-000000000000' || value === 'ffffffff-ffff-ffff-ffff-ffffffffffff'
  )
}
