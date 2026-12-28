import { relations } from "drizzle-orm/relations";
import { user, passwordResetToken, institution, attendanceSession, session, attendanceRecord, course, courseEnrollment, notification, courseLecture, faceVerification } from "./schema";

export const passwordResetTokenRelations = relations(passwordResetToken, ({one}) => ({
	user: one(user, {
		fields: [passwordResetToken.userId],
		references: [user.id]
	}),
}));

export const userRelations = relations(user, ({one, many}) => ({
	passwordResetTokens: many(passwordResetToken),
	attendanceSessions: many(attendanceSession),
	sessions: many(session),
	attendanceRecords: many(attendanceRecord),
	institution: one(institution, {
		fields: [user.institutionId],
		references: [institution.id]
	}),
	courseEnrollments: many(courseEnrollment),
	notifications: many(notification),
	courses: many(course),
	faceVerifications: many(faceVerification),
}));

export const attendanceSessionRelations = relations(attendanceSession, ({one, many}) => ({
	institution: one(institution, {
		fields: [attendanceSession.institutionId],
		references: [institution.id]
	}),
	user: one(user, {
		fields: [attendanceSession.lecturerId],
		references: [user.id]
	}),
	attendanceRecords: many(attendanceRecord),
	faceVerifications: many(faceVerification),
}));

export const institutionRelations = relations(institution, ({many}) => ({
	attendanceSessions: many(attendanceSession),
	users: many(user),
	courses: many(course),
}));

export const sessionRelations = relations(session, ({one}) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id]
	}),
}));

export const attendanceRecordRelations = relations(attendanceRecord, ({one}) => ({
	user: one(user, {
		fields: [attendanceRecord.studentId],
		references: [user.id]
	}),
	attendanceSession: one(attendanceSession, {
		fields: [attendanceRecord.attendanceSessionId],
		references: [attendanceSession.id]
	}),
}));

export const courseEnrollmentRelations = relations(courseEnrollment, ({one, many}) => ({
	course: one(course, {
		fields: [courseEnrollment.courseId],
		references: [course.id]
	}),
	user: one(user, {
		fields: [courseEnrollment.studentId],
		references: [user.id]
	}),
	courseLectures: many(courseLecture),
}));

export const courseRelations = relations(course, ({one, many}) => ({
	courseEnrollments: many(courseEnrollment),
	institution: one(institution, {
		fields: [course.institutionId],
		references: [institution.id]
	}),
	user: one(user, {
		fields: [course.lecturerId],
		references: [user.id]
	}),
}));

export const notificationRelations = relations(notification, ({one}) => ({
	user: one(user, {
		fields: [notification.userId],
		references: [user.id]
	}),
}));

export const courseLectureRelations = relations(courseLecture, ({one}) => ({
	courseEnrollment: one(courseEnrollment, {
		fields: [courseLecture.enrollmentId],
		references: [courseEnrollment.id]
	}),
}));

export const faceVerificationRelations = relations(faceVerification, ({one}) => ({
	user: one(user, {
		fields: [faceVerification.userId],
		references: [user.id]
	}),
	attendanceSession: one(attendanceSession, {
		fields: [faceVerification.attendanceSessionId],
		references: [attendanceSession.id]
	}),
}));