const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { addTransactionSchema, updateTransactionSchema, transactionQuerySchema } = require('../validators/transactionValidators');
const transactions = require('../controllers/transactionController');

// Require a valid JWT for every transaction route. Previously this was
// commented out, so any client could read/edit/delete any user's
// transactions just by passing a user_id in the query/body — no token
// required. authMiddleware attaches the verified req.user from the JWT.
router.use(authMiddleware);

// --- Corrected and RESTful Routes ---

/**
 * @route   POST /api/transactions
 * @desc    Add a new transaction
 */
router.post('/', validate(addTransactionSchema), transactions.addTransaction);

/**
 * @route   GET /api/transactions
 * @desc    Get transactions for the authenticated user (filters/pagination optional)
 */
router.get('/', validate(transactionQuerySchema, 'query'), transactions.getUserTransactions);

/**
 * @route   PUT /api/transactions/:id
 * @desc    Update a specific transaction
 */
router.put('/:id', validate(updateTransactionSchema), transactions.updateTransaction);

/**
 * @route   DELETE /api/transactions/:id
 * @desc    Delete a specific transaction
 */
router.delete('/:id', transactions.deleteTransaction);

module.exports = router;