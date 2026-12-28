// src/lib/roles.ts
//
// Single source of truth for AttendX roles: the type, the groups, the display
// labels and the "is this user a ...?" helpers. Import from here instead of
// comparing against role strings (role === 'student') in routes and layouts,
// because that is how course_rep / assistant_course_rep get missed.
//
// owner and super_admin are the same thing as far as access goes ("platform"
// roles) - they belong to no institution. Every other role must belong to one.
// Sabify sign-in only ever assigns `owner` (super_admin is kept so existing rows
// and old code keep working).

export const ROLES = [
	'student',
	'course_rep',
	'assistant_course_rep',
	'lecturer',
	'institution_admin',
	'super_admin',
	'owner'
] as const;

export type Role = (typeof ROLES)[number];

export const PLATFORM_ROLES = ['owner', 'super_admin'] as const;

// Course reps and assistant course reps are students first: they see everything a
// student sees (plus rep tools for assisting lecturers).
export const STUDENT_ROLES = ['student', 'course_rep', 'assistant_course_rep'] as const;

export const REP_ROLES = ['course_rep', 'assistant_course_rep'] as const;

export const ADMIN_ROLES = ['institution_admin', 'super_admin', 'owner'] as const;

type MaybeRole = string | null | undefined;

const has = (list: readonly string[], role: MaybeRole): boolean => !!role && list.includes(role);

export const isPlatformRole = (role: MaybeRole): boolean => has(PLATFORM_ROLES, role);
/** student, course_rep and assistant_course_rep. */
export const isStudentRole = (role: MaybeRole): boolean => has(STUDENT_ROLES, role);
/** course_rep and assistant_course_rep only. */
export const isRepRole = (role: MaybeRole): boolean => has(REP_ROLES, role);
export const isLecturerRole = (role: MaybeRole): boolean => role === 'lecturer';
export const isInstitutionAdminRole = (role: MaybeRole): boolean => role === 'institution_admin';
/** institution_admin, owner and super_admin. */
export const isAdminRole = (role: MaybeRole): boolean => has(ADMIN_ROLES, role);
export const isRole = (role: MaybeRole): role is Role => has(ROLES, role);

/** Short display name for a role. The platform role is shown as "Admin". */
export const roleName: Record<Role, string> = {
	student: 'Student',
	course_rep: 'Course Rep',
	assistant_course_rep: 'Assistant Course Rep',
	lecturer: 'Lecturer',
	institution_admin: 'Institution Admin',
	super_admin: 'Admin',
	owner: 'Admin'
};

export const roleLabel: Record<Role, string> = {
	student: 'Student Portal',
	course_rep: 'Course Rep Portal',
	assistant_course_rep: 'Assistant Course Rep Portal',
	lecturer: 'Lecturer Portal',
	institution_admin: 'Institution Admin Portal',
	super_admin: 'Admin Portal',
	owner: 'Admin Portal'
};

/** Where a signed-in user lands. Use this for every post-login / wrong-portal redirect. */
export function homePathForRole(role: MaybeRole): string {
	if (isPlatformRole(role)) return '/owner';
	if (isInstitutionAdminRole(role)) return '/admin';
	if (isLecturerRole(role)) return '/lecturer/attendance';
	return '/dashboard'; // student, course_rep, assistant_course_rep
}