/**
 * validate(schema) — Express middleware factory. Validates req.body (and
 * optionally req.query/req.params) against a Zod schema before the
 * controller ever runs.
 *
 * Usage:
 *   router.post('/signup', validate(signupSchema), signupController)
 *
 * On failure, responds 400 with a field-by-field error list instead of
 * letting bad input reach the controller/DB. On success, req.body is
 * replaced with the parsed (and, where the schema uses it, coerced/
 * trimmed/defaulted) value — so controllers can trust its shape.
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    req[source] = result.data;
    next();
  };
}

module.exports = { validate };