const options = {
  templateRows: 0,
  fields: [{ name: 'branch', label: 'الفرع' }, { name: 'value', label: 'القيمة' }],
  rows: [{ branch: 'بغداد' }, { branch: 'بابل' }]
};
const templateRows = Number(options.templateRows || 0);
const sourceRows = templateRows > 0
  ? Array.from({ length: templateRows }, () => ({}))
  : Array.isArray(options.rows) ? options.rows : [];

const rowsHtml = sourceRows.map((row) => {
  const cells = options.fields.map((field) => {
    const value = Array.isArray(row) ? row[options.fields.indexOf(field)] : row?.[field.name];
    const v = String(value ?? '');
    return `<td class="cell">${v}</td>`;
  }).join('');
  return `<tr>${cells}</tr>`;
}).join('');

console.log(rowsHtml);
