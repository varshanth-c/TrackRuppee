const { z } = require('zod');

const dateString = z.string().refine((val) => !isNaN(Date.parse(val)), {
  message: 'Must be a valid date (e.g. YYYY-MM-DD).',
});

const transactionTypeEnum = z.enum(['income', 'expense', 'investment'], {
  errorMap: () => ({ message: "Type must be 'income', 'expense', or 'investment'." }),
});

const addTransactionSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0.').max(99999999.99),
  date: dateString,
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.string().trim().min(1, 'Category is required.').max(100),
  type: transactionTypeEnum,
  subcategory: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  receipt_photo_url: z.string().trim().url('Must be a valid URL.').max(2048).optional().nullable().or(z.literal('')),
});

// Same shape as add — the update endpoint replaces the full row, so it
// requires the same fields rather than accepting a partial patch.
const updateTransactionSchema = addTransactionSchema;

const transactionQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  category: z.string().trim().max(100).optional(),
  type: transactionTypeEnum.optional(),
  start_date: dateString.optional(),
  end_date: dateString.optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

module.exports = { addTransactionSchema, updateTransactionSchema, transactionQuerySchema };