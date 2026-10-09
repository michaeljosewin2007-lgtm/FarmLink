const path = require('path');
const { DatabaseSync } = require('node:sqlite');

if (process.env.DATABASE_URL) {
  module.exports = require('./postgresDb');
} else {
const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.join(__dirname, '..', '..', 'farmlink.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = DELETE;');
db.exec('PRAGMA foreign_keys = ON;');

db.withTransaction = async (callback) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = await callback(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
};
db.isPostgres = false;
db.databasePath = DB_PATH;

module.exports = db;
}
