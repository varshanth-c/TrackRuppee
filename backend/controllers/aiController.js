const { GoogleGenerativeAI } = require('@google/generative-ai');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');

// ---------------------------------------------------------------------------
// LLM providers
// ---------------------------------------------------------------------------
// Gemini is tried first. If it errors (dead model, quota, network, etc.) we
// fall back to Groq automatically so the feature doesn't just go dark.
// Both keys are read from env — set GEMINI_API_KEY and GROQ_API_KEY.
// ---------------------------------------------------------------------------

const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;

// 'gemini-flash-latest' is an alias Google keeps pointed at their current
// GA flash model, so this doesn't need to be hand-updated every time a
// model generation is retired (which is what broke this feature before —
// it was hardcoded to 'gemini-1.5-flash', which Google has fully shut down).
const GEMINI_MODEL = 'gemini-flash-latest';

// Groq's own Llama 3.x models were deprecated June 2026; gpt-oss-120b is
// their current recommended general-purpose replacement.
const GROQ_MODEL = 'openai/gpt-oss-120b';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

async function callGemini(prompt) {
  if (!genAI) throw new Error('GEMINI_API_KEY is not configured.');
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
  const result = await model.generateContent(prompt);
  const response = await result.response;
  return response.text();
}

async function callGroq(prompt) {
  if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not configured.');

  const res = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

/**
 * Tries Gemini first, then Groq. Throws only if both fail — that's the
 * signal to the route handler to return a 502 to the client.
 */
async function generateSqlFromLLM(prompt) {
  try {
    return await callGemini(prompt);
  } catch (geminiErr) {
    console.warn('[AI] Gemini failed, falling back to Groq:', geminiErr.message);
    try {
      return await callGroq(prompt);
    } catch (groqErr) {
      console.error('[AI] Groq fallback also failed:', groqErr.message);
      throw new Error('Both AI providers failed to respond.');
    }
  }
}

// ---------------------------------------------------------------------------
// Prompt / schema context given to the LLM
// ---------------------------------------------------------------------------
const DB_SCHEMA = `
You are an expert MySQL assistant. Generate a raw SQL query based on a user's question about their financial data.

TABLES:
1. "transactions":
   - id (char(36), primary key)
   - user_id (char(36), foreign key)
   - amount (decimal(10,2))
   - date (date)
   - description (text)
   - category (text)
   - type (text, can be 'income', 'expense', or 'investment')
   - subcategory (text, nullable)

2. "budgets":
   - id (char(36), primary key)
   - user_id (char(36), foreign key)
   - category (text)
   - amount (decimal(10,2))       -- the budgeted amount for that category/month
   - month (varchar(7))           -- format 'YYYY-MM'

RULES:
- Today's date is ${new Date().toISOString().split('T')[0]}.
- Prefer CURDATE(), DATE_FORMAT(date, '%Y-%m'), and date math (e.g. DATE_SUB(CURDATE(), INTERVAL 1 MONTH)) over hardcoded literal dates, so the query still gives correct results if it's ever reused later.
- You MUST filter every query by the user_id provided in the prompt, on every table referenced.
- The user_id is a string and MUST be enclosed in single quotes in the WHERE clause. For example: WHERE user_id = 'some-uuid-string'.
- Only reference the "transactions" and "budgets" tables. Never reference any other table.
- Only generate a single SELECT statement. No semicolons, no comments, no multiple statements.
- The output MUST be ONLY the raw SQL query. Do not include any explanations, comments, or markdown like \`\`\`sql.
- For summary queries (e.g., 'top expenses'), name the result columns 'name' for categories/descriptions and 'value' for amounts.
`;

// Questions phrased around a relative point in time ("today", "this month",
// etc.) must not be served from the query-history cache, because the SQL
// the LLM generated (or the literal date it may have baked in) can become
// wrong on a later date even though the question text is identical.
const RELATIVE_DATE_PATTERN = /\b(today|yesterday|this week|last week|this month|last month|this year|last year|currently|right now|so far)\b/i;

// ---------------------------------------------------------------------------
// SQL validation — replaces the old, easily-bypassed
// `sqlQuery.includes(userId)` substring check.
// ---------------------------------------------------------------------------
const ALLOWED_TABLES = ['transactions', 'budgets'];
const FORBIDDEN_KEYWORDS = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CREATE|EXEC|CALL|UNION|INTO\s+OUTFILE|LOAD_FILE|INFORMATION_SCHEMA|SLEEP\s*\(|BENCHMARK\s*\()\b/i;

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Validates an AI-generated (or replayed-from-history) SQL string before it
 * is ever executed. Throws a descriptive error if the query is unsafe.
 * Returns the query, with a LIMIT appended if the query didn't specify one.
 */
function validateGeneratedSql(rawSql, userId) {
  if (!rawSql || typeof rawSql !== 'string') {
    throw new Error('No SQL query was provided.');
  }

  let sql = rawSql.trim();

  // Strip a single trailing semicolon, then reject if any remain — that
  // means multiple statements were stacked together.
  sql = sql.replace(/;+\s*$/, '');
  if (sql.includes(';')) {
    throw new Error('Only a single SQL statement is allowed.');
  }

  if (!/^SELECT\b/i.test(sql)) {
    throw new Error('Only SELECT statements are allowed.');
  }

  if (FORBIDDEN_KEYWORDS.test(sql)) {
    throw new Error('Query contains a disallowed keyword.');
  }

  // Every table referenced (after FROM / JOIN) must be in the allow-list.
  const tableMatches = [...sql.matchAll(/\b(?:FROM|JOIN)\s+`?([a-zA-Z_][a-zA-Z0-9_]*)`?/gi)];
  if (tableMatches.length === 0) {
    throw new Error('Could not determine which table the query targets.');
  }
  for (const match of tableMatches) {
    const table = match[1].toLowerCase();
    if (!ALLOWED_TABLES.includes(table)) {
      throw new Error(`Query references a disallowed table: ${table}`);
    }
  }

  // The query must actually scope itself to the authenticated user — not
  // just contain their id as a substring anywhere (e.g. in a comment or an
  // unrelated clause), which is what the old check allowed.
  const ownershipPattern = new RegExp(`user_id\\s*=\\s*'${escapeRegExp(userId)}'`, 'i');
  if (!ownershipPattern.test(sql)) {
    throw new Error('Query is not properly scoped to the authenticated user.');
  }

  // Cap result size if the query didn't already specify a LIMIT.
  if (!/\bLIMIT\s+\d+/i.test(sql)) {
    sql = `${sql} LIMIT 200`;
  }

  return sql;
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------

/**
 * @route   POST /api/ai/generate-sql
 * @desc    Generates SQL from a question, saving/updating it in the history.
 */
exports.generateSql = async (req, res) => {
  const { question } = req.body;
  const userId = req.user.userId;

  if (!question) {
    return res.status(400).json({ error: 'Question is required.' });
  }

  const isRelativeDateQuestion = RELATIVE_DATE_PATTERN.test(question);

  try {
    if (!isRelativeDateQuestion) {
      // Safe to reuse a previously generated query for this exact question.
      const [existing] = await db.query('SELECT * FROM queries WHERE user_id = ? AND question = ?', [userId, question]);

      if (existing.length > 0) {
        const prompt = existing[0];
        await db.query('UPDATE queries SET usage_count = usage_count + 1, last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [prompt.id]);
        return res.json({ sql: prompt.sql_query });
      }
    }

    const fullPrompt = `${DB_SCHEMA}\n\nUser Question: "${question}"\nUser ID: "${userId}"`;
    const rawSql = await generateSqlFromLLM(fullPrompt);
    const sqlQuery = rawSql.replace(/```sql/gi, '').replace(/```/g, '').trim();

    // Validate before ever storing/returning it, so a bad generation never
    // makes it into the cache or gets executed downstream.
    validateGeneratedSql(sqlQuery, userId);

    if (isRelativeDateQuestion) {
      // Don't cache — a relative-time question needs fresh SQL every time.
      return res.json({ sql: sqlQuery });
    }

    const newQueryId = uuidv4();
    await db.query('INSERT INTO queries (id, user_id, question, sql_query) VALUES (?, ?, ?, ?)', [newQueryId, userId, question, sqlQuery]);

    res.json({ sql: sqlQuery });

  } catch (error) {
    console.error('[ERROR] AI SQL Generation Failed:', error.message);
    res.status(502).json({ error: error.message || 'Failed to generate SQL query.' });
  }
};

/**
 * @route   POST /api/ai/execute-sql
 * @desc    Safely re-validates and executes a generated SQL query.
 */
exports.executeQuery = async (req, res) => {
  const { sqlQuery } = req.body;
  const userId = req.user.userId;

  if (!sqlQuery) {
    return res.status(400).json({ error: 'SQL query is required.' });
  }

  let safeSql;
  try {
    safeSql = validateGeneratedSql(sqlQuery, userId);
  } catch (validationErr) {
    return res.status(403).json({ error: `Forbidden: ${validationErr.message}` });
  }

  try {
    const [results] = await db.query(safeSql);
    res.json({ data: results });
  } catch (error) {
    console.error('[ERROR] SQL Execution Failed:', error.message);
    res.status(500).json({ error: 'Failed to execute query.' });
  }
};

/**
 * @route   GET /api/ai/history
 * @desc    Fetches the user's 10 most recent AI queries.
 */
exports.getHistory = async (req, res) => {
  const userId = req.user.userId;
  try {
    const [history] = await db.query(
      'SELECT * FROM queries WHERE user_id = ? ORDER BY last_used_at DESC LIMIT 10',
      [userId]
    );
    res.json({ history });
  } catch (error) {
    console.error('[ERROR] Failed to fetch AI history:', error);
    res.status(500).json({ error: 'Failed to fetch history.' });
  }
};