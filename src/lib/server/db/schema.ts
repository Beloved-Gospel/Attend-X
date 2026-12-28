// src/lib/server/db/schema.ts
import {
	pgTable,
	pgEnum,
	text,
	timestamp,
	boolean,
	uuid,
	real,
	integer,
	uniqueIndex,
	index
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ---------- Enums ----------

export const userRoleEnum = pgEnum('user_role', [
	'assistant_course_rep',
	'course_rep',
	'institution_admin',
	'lecturer',
	'student',
	'owner',
	'super_admin'
]);

export const attendanceStatusEnum = pgEnum('attendance_status', ['present', 'late', 'absent']);

// ---------- Institutions ----------

// in src/lib/server/db/schema.ts — institution table
export const institution = pgTable('institution', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	slug: text('slug').notNull().unique(),
	sabifyUniversityId: text('sabify_university_id').unique(), // ← ADD THIS
	address: text('address'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const institutionRelations = relations(institution, ({ many }) => ({
	users: many(user),
	attendanceSessions: many(attendanceSession),
	courses: many(course)
}));

// ---------- Users ----------

export const user = pgTable(
	'user',
	{
		id: uuid('id').primaryKey().defaultRandom(),

		// Every user belongs to an institution EXCEPT owner and super_admin (platform
		// roles), so this stays nullable.
		institutionId: uuid('institution_id').references(() => institution.id, {
			onDelete: 'cascade'
		}),

		role: userRoleEnum('role').notNull().default('student'),

		// Profile / Names
		name: text('name'), // Full name fallback or computed
		surname: text('surname'),
		firstname: text('firstname'),
		othername: text('othername'),

		email: text('email').notNull().unique(),
		phone: text('phone').unique(),
		passwordHash: text('password_hash').notNull(),

		emailVerified: boolean('email_verified').notNull().default(false),

		// Academic / institutional fields (relevant for students & staff)
		matricNumber: text('matric_number').unique(),
		jambRegNo: text('jamb_reg_no').unique(),
		college: text('college'),
		department: text('department'),
		level: text('level'),

		// Biometric: JSON-stringified face descriptor embedding.
		// No unique constraint: (a) two captures of the same face are never
		// byte-identical, so a UNIQUE check can't meaningfully dedupe them —
		// that's what compareFaceEmbeddings' cosine similarity is for — and
		// (b) the serialized array exceeds Postgres's 8191-byte btree index
		// row limit anyway.
		faceEmbedding: text('face_embedding'),

		theme: text('theme').notNull().default('light'),
		bio: text('bio'),
		state: text('state'),
		lga: text('lga'),
		address: text('address'),
		secondaryPhone: text('secondary_phone').unique(),
		secondaryEmail: text('secondary_email').unique(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		avatar: text('avatar'),
		// Sabify SSO linkage
		sabifyUserId: text('sabify_user_id').unique(),
		sabifyApiToken: text('sabify_api_token'),
		sabifyRefreshToken: text('sabify_refresh_token')
	},
	(table) => [
		// Email must be unique within an institution, not globally —
		// two different institutions may have a user with the same email.
		// Super-admins (institutionId null) still need a globally unique email,
		// enforced separately below via a partial index in a migration if needed.
		uniqueIndex('user_institution_email_idx').on(table.institutionId, table.email),
		index('user_matric_idx').on(table.matricNumber)
	]
);

export const userRelations = relations(user, ({ one, many }) => ({
	institution: one(institution, {
		fields: [user.institutionId],
		references: [institution.id]
	}),
	sessions: many(session),
	passwordResetTokens: many(passwordResetTokens),
	attendanceRecords: many(attendanceRecord),
	lecturerSessions: many(attendanceSession),
	courseEnrollments: many(courseEnrollment),
	notifications: many(notification)
}));

// ---------- Sessions (opaque token auth) ----------

export const session = pgTable(
	'session',
	{
		// Stores the SHA-256 hash of the raw token, never the raw token itself.
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

		// Useful for security auditing / "log out other devices"
		userAgent: text('user_agent'),
		ipAddress: text('ip_address')
	},
	(table) => [index('session_user_idx').on(table.userId)]
);

export const sessionRelations = relations(session, ({ one }) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id]
	})
}));

