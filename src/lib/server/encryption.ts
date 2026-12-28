// src/lib/server/encryption.ts
import crypto from 'node:crypto';
import { env } from '$env/dynamic/private';

const ALGORITHM = 'aes-256-gcm';

function getKey(): Buffer {
    const secret = env.ENCRYPTION_KEY;
    if (!secret) {
        throw new Error('ENCRYPTION_KEY is not set in environment variables');
    }
    // Hash the secret to ensure it's always exactly 32 bytes
    return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts plaintext string into a secure ciphertext string (IV:AuthTag:Ciphertext format)
 */
export function encryptData(text: string | null | undefined): string | null {
    if (!text) return null;
    
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag().toString('hex');
    const ivHex = Buffer.from(iv).toString('hex');

    return `${ivHex}:${authTag}:${encrypted}`;
}

/**
 * Decrypts a ciphertext string back into plaintext
 */
export function decryptData(encryptedText: string | null | undefined): string | null {
    if (!encryptedText) return null;

    try {
        const [ivHex, authTagHex, encrypted] = encryptedText.split(':');
        if (!ivHex || !authTagHex || !encrypted) return encryptedText; // Fallback if unencrypted legacy data

        const decipher = crypto.createDecipheriv(
            ALGORITHM, 
            getKey(), 
            Buffer.from(ivHex, 'hex')
        );
        
        decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
        
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        
        return decrypted;
    } catch (err) {
        console.error('Decryption failed:', err);
        return null;
    }
}