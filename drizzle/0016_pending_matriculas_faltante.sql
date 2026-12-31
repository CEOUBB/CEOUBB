CREATE TABLE IF NOT EXISTS `pending_matriculas` (
	`id` text PRIMARY KEY NOT NULL,
	`seccion_id` text NOT NULL,
	`email` text NOT NULL,
	`rol_seccion` text DEFAULT 'student' NOT NULL,
	`source_import_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`seccion_id`) REFERENCES `secciones`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_import_id`) REFERENCES `moodle_imports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_pending_matriculas_section_email` ON `pending_matriculas` (`seccion_id`,`email`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_pending_matriculas_email` ON `pending_matriculas` (`email`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_pending_matriculas_expiry` ON `pending_matriculas` (`expires_at`);