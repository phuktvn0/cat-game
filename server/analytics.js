require('dotenv').config();
const { DatabaseSync } = require('node:sqlite');

// Report synced accounts only, using the same GMT+7 day as the journal.
const db = new DatabaseSync(process.env.DB_PATH || './data/cat_warehouse.sqlite', { readOnly: true });
console.table(db.prepare(`
  SELECT day, count(*) AS synced_players, round(avg(seconds)/60, 1) AS avg_minutes,
         sum(delivered) AS parcels, sum(upgrades) AS upgrades, sum(skills) AS skills,
         sum(claims) AS daily_claims
  FROM activity GROUP BY day ORDER BY day DESC LIMIT 30
`).all());
// Include today and the previous 13 days in GMT+7.
const since = new Date(Date.now() + 25200000 - 13 * 86400000).toISOString().slice(0, 10);
let events = [];
try {
  events = require('./db').funnelSince(since, db);
} catch (error) {
  // The table appears the first time the upgraded server starts.
  console.log('Chưa có bảng phễu: hãy khởi động máy chủ bản mới một lần rồi chạy lại.');
}
db.close();

console.log('Phễu 14 ngày gần nhất');
for (const [day, rows] of Object.entries(Object.groupBy(events, row => row.day))) {
  console.log(day);
  const sessions = rows.find(row => row.name === 'session_start')?.count;
  for (const { name, count } of rows) {
    const ratio = sessions ? ` (${(100 * count / sessions).toFixed(1)}%)` : '';
    console.log(`  ${name}: ${count}${ratio}`);
  }
}
