import { pgTable, index, foreignKey, uuid, text, timestamp, real, integer, boolean, uniqueIndex, unique, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const attendanceStatus = pgEnum("attendance_status", ['present', 'late', 'absent'])
export const userRole = pgEnum("user_role", ['assistant_course_rep', 'course_rep', 'institution_admin', 'lecturer', 'student'])


export const passwordResetToken = pgTable("password_reset_token", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	token: text().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("password_reset_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "password_reset_token_user_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const attendanceSession = pgTable("attendance_session", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	institutionId: uuid("institution_id").notNull(),
	lecturerId: uuid("lecturer_id").notNull(),
	courseCode: text("course_code").notNull(),
	courseTitle: text("course_title"),
	latitude: real().notNull(),
	longitude: real().notNull(),
	radiusMeters: integer("radius_meters").default(50).notNull(),
	isOpen: boolean("is_open").default(true).notNull(),
	opensAt: timestamp("opens_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	closesAt: timestamp("closes_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	code: text().notNull(),
}, (table) => [
	index("attendance_session_code_idx").using("btree", table.code.asc().nullsLast().op("text_ops")),
	index("attendance_session_institution_idx").using("btree", table.institutionId.asc().nullsLast().op("uuid_ops")),
	index("attendance_session_lecturer_idx").using("btree", table.lecturerId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.institutionId],
			foreignColumns: [institution.id],
			name: "attendance_session_institution_id_institution_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.lecturerId],
			foreignColumns: [user.id],
			name: "attendance_session_lecturer_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const session = pgTable("session", {
	id: text().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	userAgent: text("user_agent"),
	ipAddress: text("ip_address"),
}, (table) => [
	index("session_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "session_user_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const attendanceRecord = pgTable("attendance_record", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	attendanceSessionId: uuid("attendance_session_id").notNull(),
	studentId: uuid("student_id").notNull(),
	status: attendanceStatus().default('present').notNull(),
	checkedInAt: timestamp("checked_in_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	latitude: real(),
	longitude: real(),
	distanceMeters: real("distance_meters"),
	faceVerified: boolean("face_verified").default(false).notNull(),
}, (table) => [
	index("attendance_record_student_idx").using("btree", table.studentId.asc().nullsLast().op("uuid_ops")),
	uniqueIndex("attendance_record_unique_idx").using("btree", table.attendanceSessionId.asc().nullsLast().op("uuid_ops"), table.studentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.studentId],
			foreignColumns: [user.id],
			name: "attendance_record_student_id_user_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.attendanceSessionId],
			foreignColumns: [attendanceSession.id],
			name: "attendance_record_attendance_session_id_attendance_session_id_f"
		}).onDelete("cascade"),
]);

export const institution = pgTable("institution", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	address: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	sabifyUniversityId: text("sabify_university_id"),
}, (table) => [
	unique("institution_slug_unique").on(table.slug),
	unique("institution_sabify_university_id_unique").on(table.sabifyUniversityId),
]);

export const user = pgTable("user", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	institutionId: uuid("institution_id"),
	role: userRole().default('student').notNull(),
	name: text(),
	surname: text(),
	firstname: text(),
	othername: text(),
	email: text().notNull(),
	phone: text(),
	passwordHash: text("password_hash").notNull(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	matricNumber: text("matric_number"),
	jambRegNo: text("jamb_reg_no"),
	college: text(),
	department: text(),
	level: text(),
	faceEmbedding: text("face_embedding"),
	theme: text().default('light').notNull(),
	bio: text(),
	state: text(),
	lga: text(),
	address: text(),
	secondaryPhone: text("secondary_phone"),
	secondaryEmail: text("secondary_email"),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	avatar: text(),
	sabifyUserId: text("sabify_user_id"),
	sabifyApiToken: text("sabify_api_token"),
	sabifyRefreshToken: text("sabify_refresh_token"),
}, (table) => [
	uniqueIndex("user_institution_email_idx").using("btree", table.institutionId.asc().nullsLast().op("text_ops"), table.email.asc().nullsLast().op("uuid_ops")),
	index("user_matric_idx").using("btree", table.matricNumber.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.institutionId],
			foreignColumns: [institution.id],
			name: "user_institution_id_institution_id_fk"
		}).onDelete("cascade"),
	unique("user_email_unique").on(table.email),
	unique("user_phone_unique").on(table.phone),
	unique("user_matric_number_unique").on(table.matricNumber),
	unique("user_jamb_reg_no_unique").on(table.jambRegNo),
	unique("user_secondary_phone_unique").on(table.secondaryPhone),
	unique("user_secondary_email_unique").on(table.secondaryEmail),
	unique("user_sabify_user_id_unique").on(table.sabifyUserId),
]);

export const courseEnrollment = pgTable("course_enrollment", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	courseId: uuid("course_id").notNull(),
	studentId: uuid("student_id").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	manuallyOverridden: boolean("manually_overridden").default(false).notNull(),
}, (table) => [
	index("course_enrollment_student_idx").using("btree", table.studentId.asc().nullsLast().op("uuid_ops")),
	uniqueIndex("course_enrollment_unique_idx").using("btree", table.courseId.asc().nullsLast().op("uuid_ops"), table.studentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.courseId],
			foreignColumns: [course.id],
			name: "course_enrollment_course_id_course_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.studentId],
			foreignColumns: [user.id],
			name: "course_enrollment_student_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const notification = pgTable("notification", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	title: text().notNull(),
	message: text().notNull(),
	type: text().default('info').notNull(),
	read: boolean().default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("notification_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "notification_user_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const courseLecture = pgTable("course_lecture", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	enrollmentId: uuid("enrollment_id").notNull(),
	lecturerName: text("lecturer_name").notNull(),
	hall: text(),
	dayOfWeek: integer("day_of_week").notNull(),
	startTime: text("start_time").notNull(),
	endTime: text("end_time").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("course_lecture_day_idx").using("btree", table.dayOfWeek.asc().nullsLast().op("int4_ops")),
	index("course_lecture_enrollment_idx").using("btree", table.enrollmentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.enrollmentId],
			foreignColumns: [courseEnrollment.id],
			name: "course_lecture_enrollment_id_course_enrollment_id_fk"
		}).onDelete("cascade"),
]);

