CREATE INDEX IF NOT EXISTS `idx_matriculas_usuario_estado` ON `matriculas` (`usuario_id`,`estado`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_support_requests_created_at` ON `solicitudes_soporte` (`created_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_grade_audit_aged_ip` ON `grade_audit_logs` (`timestamp`,`id`) WHERE `ip_address` IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_grade_audit_actor` ON `grade_audit_logs` (`actor_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_grade_audit_student` ON `grade_audit_logs` (`student_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_interop_progress_user` ON `interop_progress` (`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_interop_statements_user` ON `interop_statements` (`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_sessions_user_created` ON `sessions` (`user_id`,`created_at`,`expires_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_matriculas_usuario_estado_seccion` ON `matriculas` (`usuario_id`,`estado`,`seccion_id`,`rol_seccion`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_matriculas_seccion_estado_usuario` ON `matriculas` (`seccion_id`,`estado`,`usuario_id`,`rol_seccion`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_adecca_run_items_pending` ON `adecca_import_run_items` (`import_id`,`run_token`,`applied_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_soporte_user` ON `solicitudes_soporte` (`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_moodle_imports_actor` ON `moodle_imports` (`actor_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_adecca_imports_actor` ON `adecca_imports` (`actor_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_assistant_user` ON `assistant_assignments` (`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_assistant_created_by` ON `assistant_assignments` (`created_by`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_matriculas_pendientes_imported_by` ON `matriculas_pendientes` (`imported_by`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_interop_tools_created_by` ON `interop_tools` (`created_by`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_interop_resources_created_by` ON `interop_resources` (`created_by`);