// ---------- Attendance sessions (a lecturer opens a window for a class) ----------

export const attendanceSession = pgTable(
	'attendance_session',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		institutionId: uuid('institution_id')
			.notNull()
			.references(() => institution.id, { onDelete: 'cascade' }),
		lecturerId: uuid('lecturer_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),

		courseCode: text('course_code').notNull(),
		courseTitle: text('course_title'),

		// NEW: the short code students type in to check in (e.g. "A9B2X7")
		code: text('code').notNull(),

		latitude: real('latitude').notNull(),
		longitude: real('longitude').notNull(),
		radiusMeters: integer('radius_meters').notNull().default(50),

		isOpen: boolean('is_open').notNull().default(true),
		opensAt: timestamp('opens_at', { withTimezone: true }).notNull().defaultNow(),
		closesAt: timestamp('closes_at', { withTimezone: true }),

		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		index('attendance_session_institution_idx').on(table.institutionId),
		index('attendance_session_lecturer_idx').on(table.lecturerId),
		index('attendance_session_code_idx').on(table.code)
	]
);

export const attendanceSessionRelations = relations(attendanceSession, ({ one, many }) => ({
	institution: one(institution, {
		fields: [attendanceSession.institutionId],
		references: [institution.id]
	}),
	lecturer: one(user, {
		fields: [attendanceSession.lecturerId],
		references: [user.id]
	}),
	records: many(attendanceRecord)
}));

// ---------- Attendance records (a student's check-in against a session) ----------

export const attendanceRecord = pgTable(
	'attendance_record',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		attendanceSessionId: uuid('attendance_session_id')
			.notNull()
			.references(() => attendanceSession.id, { onDelete: 'cascade' }),
		studentId: uuid('student_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),

		status: attendanceStatusEnum('status').notNull().default('present'),

		checkedInAt: timestamp('checked_in_at', { withTimezone: true }).notNull().defaultNow(),
		latitude: real('latitude'),
		longitude: real('longitude'),
		distanceMeters: real('distance_meters'),

		// Whether the face capture at check-in was accepted (future: match confidence score)
		faceVerified: boolean('face_verified').notNull().default(false)
	},
	(table) => [
		uniqueIndex('attendance_record_unique_idx').on(table.attendanceSessionId, table.studentId),
		index('attendance_record_student_idx').on(table.studentId)
	]
);

export const attendanceRecordRelations = relations(attendanceRecord, ({ one }) => ({
	attendanceSession: one(attendanceSession, {
		fields: [attendanceRecord.attendanceSessionId],
		references: [attendanceSession.id]
	}),
	student: one(user, {
		fields: [attendanceRecord.studentId],
		references: [user.id]
	})
}));

// ---------- Password Reset Tokens (OTP verification flow) ----------

export const passwordResetTokens = pgTable(
	'password_reset_token',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		token: text('token').notNull(), // Stores the 6-digit OTP code or secure hash
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('password_reset_user_idx').on(table.userId)]
);

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
	user: one(user, {
		fields: [passwordResetTokens.userId],
		references: [user.id]
	})
}));

// ---------- Courses ----------

export const course = pgTable(
	'course',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		institutionId: uuid('institution_id')
			.notNull()
			.references(() => institution.id, { onDelete: 'cascade' }),
		lecturerId: uuid('lecturer_id').references(() => user.id, { onDelete: 'set null' }),
		courseCode: text('course_code').notNull(),
		courseTitle: text('course_title').notNull(),
		sabifyCourseId: text('sabify_course_id').unique(),

		// already present
		department: text('department').notNull(),
		level: text('level').notNull(),

		// ── new Sabify metadata ──────────────────────────────────────
		creditUnits: integer('credit_units'),
		semesterType: integer('semester_type'), // 1 | 2 | …
		semester: text('semester'),             // e.g. "Semester 1"
		sessionId: text('session_id'),          // Sabify academic session id
		sessionName: text('session_name'),      // e.g. "2025/2026"

		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		index('course_institution_idx').on(table.institutionId),
		uniqueIndex('institution_course_code_idx').on(table.institutionId, table.courseCode)
	]
);

