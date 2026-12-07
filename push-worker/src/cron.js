import { DAY, HOUR } from './rules.js';
import { importVapidKey, signVapidJwt } from './vapid.js';

const PUSH_BATCH = 40;
const PUSH_TTL_SECONDS = 6 * 60 * 60;
const TOKEN_LIFETIME_MS = 12 * HOUR;
const TOKEN_MIN_REMAINING_MS = HOUR;
const STALE_SUBSCRIPTION_MS = 60 * DAY;
const PRUNE_HOUR_UTC = 4;

const tokens = new Map();
let signingKey = null;

const usable = (entry, now) => entry !== undefined && entry.expiresAt - now > TOKEN_MIN_REMAINING_MS;

function vapidKey(env) {
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
        throw new Error('VAPID_PUBLIC_KEY or the VAPID_PRIVATE_KEY secret is not set');
    }

    signingKey ??= importVapidKey(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY).catch((err) => {
        signingKey = null;
        throw err;
    });

    return signingKey;
}

async function vapidTokens(env, origins, now) {
    const missing = () => origins.filter((origin) => !usable(tokens.get(origin), now));

    if (missing().length > 0) {
        const { results } = await env.DB.prepare(
            'SELECT origin, token, expires_at FROM vapid_tokens WHERE expires_at > ?',
        )
            .bind(now + TOKEN_MIN_REMAINING_MS)
            .all();

        for (const row of results) tokens.set(row.origin, { token: row.token, expiresAt: row.expires_at });
    }

    const signed = [];

    for (const origin of missing()) {
        const expiresAt = now + TOKEN_LIFETIME_MS;
        const token = await signVapidJwt(await vapidKey(env), {
            audience: origin,
            subject: env.VAPID_SUBJECT,
            expiresAt,
        });

        tokens.set(origin, { token, expiresAt });
        signed.push({ origin, token, expiresAt });
    }

    return signed;
}

async function sendPush(endpoint, publicKey) {
    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                Authorization: `vapid t=${tokens.get(new URL(endpoint).origin).token}, k=${publicKey}`,
                TTL: String(PUSH_TTL_SECONDS),
                Urgency: 'high',
                'Content-Length': '0',
            },
        });

        if (!response.ok && response.status !== 404 && response.status !== 410) {
            console.error(`Push failed with status ${response.status}: ${await response.text()}`);
        }

        return response.status;
    } catch (err) {
        console.error('Push failed:', err);

        return 0;
    }
}

const placeholders = (items) => items.map(() => '?').join(', ');

function deleteSubscriptions(db, ids) {
    return [
        db.prepare(`DELETE FROM reminders WHERE subscription_id IN (${placeholders(ids)})`).bind(...ids),
        db.prepare(`DELETE FROM subscriptions WHERE id IN (${placeholders(ids)})`).bind(...ids),
    ];
}

async function sendDue(env, now) {
    const db = env.DB;
    const { results: due } = await db
        .prepare(
            'SELECT DISTINCT r.subscription_id AS id, s.endpoint FROM reminders r INDEXED BY reminders_fire_at ' +
                'CROSS JOIN subscriptions s ON s.id = r.subscription_id WHERE r.fire_at <= ? LIMIT ?',
        )
        .bind(now, PUSH_BATCH)
        .all();

    if (due.length === 0) return;

    const signed = await vapidTokens(env, [...new Set(due.map((row) => new URL(row.endpoint).origin))], now);
    const statuses = await Promise.all(due.map((row) => sendPush(row.endpoint, env.VAPID_PUBLIC_KEY)));
    const ids = due.map((row) => row.id);
    const gone = ids.filter((_, index) => statuses[index] === 404 || statuses[index] === 410);

    await db.batch([
        db
            .prepare(`DELETE FROM reminders WHERE fire_at <= ? AND subscription_id IN (${placeholders(ids)})`)
            .bind(now, ...ids),
        ...(gone.length > 0 ? deleteSubscriptions(db, gone) : []),
        ...signed.map((entry) =>
            db
                .prepare('INSERT OR REPLACE INTO vapid_tokens (origin, token, expires_at) VALUES (?, ?, ?)')
                .bind(entry.origin, entry.token, entry.expiresAt),
        ),
    ]);
}

async function pruneStale(db, now) {
    const cutoff = now - STALE_SUBSCRIPTION_MS;

    await db.batch([
        db
            .prepare(
                'DELETE FROM reminders WHERE subscription_id IN (SELECT id FROM subscriptions WHERE updated_at < ?)',
            )
            .bind(cutoff),
        db.prepare('DELETE FROM subscriptions WHERE updated_at < ?').bind(cutoff),
        db.prepare('DELETE FROM vapid_tokens WHERE expires_at < ?').bind(now),
    ]);
}

export async function runCron(env, scheduledTime) {
    const now = Date.now();
    const time = new Date(scheduledTime);

    await sendDue(env, now);

    if (time.getUTCHours() === PRUNE_HOUR_UTC && time.getUTCMinutes() === 0) await pruneStale(env.DB, now);
}
