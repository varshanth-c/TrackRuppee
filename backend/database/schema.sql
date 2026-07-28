-- =============================================================================
-- Track₹ (TrackMe) — MySQL schema
-- Reconstructed from every query in the codebase (no schema.sql existed in
-- the repo before this). Run this once against a fresh database to set up
-- local development.
--
-- Usage:
--   mysql -u root -p trackme_local < database/schema.sql
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                  CHAR(36)      NOT NULL PRIMARY KEY,
  full_name           VARCHAR(255)  NOT NULL,
  email               VARCHAR(255)  NOT NULL,
  password            VARCHAR(255)  NOT NULL,        -- bcrypt hash
  role                ENUM('admin', 'staff', 'vendor') NOT NULL,
  specialty           VARCHAR(255)  NULL,
  phone_number        VARCHAR(50)   NULL,
  avatar_url          TEXT          NULL,
  business_name       VARCHAR(255)  NULL,
  business_type       VARCHAR(100)  NULL,
  business_address    TEXT          NULL,
  preferred_language  VARCHAR(10)   NOT NULL DEFAULT 'en',
  verified             BOOLEAN       NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------------------------
-- transactions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id                  CHAR(36)      NOT NULL PRIMARY KEY,
  user_id             CHAR(36)      NOT NULL,
  amount              DECIMAL(10,2) NOT NULL,
  date                DATE          NOT NULL,
  description         TEXT          NULL,
  category            VARCHAR(100)  NOT NULL,
  type                ENUM('income', 'expense', 'investment') NOT NULL,
  subcategory         VARCHAR(100)  NULL,
  notes               TEXT          NULL,
  receipt_photo_url   TEXT          NULL,
  created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  -- Indexes to support the filters/pagination and JOINs added in the backend
  INDEX idx_transactions_user_date (user_id, date),
  INDEX idx_transactions_user_category (user_id, category),
  INDEX idx_transactions_user_type (user_id, type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------------------------
-- budgets
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS budgets (
  id                  CHAR(36)      NOT NULL PRIMARY KEY,
  user_id             CHAR(36)      NOT NULL,
  category            VARCHAR(100)  NOT NULL,
  amount              DECIMAL(10,2) NOT NULL,
  month               VARCHAR(7)    NOT NULL,        -- 'YYYY-MM'
  created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  -- setBudget's "INSERT ... ON DUPLICATE KEY UPDATE" relies on this unique key
  UNIQUE KEY uq_budgets_user_category_month (user_id, category, month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------------------------
-- queries  (AI NL-to-SQL history/cache)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS queries (
  id                  CHAR(36)      NOT NULL PRIMARY KEY,
  user_id             CHAR(36)      NOT NULL,
  question            TEXT          NOT NULL,
  sql_query           TEXT          NOT NULL,
  usage_count         INT           NOT NULL DEFAULT 1,
  last_used_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_queries_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_queries_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;