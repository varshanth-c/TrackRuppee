// Import the database connection pool
const db = require('../config/db'); // This should be a mysql2/promise pool

// Import the uuid library to generate unique IDs
const { v4: uuidv4 } = require('uuid');

/**
 * @route   POST /api/transactions
 * @desc    Add a new transaction
 */
exports.addTransaction = async (req, res) => {
  try {
    // Destructure new fields from the request body based on the new schema
    const {
      amount,
      date,
      description,
      category,
      type,
      subcategory,
      notes,
      receipt_photo_url
    } = req.body;

    // Trust only the verified JWT for whose transaction this is — never
    // a client-supplied user_id, which could be spoofed to write into
    // another user's account.
    const user_id = req.user.userId;

    // Validate required fields
    const requiredFields = { amount, date, category, type };
    const missingFields = Object.entries(requiredFields)
      .filter(([_, value]) => value === undefined || value === null || value === '')
      .map(([key]) => key);

    if (missingFields.length > 0) {
      return res.status(400).json({
        error: 'Missing required fields',
        missing: missingFields
      });
    }

    // Generate a new UUID for the transaction ID
    const id = uuidv4();

    const query = `
      INSERT INTO transactions (
        id, user_id, amount, date, description, category, type,
        subcategory, notes, receipt_photo_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
      id,
      user_id,
      amount,
      date,
      description || '',
      category,
      type,
      subcategory || null, // Default optional fields to NULL
      notes || null,
      receipt_photo_url || null
    ];

    await db.query(query, values);
    res.status(201).json({ message: 'Transaction added successfully', id });

  } catch (err) {
    console.error('Error adding transaction:', err);
    // Check for foreign key constraint errors
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(404).json({ error: 'User not found. Cannot add transaction.' });
    }
    res.status(500).json({ error: 'Failed to add transaction' });
  }
};

/**
 * @route   GET /api/transactions
 * @desc    Get transactions for the authenticated user.
 *          Supports optional filters/pagination via query params:
 *            search, category, type, start_date, end_date, page, limit
 *          If neither `page` nor `limit` is supplied, all matching rows
 *          are returned (unchanged behavior for the existing frontend).
 */
exports.getUserTransactions = async (req, res) => {
  try {
    const user_id = req.user.userId;
    const { search, category, type, start_date, end_date, page, limit } = req.query;

    const conditions = ['user_id = ?'];
    const params = [user_id];

    if (category) {
      conditions.push('category = ?');
      params.push(category);
    }
    if (type) {
      conditions.push('type = ?');
      params.push(type);
    }
    if (start_date) {
      conditions.push('date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('date <= ?');
      params.push(end_date);
    }
    if (search) {
      conditions.push('(description LIKE ? OR category LIKE ? OR subcategory LIKE ? OR notes LIKE ?)');
      const likeTerm = `%${search}%`;
      params.push(likeTerm, likeTerm, likeTerm, likeTerm);
    }

    const whereClause = conditions.join(' AND ');

    let pagination = null;
    let limitClause = '';
    const rowParams = [...params];

    if (page || limit) {
      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
      const offset = (pageNum - 1) * pageSize;

      const [[{ total }]] = await db.query(
        `SELECT COUNT(*) AS total FROM transactions WHERE ${whereClause}`,
        params
      );

      limitClause = ' LIMIT ? OFFSET ?';
      rowParams.push(pageSize, offset);
      pagination = { page: pageNum, limit: pageSize, total, totalPages: Math.ceil(total / pageSize) };
    }

    const [results] = await db.query(
      `SELECT * FROM transactions WHERE ${whereClause} ORDER BY date DESC, created_at DESC${limitClause}`,
      rowParams
    );

    res.json({ transactions: results, pagination });
  } catch (err) {
    console.error('Error fetching transactions:', err);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
};

/**
 * @route   PUT /api/transactions/:id
 * @desc    Update an existing transaction
 */
exports.updateTransaction = async (req, res) => {
  try {
    const { id } = req.params; // Get transaction ID from URL parameter
    const {
      amount,
      date,
      description,
      category,
      type,
      subcategory,
      notes,
      receipt_photo_url
    } = req.body;

    // Ownership is enforced from the verified JWT, not a client-supplied field.
    const user_id = req.user.userId;

    const query = `
      UPDATE transactions SET
        amount = ?, date = ?, description = ?, category = ?, type = ?,
        subcategory = ?, notes = ?, receipt_photo_url = ?
      WHERE id = ? AND user_id = ?
    `;

    const values = [
      amount,
      date,
      description || '',
      category,
      type,
      subcategory || null,
      notes || null,
      receipt_photo_url || null,
      id,
      user_id // Ensures a user can only update their own transaction
    ];

    const [result] = await db.query(query, values);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Transaction not found or user not authorized' });
    }

    res.json({ message: 'Transaction updated successfully' });
  } catch (err) {
    console.error('Error updating transaction:', err);
    res.status(500).json({ error: 'Failed to update transaction' });
  }
};

/**
 * @route   DELETE /api/transactions/:id
 * @desc    Delete a transaction
 */
exports.deleteTransaction = async (req, res) => {
  try {
    const { id } = req.params; // Get transaction ID from URL parameter
    const user_id = req.user.userId; // From the verified JWT, not the request body

    const [result] = await db.query(
      'DELETE FROM transactions WHERE id = ? AND user_id = ?',
      [id, user_id] // Secure deletion by checking both id and user_id
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Transaction not found or user not authorized' });
    }

    res.json({ message: 'Transaction deleted successfully' });
  } catch (err) {
    console.error('Error deleting transaction:', err);
    res.status(500).json({ error: 'Failed to delete transaction' });
  }
};