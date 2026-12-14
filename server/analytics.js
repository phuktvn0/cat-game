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
db.close();
