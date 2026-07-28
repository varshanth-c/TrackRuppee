const { z } = require('zod');

const generateSqlSchema = z.object({
  question: z.string().trim().min(3, 'Question must be at least 3 characters.').max(500, 'Question is too long.'),
});

const executeSqlSchema = z.object({
  sqlQuery: z.string().trim().min(1, 'sqlQuery is required.').max(5000),
});

module.exports = { generateSqlSchema, executeSqlSchema };