const db = require('../config/db');
const { v4: uuidv4 } = require('uuid');

/**
 * @route   POST /api/budgets
 * @desc    Set or update a budget for a category in a specific month
 */
exports.setBudget = async (req, res) => {
  try {
    const { category, amount, month } = req.body;
    // Ownership comes from the verified JWT, never a client-supplied field.
    const user_id = req.user.userId;

    // Validate required fields
    if (!category || !amount || !month) {
      return res.status(400).json({ error: 'Missing required fields: category, amount, and month.' });
    }

    // This query will INSERT a new budget. If a budget for that user, category,
    // and month already exists, it will UPDATE the amount instead.
    // This relies on the UNIQUE KEY you added to the database.
    const query = `
      INSERT INTO budgets (id, user_id, category, amount, month)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE amount = VALUES(amount)
    `;

    const id = uuidv4();
    const values = [id, user_id, category, amount, month];

    const [result] = await db.query(query, values);

    // If a new row was inserted, affectedRows is 1. If an existing row was updated, it's 2.
    if (result.affectedRows > 0) {
      res.status(201).json({ message: 'Budget set successfully.' });
    } else {
      res.status(500).json({ error: 'Failed to set budget.' });
    }

  } catch (err) {
    console.error('Error setting budget:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * @route   GET /api/budgets?month=...
 * @desc    Get all budgets for the authenticated user for a specific month
 */
exports.getBudgets = async (req, res) => {
  try {
    const { month } = req.query;
    const user_id = req.user.userId;

    if (!month) {
      return res.status(400).json({ error: 'month query parameter is required.' });
    }

    const [budgets] = await db.query(
      'SELECT * FROM budgets WHERE user_id = ? AND month = ? ORDER BY category ASC',
      [user_id, month]
    );

    res.json({ budgets });

  } catch (err) {
    console.error('Error fetching budgets:', err);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
};


/**
 * @route   GET /api/budgets/summary?month=...
 * @desc    Budget vs actual spend per category for a month, for the
 *          authenticated user. Joins budgets with an aggregated
 *          (SUM/GROUP BY) view of transactions, so "spent" is computed by
 *          the database instead of trusted from the client.
 */
exports.getBudgetSummary = async (req, res) => {
  try {
    const { month } = req.query;
    const user_id = req.user.userId;

    if (!month) {
      return res.status(400).json({ error: 'month query parameter is required.' });
    }

    // LEFT JOIN so a category with a budget but zero transactions still
    // shows up (spent = 0) instead of disappearing from the results.
    const query = `
      SELECT
        b.id,
        b.category,
        b.amount AS budget_amount,
        b.month,
        COALESCE(SUM(t.amount), 0) AS spent_amount,
        (b.amount - COALESCE(SUM(t.amount), 0)) AS remaining_amount,
        ROUND((COALESCE(SUM(t.amount), 0) / b.amount) * 100, 2) AS percent_used
      FROM budgets b
      LEFT JOIN transactions t
        ON t.user_id = b.user_id
        AND t.category = b.category
        AND t.type = 'expense'
        AND DATE_FORMAT(t.date, '%Y-%m') = b.month
      WHERE b.user_id = ? AND b.month = ?
      GROUP BY b.id, b.category, b.amount, b.month
      ORDER BY b.category ASC
    `;

    const [rows] = await db.query(query, [user_id, month]);

    const summary = rows.map((row) => {
      const percentUsed = Number(row.percent_used);
      let status = 'ok';
      if (percentUsed >= 100) status = 'over';
      else if (percentUsed >= 80) status = 'warning';

      return { ...row, status };
    });

    res.json({ summary });

  } catch (err) {
    console.error('Error fetching budget summary:', err);
    res.status(500).json({ error: 'Failed to fetch budget summary' });
  }
};

/**
 * @route   DELETE /api/budgets/:id
 * @desc    Delete a specific budget entry belonging to the authenticated user
 */
exports.deleteBudget = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId; // From the verified JWT, not the request body

    const [result] = await db.query(
      'DELETE FROM budgets WHERE id = ? AND user_id = ?',
      [id, user_id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Budget not found or user not authorized.' });
    }

    res.json({ message: 'Budget deleted successfully.' });

  } catch (err) {
    console.error('Error deleting budget:', err);
    res.status(500).json({ error: 'Failed to delete budget' });
  }
};