const encoder = new TextEncoder();

export function toBase64url(bytes) {
    let binary = '';

    for (const byte of bytes) binary += String.fromCharCode(byte);

    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64url(text) {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));

    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

const encodeJson = (value) => toBase64url(encoder.encode(JSON.stringify(value)));

export function importVapidKey(publicKey, privateKey) {
    const raw = fromBase64url(publicKey);

    return crypto.subtle.importKey(
        'jwk',
        {
            kty: 'EC',
            crv: 'P-256',
            x: toBase64url(raw.slice(1, 33)),
            y: toBase64url(raw.slice(33, 65)),
            d: privateKey,
        },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign'],
    );
}

export async function signVapidJwt(key, { audience, subject, expiresAt }) {
    const unsigned = `${encodeJson({ typ: 'JWT', alg: 'ES256' })}.${encodeJson({
        aud: audience,
        exp: Math.floor(expiresAt / 1000),
        sub: subject,
    })}`;
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned));

    return `${unsigned}.${toBase64url(new Uint8Array(signature))}`;
}
