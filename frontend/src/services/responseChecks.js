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
