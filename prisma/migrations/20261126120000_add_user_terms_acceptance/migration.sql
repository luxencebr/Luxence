ALTER TABLE `User`
  ADD COLUMN `termsAccepted` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `termsAcceptedAt` DATETIME(3) NULL,
  ADD COLUMN `termsVersion` VARCHAR(191) NULL,
  ADD COLUMN `imageUseAccepted` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `imageUseAcceptedAt` DATETIME(3) NULL,
  ADD COLUMN `imageUseTermsVersion` VARCHAR(191) NULL;
