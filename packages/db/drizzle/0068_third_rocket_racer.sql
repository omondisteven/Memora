CREATE TABLE `videoTranscripts` (
	`id` text PRIMARY KEY NOT NULL,
	`bookmarkId` text NOT NULL,
	`assetId` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`text` text,
	`createdAt` integer NOT NULL,
	`modifiedAt` integer,
	FOREIGN KEY (`bookmarkId`) REFERENCES `bookmarks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assetId`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `videoTranscripts_bookmarkId_unique` ON `videoTranscripts` (`bookmarkId`);--> statement-breakpoint
CREATE INDEX `videoTranscripts_bookmarkId_idx` ON `videoTranscripts` (`bookmarkId`);--> statement-breakpoint
CREATE INDEX `videoTranscripts_status_idx` ON `videoTranscripts` (`status`);