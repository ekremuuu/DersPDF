function inManualOrder(books, savedIds) {
  const remaining = new Map(books.map(book => [book.id, book]));
  const ordered = [];
  for (const id of Array.isArray(savedIds) ? savedIds : []) {
    const book = remaining.get(id);
    if (!book) continue;
    ordered.push(book);
    remaining.delete(id);
  }
  return [...ordered, ...remaining.values()];
}

function moveShelfBook(allBooks, visibleBooks, sourceId, targetId) {
  const visibleIds = visibleBooks.map(book => book.id);
  const from = visibleIds.indexOf(sourceId);
  const to = visibleIds.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return null;
  const visible = new Set(visibleIds);
  visibleIds.splice(from, 1);
  visibleIds.splice(to, 0, sourceId);
  let index = 0;
  return allBooks.map(book => visible.has(book.id) ? visibleIds[index++] : book.id);
}

module.exports = { inManualOrder, moveShelfBook };
