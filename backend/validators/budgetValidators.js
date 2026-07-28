const { z } = require('zod');

const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be in 'YYYY-MM' format.");

const setBudgetSchema = z.object({
  category: z.string().trim().min(1, 'Category is required.').max(100),
  amount: z.coerce.number().positive('Budget amount must be greater than 0.').max(99999999.99),
  month: monthString,
});

const budgetMonthQuerySchema = z.object({
  month: monthString,
});

module.exports = { setBudgetSchema, budgetMonthQuerySchema };