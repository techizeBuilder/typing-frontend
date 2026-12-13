import { useEffect } from 'react';

// On phones, tables are shown as stacked cards (styles/mobile.css). Each cell
// needs its column heading for that, so copy the <thead> text into data-label.
// Only attributes are written; React keeps owning the content.
function label(table) {
  const headRow = table.tHead?.rows[table.tHead.rows.length - 1];
  if (!headRow) return;
  const names = [];
  for (const th of headRow.cells) for (let i = 0; i < th.colSpan; i++) names.push(th.textContent.trim());
  if (!table.classList.contains('app-cards')) table.classList.add('app-cards');
  // A heading row with a "select all" box stays visible on phones.
  table.classList.toggle('app-cards-pick', !!headRow.querySelector('input'));
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      let col = 0;
      for (const cell of row.cells) {
        const name = cell.colSpan > 1 ? '' : names[col] || '';
        if (cell.dataset.label !== name) cell.dataset.label = name;
        col += cell.colSpan;
      }
    }
  }
}

export function useCardTables(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    let frame = 0;
    const run = () => { frame = 0; root.querySelectorAll('table').forEach(label); };
    const queue = () => { if (!frame) frame = requestAnimationFrame(run); };
    const observer = new MutationObserver(queue);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    queue();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [ref]);
}