export const course = pgTable("course", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	institutionId: uuid("institution_id").notNull(),
	courseCode: text("course_code").notNull(),
	courseTitle: text("course_title").notNull(),
	department: text().notNull(),
	level: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	lecturerId: uuid("lecturer_id"),
	sabifyCourseId: text("sabify_course_id"),
	creditUnits: integer("credit_units"),
	semesterType: integer("semester_type"),
	semester: text(),
	sessionId: text("session_id"),
	sessionName: text("session_name"),
}, (table) => [
	index("course_institution_idx").using("btree", table.institutionId.asc().nullsLast().op("uuid_ops")),
	uniqueIndex("institution_course_code_idx").using("btree", table.institutionId.asc().nullsLast().op("uuid_ops"), table.courseCode.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.institutionId],
			foreignColumns: [institution.id],
			name: "course_institution_id_institution_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.lecturerId],
			foreignColumns: [user.id],
			name: "course_lecturer_id_user_id_fk"
		}).onDelete("set null"),
	unique("course_sabify_course_id_unique").on(table.sabifyCourseId),
]);

export const faceVerification = pgTable("face_verification", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	nonce: text().notNull(),
	ticket: text(),
	userId: uuid("user_id").notNull(),
	attendanceSessionId: uuid("attendance_session_id").notNull(),
	status: text().default('PENDING').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	completedAt: timestamp("completed_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	uniqueIndex("face_verification_nonce_idx").using("btree", table.nonce.asc().nullsLast().op("text_ops")),
	index("face_verification_user_session_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.attendanceSessionId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "face_verification_user_id_user_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.attendanceSessionId],
			foreignColumns: [attendanceSession.id],
			name: "face_verification_attendance_session_id_attendance_session_id_f"
		}).onDelete("cascade"),
]);
