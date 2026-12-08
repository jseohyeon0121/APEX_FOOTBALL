// 전후 비교표: node tools/balance/compare.js 전.json 후.json  → 마크다운 표 (바뀐 비율 표시)
const fs = require('fs');
const [fa, fb] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(fa, 'utf8')), B = JSON.parse(fs.readFileSync(fb, 'utf8'));
const rows = [];
const pct = (a, b) => (a ? `${b >= a ? '+' : ''}${Math.round((b - a) / a * 100)}%` : b ? '새로' : '');
function table(title, a, b) {
  rows.push(`\n**${title}**\n\n| 항목 | 전 | 후 | 변화 |\n|---|---|---|---|`);
  for (const k of Object.keys(b)) {
    const x = a?.[k], y = b[k];
    if (typeof y === 'object' && y && 'n' in y) rows.push(`| ${k} | 골 ${x?.골 ?? '-'}% · 빗나감 ${x?.빗나감 ?? '-'}% | 골 ${y.골}% · 빗나감 ${y.빗나감}% | |`);
    else if (typeof y === 'number') rows.push(`| ${k} | ${x ?? '-'} | ${y} | ${x != null ? pct(x, y) : ''} |`);
  }
}
if (A.match && B.match) {
  rows.push(`경기 수: 전 ${A.match.경기} · 후 ${B.match.경기}`);
  table('팀당 경기당', A.match['팀당 경기당'], B.match['팀당 경기당']);
  table('경기당 (양 팀 합)', A.match['경기당(양 팀 합)'], B.match['경기당(양 팀 합)']);
}
for (const k of ['shots', 'powerGauge', 'finishing']) if (A[k] && B[k]) table(k, A[k], B[k]);
console.log(rows.join('\n'));
