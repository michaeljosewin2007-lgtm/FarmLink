const { Pool, types } = require('pg');

const poolLimit = Number(process.env.DATABASE_POOL_MAX || 5);
if (!Number.isInteger(poolLimit) || poolLimit < 1 || poolLimit > 20) {
  throw new Error('DATABASE_POOL_MAX must be an integer between 1 and 20.');
}

types.setTypeParser(20, (value) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error('A PostgreSQL integer exceeded JavaScript safe integer range.');
  }
  return parsed;
});

function replacePlaceholders(sql) {
  let output = '';
  let parameter = 0;
  let index = 0;
  let quote = null;

  while (index < sql.length) {
    const character = sql[index];
    const next = sql[index + 1];

    if (quote) {
      output += character;
      if (character === quote && next === quote) {
        output += next;
        index += 2;
        continue;
      }
      if (character === quote) quote = null;
      index += 1;
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      output += character;
      index += 1;
      continue;
    }
    if (character === '-' && next === '-') {
      const end = sql.indexOf('\n', index);
      const stop = end === -1 ? sql.length : end;
      output += sql.slice(index, stop);
      index = stop;
      continue;
    }
    if (character === '/' && next === '*') {
      const end = sql.indexOf('*/', index + 2);
      const stop = end === -1 ? sql.length : end + 2;
      output += sql.slice(index, stop);
      index = stop;
      continue;
    }
    if (character === '?') {
      parameter += 1;
      output += `$${parameter}`;
    } else {
      output += character;
    }
    index += 1;
  }

  return output;
}

function normalizeOutsideSqlLiterals(sql, replacements) {
  let output = '';
  let index = 0;
  let quote = null;

  while (index < sql.length) {
    const character = sql[index];
    const next = sql[index + 1];
    if (quote) {
      output += character;
      if (character === quote && next === quote) {
        output += next;
        index += 2;
        continue;
      }
      if (character === quote) quote = null;
      index += 1;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      output += character;
      index += 1;
      continue;
    }
    if (character === '-' && next === '-') {
      const end = sql.indexOf('\n', index);
      const stop = end === -1 ? sql.length : end;
      output += sql.slice(index, stop);
      index = stop;
      continue;
    }
    if (character === '/' && next === '*') {
      const end = sql.indexOf('*/', index + 2);
      const stop = end === -1 ? sql.length : end + 2;
      output += sql.slice(index, stop);
      index = stop;
      continue;
    }

    const replacement = replacements.find(([pattern]) => {
      pattern.lastIndex = index;
      return pattern.exec(sql)?.index === index;
    });
    if (replacement) {
      const [pattern, value] = replacement;
      pattern.lastIndex = index;
      const match = pattern.exec(sql);
      output += value;
      index += match[0].length;
    } else {
      output += character;
      index += 1;
    }
  }
  return output;
}

function normalizeSql(sql) {
  const withPlaceholders = replacePlaceholders(sql);
  return normalizeOutsideSqlLiterals(withPlaceholders, [
    [/\bdatetime\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP::text'],
    [/\bdate\(\s*'now'\s*\)/gi, 'CURRENT_DATE::text'],
    [/\bLIKE\b/gi, 'ILIKE'],
  ]);
}

function makeDatabase(queryable) {
  return {
    isPostgres: true,
    async lockInquiry(inquiryId) {
      await queryable.query('SELECT id FROM inquiries WHERE id = $1 FOR UPDATE', [inquiryId]);
    },
    prepare(sql) {
      const normalized = normalizeSql(sql);
      return {
        async get(...parameters) {
          const result = await queryable.query(normalized, parameters);
          return result.rows[0];
        },
        async all(...parameters) {
          const result = await queryable.query(normalized, parameters);
          return result.rows;
        },
        async run(...parameters) {
          const insert = /^\s*INSERT\b/i.test(normalized);
          const statement = insert && !/\bRETURNING\b/i.test(normalized)
            ? `${normalized.replace(/;\s*$/, '')} RETURNING id`
            : normalized;
          const result = await queryable.query(statement, parameters);
          return {
            lastInsertRowid: result.rows[0] ? result.rows[0].id : undefined,
            changes: result.rowCount,
          };
        },
      };
    },
    exec(sql) {
      return queryable.query(normalizeSql(sql));
    },
  };
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: poolLimit,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  keepAlive: true,
});

const database = makeDatabase(pool);

database.withTransaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(makeDatabase(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

database.close = () => pool.end();
database.pool = pool;
database.isPostgres = true;

module.exports = database;
module.exports.normalizeSql = normalizeSql;
module.exports.replacePlaceholders = replacePlaceholders;
