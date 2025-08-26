export async function logAudit(client, { userId, action, targetTable, targetId, metadata = {} }) {
  try {
    await client.query(
      `INSERT INTO audit_trail (user_id, action, target_table, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, action, targetTable, targetId, metadata]
    );
  } catch (err) {
    console.error('Audit log failed:', err);
  }
}
