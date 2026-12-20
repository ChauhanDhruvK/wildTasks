const alphabetical = new Intl.Collator('en', { sensitivity: 'base' });

// Callers pass a freshly filtered array and validated sort and page options.
function sortAndPaginate(matches, { sortBy, sortOrder, page, limit }, primaryKey, { blanksLast = false } = {}) {
  const direction = sortOrder === 'asc' ? 1 : -1;
  matches.sort((a, b) => {
    const left = a[sortBy];
    const right = b[sortBy];
    if (blanksLast && (left === '') !== (right === '')) return left === '' ? 1 : -1;
    const comparison = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : alphabetical.compare(left, right);
    if (comparison) return direction * comparison;
    return a[primaryKey].localeCompare(b[primaryKey], 'en');
  });

  const offset = (page - 1) * limit;
  return {
    items: matches.slice(offset, offset + limit),
    pagination: { page, limit, totalItems: matches.length, totalPages: Math.ceil(matches.length / limit) },
  };
}

module.exports = sortAndPaginate;
