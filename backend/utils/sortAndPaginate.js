const alphabetical = new Intl.Collator('en', { sensitivity: 'base' });

// Both APIs pass a freshly filtered array and validated sort and page options.
function sortAndPaginate(matches, { sortBy, sortOrder, page, limit }, primaryKey) {
  const direction = sortOrder === 'asc' ? 1 : -1;
  matches.sort((a, b) => {
    const comparison = alphabetical.compare(a[sortBy], b[sortBy]);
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
