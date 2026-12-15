CREATE INDEX IF NOT EXISTS `idx_matriculas_usuario_estado` ON `matriculas` (`usuario_id`, `estado`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_support_requests_created_at` ON `solicitudes_soporte` (`created_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_grade_audit_aged_ip` ON `grade_audit_logs` (`timestamp`, `id`) WHERE `ip_address` IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_grade_audit_actor` ON `grade_audit_logs` (`actor_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_grade_audit_student` ON `grade_audit_logs` (`student_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_interop_progress_user` ON `interop_progress` (`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_interop_statements_user` ON `interop_statements` (`user_id`);
