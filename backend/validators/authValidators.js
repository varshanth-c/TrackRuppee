const { z } = require('zod');

const signupSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required.').max(255),
  email: z.string().trim().toLowerCase().email('Must be a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
  role: z.enum(['admin', 'staff', 'vendor'], {
    errorMap: () => ({ message: "Role must be 'admin', 'staff', or 'vendor'." }),
  }),
  specialty: z.string().trim().max(255).optional().nullable(),
  phone_number: z.string().trim().max(50).optional().nullable(),
  avatar_url: z.string().trim().url('Must be a valid URL.').max(2048).optional().nullable().or(z.literal('')),
  business_name: z.string().trim().max(255).optional().nullable(),
  business_type: z.string().trim().max(100).optional().nullable(),
  business_address: z.string().trim().max(1000).optional().nullable(),
  preferred_language: z.string().trim().max(10).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Must be a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Must be a valid email address.'),
});

const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
});

module.exports = { signupSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema };