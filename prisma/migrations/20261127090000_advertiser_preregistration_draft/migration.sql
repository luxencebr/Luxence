ALTER TABLE `Producer`
  ADD COLUMN `isPreRegistrationDraft` BOOLEAN NOT NULL DEFAULT false,
  MODIFY `birthday` DATETIME(3) NULL,
  MODIFY `nationality` VARCHAR(191) NULL,
  MODIFY `document` VARCHAR(191) NULL,
  MODIFY `phone` VARCHAR(191) NULL,
  MODIFY `documentFrontPhoto` VARCHAR(191) NULL,
  MODIFY `documentBackPhoto` VARCHAR(191) NULL,
  MODIFY `selfieWithDocument` VARCHAR(191) NULL;
