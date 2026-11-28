// Unit table filter. State lives in the URL; without scripting the full table shows.
(() => {
  const table = document.getElementById('units');
  if (!table || !table.tBodies.length) return;

  const rows = Array.from(table.tBodies[0].rows);
  const q = document.getElementById('filter-q');
  const status = document.getElementById('filter-status');
  const kind = document.getElementById('filter-kind');
  const count = document.getElementById('filter-count');
  const none = document.getElementById('no-matches');
  if (!q || !status || !kind || !count || !none) return;

  const params = new URLSearchParams(location.search);
  q.value = params.get('q') || '';
  status.value = params.get('status') || '';
  kind.value = params.get('kind') || '';

  function apply(updateUrl) {
    const term = q.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const ok = (!term || row.dataset.search.includes(term))
        && (!status.value || row.dataset.status === status.value)
        && (!kind.value || row.dataset.kind === kind.value);
      row.hidden = !ok;
      if (ok) shown += 1;
    }
    count.textContent = `${shown} of ${rows.length} units`;
    none.hidden = shown !== 0;
    if (updateUrl) {
      const url = new URL(location.href);
      const next = new URLSearchParams();
      if (q.value.trim()) next.set('q', q.value.trim());
      if (status.value) next.set('status', status.value);
      if (kind.value) next.set('kind', kind.value);
      url.search = next.toString();
      history.replaceState(null, '', url);
    }
  }

  q.addEventListener('input', () => apply(true));
  status.addEventListener('change', () => apply(true));
  kind.addEventListener('change', () => apply(true));
  apply(false);
})();
