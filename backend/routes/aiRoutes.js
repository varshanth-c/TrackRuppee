const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const authMiddleware = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { generateSqlSchema, executeSqlSchema } = require('../validators/aiValidators');

// Protect all AI-related routes
router.use(authMiddleware);

// Generate SQL from a question
router.post('/generate-sql', validate(generateSqlSchema), aiController.generateSql);

// Execute a generated SQL query
router.post('/execute-sql', validate(executeSqlSchema), aiController.executeQuery);

// Get user's query history
router.get('/history', aiController.getHistory);

module.exports = router;