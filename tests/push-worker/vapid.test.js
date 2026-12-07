import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fromBase64url, importVapidKey, signVapidJwt, toBase64url } from '../../push-worker/src/vapid.js';

function createKeys() {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const { x, y } = publicKey.export({ format: 'jwk' });
    const { d } = privateKey.export({ format: 'jwk' });
    const raw = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]);

    return { publicKey: raw.toString('base64url'), privateKey: d };
}

const decodeJson = (part) => JSON.parse(new TextDecoder().decode(fromBase64url(part)));

describe('base64url', () => {
    it('round-trips bytes without padding or url-unsafe characters', () => {
        const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
        const text = toBase64url(bytes);

        expect(text).not.toMatch(/[+/=]/);
        expect(fromBase64url(text)).toEqual(bytes);
    });
});

describe('signVapidJwt', () => {
    it('signs an ES256 token the public key verifies', async () => {
        const keys = createKeys();
        const key = await importVapidKey(keys.publicKey, keys.privateKey);
        const expiresAt = Date.UTC(2026, 11, 6, 12, 0, 0, 500);
        const token = await signVapidJwt(key, {
            audience: 'https://fcm.googleapis.com',
            subject: 'https://rsparkle.github.io/gacha-manager/',
            expiresAt,
        });
        const [header, claims, signature] = token.split('.');

        expect(decodeJson(header)).toEqual({ typ: 'JWT', alg: 'ES256' });
        expect(decodeJson(claims)).toEqual({
            aud: 'https://fcm.googleapis.com',
            exp: Math.floor(expiresAt / 1000),
            sub: 'https://rsparkle.github.io/gacha-manager/',
        });

        const verifyKey = await crypto.subtle.importKey(
            'raw',
            fromBase64url(keys.publicKey),
            { name: 'ECDSA', namedCurve: 'P-256' },
            false,
            ['verify'],
        );
        const valid = await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            verifyKey,
            fromBase64url(signature),
            new TextEncoder().encode(`${header}.${claims}`),
        );

        expect(fromBase64url(signature)).toHaveLength(64);
        expect(valid).toBe(true);
    });
});
