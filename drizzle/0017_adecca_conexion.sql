CREATE TABLE IF NOT EXISTS `adecca_accounts` (
	`user_id` text PRIMARY KEY NOT NULL,
	`adecca_user_id` text NOT NULL,
	`consent_version` text NOT NULL,
	`consented_at` text NOT NULL,
	`session_cipher` text,
	`session_expires_at` text,
	`courses_synced_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_adecca_accounts_adecca_user` ON `adecca_accounts` (`adecca_user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_adecca_accounts_session_expiry` ON `adecca_accounts` (`session_expires_at`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `adecca_courses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`adecca_course_id` text NOT NULL,
	`name` text NOT NULL,
	`coordinator` text NOT NULL,
	`period` text NOT NULL,
	`campus` text NOT NULL,
	`position` integer NOT NULL,
	`current` integer NOT NULL,
	`tree_json` text,
	`tree_synced_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `adecca_accounts`(`user_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_adecca_courses_user_course` ON `adecca_courses` (`user_id`,`adecca_course_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `adecca_files` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`course_id` text NOT NULL,
	`module_id` text NOT NULL,
	`adecca_file_id` text NOT NULL,
	`name` text NOT NULL,
	`size` text NOT NULL,
	`date` text NOT NULL,
	`description` text NOT NULL,
	`position` integer NOT NULL,
	`link_cipher` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `adecca_accounts`(`user_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `adecca_courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_adecca_files_course_module_file` ON `adecca_files` (`course_id`,`module_id`,`adecca_file_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_adecca_files_user` ON `adecca_files` (`user_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `adecca_login_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`key_hash` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_adecca_login_attempts_key_created` ON `adecca_login_attempts` (`key_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_adecca_login_attempts_created` ON `adecca_login_attempts` (`created_at`);
