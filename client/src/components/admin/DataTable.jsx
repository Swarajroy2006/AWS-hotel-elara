function DataTable({ columns = [], rows = [], rowKey = 'id', emptyState }) {
  if (!rows.length && emptyState) return emptyState;

  return (
    <div className="overflow-x-auto rounded-xl border elara-hairline bg-white shadow-card">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-elara-forest/15 bg-elara-ivory/80 font-ui text-xs font-medium text-elara-muted">
            {columns.map((col) => (
              <th key={col.key} scope="col" className="px-4 py-3 font-medium">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-elara-forest/10">
          {rows.map((row) => (
            <tr key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]} className="hover:bg-elara-ivory/30">
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3 align-top text-elara-dark">
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default DataTable;
