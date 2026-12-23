CREATE TABLE `custom_details` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`jacket_id` integer NOT NULL,
	`key` text,
	`content_type` text,
	`note` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`jacket_id`) REFERENCES `custom_jackets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_details_key_unique` ON `custom_details` (`key`);--> statement-breakpoint
CREATE INDEX `custom_details_jacket_idx` ON `custom_details` (`jacket_id`);--> statement-breakpoint
CREATE TABLE `custom_jackets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'enquiry' NOT NULL,
	`token` text NOT NULL,
	`title` text,
	`name` text,
	`phone` text,
	`email` text,
	`city` text,
	`address1` text,
	`notes` text,
	`size` text,
	`measurements` text DEFAULT '{}' NOT NULL,
	`price` integer,
	`cost` integer,
	`order_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_jackets_token_unique` ON `custom_jackets` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `custom_jackets_orderId_unique` ON `custom_jackets` (`order_id`);--> statement-breakpoint
CREATE INDEX `custom_jackets_status_idx` ON `custom_jackets` (`status`);--> statement-breakpoint
CREATE TABLE `custom_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`jacket_id` integer NOT NULL,
	`method` text NOT NULL,
	`amount` integer NOT NULL,
	`received_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`jacket_id`) REFERENCES `custom_jackets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `custom_payments_jacket_idx` ON `custom_payments` (`jacket_id`);