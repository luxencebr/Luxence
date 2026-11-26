ALTER TABLE `EmailVerificationToken`
  ADD COLUMN `verifiedAt` DATETIME(3) NULL,
  ADD COLUMN `attempts` INTEGER NOT NULL DEFAULT 0;

CREATE INDEX `EmailVerificationToken_email_createdAt_idx`
  ON `EmailVerificationToken`(`email`, `createdAt`);
