// src/lib/server/password.ts
import { hash, verify } from '@node-rs/argon2';

// Recommended baseline params (OWASP): memory 19MB+, iterations 2+, parallelism 1
const ARGON2_OPTS = {
	memoryCost: 19456,
	timeCost: 2,
	outputLen: 32,
	parallelism: 1
};

export async function hashPassword(password: string): Promise<string> {
	return hash(password, ARGON2_OPTS);
}

export async function verifyPassword(hashedPassword: string, password: string): Promise<boolean> {
	return verify(hashedPassword, password, ARGON2_OPTS);
}