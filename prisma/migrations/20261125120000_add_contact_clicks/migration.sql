CREATE TABLE `ContactClick` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `profileId` INTEGER NOT NULL,
  `contactType` VARCHAR(191) NOT NULL,
  `visitorHash` CHAR(64) NOT NULL,
  `clickedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `ContactClick_profileId_clickedAt_idx`(`profileId`, `clickedAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ContactClick_profileId_fkey` FOREIGN KEY (`profileId`) REFERENCES `ProducerProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
