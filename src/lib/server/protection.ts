// src/lib/server/protection.ts
import { fail } from '@sveltejs/kit';

export interface SignupInputData {
    role?: string;
    university?: string;
    college?: string;
    department?: string;
    level?: string;
    surname?: string;
    firstname?: string;
    othername?: string;
    phone?: string;
    email?: string;
    matricNumber?: string;
    jambRegNo?: string;
    password?: string;
    termsAccepted?: boolean;
}

export interface SanitizedSignupData {
    role: string;
    universitySlug: string;
    college: string;
    department: string;
    level: string;
    surname: string;
    firstname: string;
    othername: string;
    matricNumber: string;
    jambRegNo: string;
    phone: string;
    email: string;
    password: string;
}

/**
 * Validates, sanitizes, and enforces security/privacy constraints for student registration.
 * Throws or returns form failures if validation fails.
 */
export function validateAndSanitizeSignup(formData: FormData): { success: false; error: ReturnType<typeof fail> } | { success: true; data: SanitizedSignupData } {
    const role = formData.get('role')?.toString().trim() ?? 'student';
    const universitySlug = formData.get('university')?.toString().trim().toUpperCase(); // Normalized slug/acronym    
    const college = formData.get('college')?.toString().trim();
    const department = formData.get('department')?.toString().trim();
    const level = formData.get('level')?.toString().trim();

    const surname = formData.get('surname')?.toString().trim();
    const firstname = formData.get('firstname')?.toString().trim();
    const othername = formData.get('othername')?.toString().trim() || '';
    const phone = formData.get('phone')?.toString().trim();
    const email = formData.get('email')?.toString().trim().toLowerCase();
    const password = formData.get('password')?.toString();
    const matricNumber = formData.get('matricNumber')?.toString().trim();
    const jambRegNo = formData.get('jambRegNo')?.toString().trim();
    const termsAccepted = formData.get('terms')?.toString();

    // 1. Data Protection & Privacy Consent Enforcement (NDPR/GDPR compliance)
    if (!termsAccepted) {
        return {
            success: false,
            error: fail(400, { message: 'You must agree to the Terms of Service and Data Protection Policy to continue.' })
        };
    }

    // 2. Comprehensive Field Requirement Check
    if (!universitySlug || !college || !department || !level || !surname || !firstname || !phone || !email || !password || !matricNumber || !jambRegNo) {
        return {
            success: false,
            error: fail(400, { message: 'All required fields must be filled.' })
        };
    }

    // 3. Password Strength Policy
    if (password.length < 8) {
        return {
            success: false,
            error: fail(400, { message: 'Password must be at least 8 characters long.' })
        };
    }

    // 4. Basic Email Format Check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return {
            success: false,
            error: fail(400, { message: 'Please provide a valid email address.' })
        };
    }

    return {
        success: true,
        data: {
            role,
            universitySlug,
            college,
            department,
            level,
            surname,
            firstname,
            othername,
            phone,
            email,
            password,
            matricNumber,
            jambRegNo
        }
    };
}