export const courseRelations = relations(course, ({ one, many }) => ({
	institution: one(institution, {
		fields: [course.institutionId],
		references: [institution.id]
	}),
	lecturer: one(user, {
		fields: [course.lecturerId],
		references: [user.id]
	}),
	enrollments: many(courseEnrollment)
}));

// ---------- Course Enrollments (Student Course Registrations) ----------

export const courseEnrollment = pgTable(
	'course_enrollment',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		courseId: uuid('course_id')
			.notNull()
			.references(() => course.id, { onDelete: 'cascade' }),
		studentId: uuid('student_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		manuallyOverridden: boolean('manually_overridden').notNull().default(false) // true if admin manually added this enrollment
	},
	(table) => [
		uniqueIndex('course_enrollment_unique_idx').on(table.courseId, table.studentId),
		index('course_enrollment_student_idx').on(table.studentId)
	]
);

export const courseEnrollmentRelations = relations(courseEnrollment, ({ one, many }) => ({
	course: one(course, {
		fields: [courseEnrollment.courseId],
		references: [course.id]
	}),
	student: one(user, {
		fields: [courseEnrollment.studentId],
		references: [user.id]
	}),
	lectures: many(courseLecture)
}));

// ---------- Notifications ----------

export const notification = pgTable(
	'notification',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		message: text('message').notNull(),
		type: text('type').notNull().default('info'), // e.g., 'attendance', 'announcement', 'system'
		read: boolean('read').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('notification_user_idx').on(table.userId)]
);

export const notificationRelations = relations(notification, ({ one }) => ({
	user: one(user, {
		fields: [notification.userId],
		references: [user.id]
	})
}));

// ---------- Course Lectures (personal / synced timetable slots) ----------
// Linked to a specific enrollment so each student can have their own view
// of lecture times (useful when sections differ or after manual edits).

export const courseLecture = pgTable(
	'course_lecture',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		enrollmentId: uuid('enrollment_id')
			.notNull()
			.references(() => courseEnrollment.id, { onDelete: 'cascade' }),
		lecturerName: text('lecturer_name').notNull(),
		hall: text('hall'),
		dayOfWeek: integer('day_of_week').notNull(), // 0=Sun … 6=Sat (JS getDay())
		startTime: text('start_time').notNull(), // HH:MM 24h
		endTime: text('end_time').notNull(), // HH:MM 24h
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		index('course_lecture_enrollment_idx').on(table.enrollmentId),
		index('course_lecture_day_idx').on(table.dayOfWeek)
	]
);

export const courseLectureRelations = relations(courseLecture, ({ one }) => ({
	enrollment: one(courseEnrollment, {
		fields: [courseLecture.enrollmentId],
		references: [courseEnrollment.id]
	})
}));

// ---------- Sabify face verifications (hosted capture) ----------
//
// One row per "Verify with Sabify" attempt. `nonce` is what we send to Sabify and
// what comes back on /api/face/return?state=<nonce>; `ticket` is kept server-side
// only, to redeem the outcome. status stays 'PENDING' until the outcome is redeemed
// (redeeming is once-only on Sabify's side, so the result is cached here and the
// return URL can be refreshed safely). No biometric data is stored.

export const faceVerification = pgTable(
	'face_verification',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		nonce: text('nonce').notNull(),
		ticket: text('ticket'),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		attendanceSessionId: uuid('attendance_session_id')
			.notNull()
			.references(() => attendanceSession.id, { onDelete: 'cascade' }),
		status: text('status').notNull().default('PENDING'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		completedAt: timestamp('completed_at', { withTimezone: true })
	},
	(table) => [
		uniqueIndex('face_verification_nonce_idx').on(table.nonce),
		index('face_verification_user_session_idx').on(table.userId, table.attendanceSessionId)
	]
);