import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes(".postgres.database.azure.com") ? { rejectUnauthorized: false } : false
});
client.connect();

export { client as c };
//# sourceMappingURL=db-DU7OPv6l.js.map
