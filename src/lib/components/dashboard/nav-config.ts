// src/lib/components/dashboard/nav-config.ts
import { 
    LayoutDashboard, 
    QrCode, 
    BookOpen, 
    Calendar, 
    User, 
    ShieldCheck, 
    Building2, 
    Users 
} from '@lucide/svelte';
import { roleLabel, type Role } from '$lib/roles';

// Role type and labels live in $lib/roles so server and UI share one definition.
export type { Role };
export { roleLabel };

export interface NavItem {
    label: string;
    href: string;
    icon: typeof LayoutDashboard;
    description?: string;
}

export interface NavSection {
    label?: string;
    items: NavItem[];
}

const studentSections: NavSection[] = [
        {
            label: 'Overview',
            items: [
                { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, description: 'View your attendance summary and recent activity' },
                { label: 'Scan Attendance', href: '/scan', icon: QrCode, description: 'Scan QR codes to mark attendance' }
            ]
        },
        {
            label: 'Academics',
            items: [
                {label: 'Register Courses', href: '/courses-reg', icon: BookOpen, description: 'Enroll in new courses for the semester' },
                { label: 'My Courses', href: '/courses', icon: BookOpen, description: 'View and manage your enrolled courses' },
                { label: 'Timetable', href: '/timetable', icon: Calendar, description: 'View your class schedule and timetable' },
                { label: 'Attendance History', href: '/history', icon: Calendar, description: 'Review your attendance records' }
            ]
        },
        {
            label: 'Preferences',
            items: [
                { label: 'Profile Settings', href: '/profile', icon: User, description: 'Manage your profile information' }
            ]
        }
];

// Tools course reps (and assistants) get ON TOP of everything a student sees, for
// helping lecturers take attendance. Students never see this section. Add the rep
// routes here once they exist; the section is hidden while the list is empty.
const classRepItems: NavItem[] = [];

const classRepSections: NavSection[] = classRepItems.length
    ? [{ label: 'Class Representative', items: classRepItems }]
    : [];

// owner (shown as "Admin") and super_admin are the same thing: one menu, shared by both.
// Only routes that exist are listed; add Institutions / Users / Security here once built.
const platformSections: NavSection[] = [
        {
            label: 'System Management',
            items: [
                { label: 'Admin Dashboard', href: '/owner', icon: LayoutDashboard, description: 'View system overview' }
            ]
        }
];

export const navByRole: Record<Role, NavSection[]> = {
    student: studentSections,
    course_rep: [...studentSections, ...classRepSections],
    assistant_course_rep: [...studentSections, ...classRepSections],
    lecturer: [
        {
            label: 'Management',
            items: [
                { label: 'Attendance', href: '/lecturer/attendance', icon: Calendar, description: 'Open sessions and view attendance records' },
                { label: 'My Courses', href: '/lecturer/courses', icon: BookOpen, description: 'Manage your courses' },
                { label: 'Students', href: '/lecturer/students', icon: Users, description: 'View students in your courses' }
            ]
        }
    ],
    institution_admin: [
        {
            label: 'Institution Management',
            items: [
                { label: 'Institution Dashboard', href: '/admin', icon: LayoutDashboard, description: 'View institution overview' },
                { label: 'New Attendance Session', href: '/sessions/new', icon: QrCode, description: 'Open an attendance session' }
            ]
        }
    ],
    super_admin: platformSections,
    owner: platformSections
};