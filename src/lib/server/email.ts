// src/lib/server/email.ts
import nodemailer from 'nodemailer';
import { 
    SMTP_HOST, 
    SMTP_PORT, 
    SMTP_USER, 
    SMTP_PASS, 
    EMAIL_FROM 
} from '$env/static/private';

// Create a single reusable transporter instance
const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465, // true for 465, false for other ports
    auth: {
        user: SMTP_USER,
        pass: SMTP_PASS
    }
});

interface SendEmailOptions {
    to: string;
    subject: string;
    html: string;
    text?: string;
}

/**
 * Single source of truth helper to dispatch emails application-wide.
 */
export async function sendEmail({ to, subject, html, text }: SendEmailOptions) {
    try {
        const info = await transporter.sendMail({
            from: EMAIL_FROM || 'no-reply@yourdomain.com',
            to,
            subject,
            text: text || html.replace(/<[^>]*>?/gm, ''), // Fallback plain text cleanup
            html
        });

        console.log('Email sent successfully: %s', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('Error dispatching email:', error);
        return { success: false, error };
    }
}

/**
 * Specialized template helper for the Password Reset OTP flow
 */
export async function sendPasswordResetEmail(to: string, otpCode: string) {
    const subject = 'Password Reset Verification Code';
    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px;">
            <h2 style="color: #4f46e5; text-align: center;">Password Reset Request</h2>
            <p>You have requested to reset your password. Use the secure 6-digit verification code below:</p>
            <div style="text-align: center; margin: 30px 0;">
                <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; background: #f3f4f6; padding: 12px 24px; border-radius: 8px; color: #111827;">
                    ${otpCode}
                </span>
            </div>
            <p style="font-size: 13px; color: #6b7280;">This code expires in 15 minutes. If you did not request this change, please ignore this email.</p>
        </div>
    `;

    return await sendEmail({ to, subject, html });
}