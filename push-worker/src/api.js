import {
    DAY,
    MAX_BODY_BYTES,
    chunk,
    diffFireTimes,
    isAllowedOrigin,
    isPushEndpoint,
    isSubscriptionId,
    parseFireTimes,
} from './rules.js';

const DELETE_CHUNK = 90;
const INSERT_CHUNK = 45;

const corsHeaders = (origin) => ({
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, PUT, DELETE',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
});

function reply(status, data, headers) {
    if (data === null) return new Response(null, { status, headers });

    return Response.json(data, { status, headers });
}

async function subscribe(db, body, now) {
    if (!isPushEndpoint(body?.endpoint)) return [400, { error: 'Invalid endpoint' }];

    const id = crypto.randomUUID();

    await db.batch([
        db
            .prepare('DELETE FROM reminders WHERE subscription_id IN (SELECT id FROM subscriptions WHERE endpoint = ?)')
            .bind(body.endpoint),
        db.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(body.endpoint),
        db
            .prepare('INSERT INTO subscriptions (id, endpoint, updated_at) VALUES (?, ?, ?)')
            .bind(id, body.endpoint, now),
    ]);

    return [201, { id }];
}

async function replaceReminders(db, body, now) {
    if (!isSubscriptionId(body?.id)) return [400, { error: 'Invalid subscription' }];

    const fireTimes = parseFireTimes(body.fireAt, now);

    if (!fireTimes) return [400, { error: 'Invalid reminders' }];

    const [subscription, existing] = await db.batch([
        db.prepare('SELECT updated_at FROM subscriptions WHERE id = ?').bind(body.id),
        db.prepare('SELECT fire_at FROM reminders WHERE subscription_id = ?').bind(body.id),
    ]);

    if (subscription.results.length === 0) return [404, { error: 'Unknown subscription' }];

    const upcoming = existing.results.map((row) => row.fire_at).filter((time) => time > now);
    const { added, removed } = diffFireTimes(upcoming, fireTimes);
    const statements = [];

    for (const times of chunk(removed, DELETE_CHUNK)) {
        statements.push(
            db
                .prepare(
                    `DELETE FROM reminders WHERE subscription_id = ? AND fire_at IN (${times.map(() => '?').join(', ')})`,
                )
                .bind(body.id, ...times),
        );
    }

    for (const times of chunk(added, INSERT_CHUNK)) {
        statements.push(
            db
                .prepare(
                    `INSERT OR IGNORE INTO reminders (subscription_id, fire_at) VALUES ${times.map(() => '(?, ?)').join(', ')}`,
                )
                .bind(...times.flatMap((time) => [body.id, time])),
        );
    }

    if (now - subscription.results[0].updated_at > DAY) {
        statements.push(db.prepare('UPDATE subscriptions SET updated_at = ? WHERE id = ?').bind(now, body.id));
    }

    if (statements.length > 0) await db.batch(statements);

    return [204, null];
}

async function unsubscribe(db, body) {
    if (!isSubscriptionId(body?.id)) return [400, { error: 'Invalid subscription' }];

    await db.batch([
        db.prepare('DELETE FROM reminders WHERE subscription_id = ?').bind(body.id),
        db.prepare('DELETE FROM subscriptions WHERE id = ?').bind(body.id),
    ]);

    return [204, null];
}

const ROUTES = {
    'POST /subscribe': subscribe,
    'PUT /reminders': replaceReminders,
    'DELETE /subscribe': unsubscribe,
};

async function readBody(request) {
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) return undefined;

    const text = await request.text();

    if (text.length > MAX_BODY_BYTES) return undefined;

    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

export async function handleRequest(request, env) {
    const origin = request.headers.get('Origin');

    if (!isAllowedOrigin(origin, env.ALLOWED_ORIGINS)) return new Response(null, { status: 403 });

    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    const route = ROUTES[`${request.method} ${new URL(request.url).pathname}`];

    if (!route) return reply(404, { error: 'Not found' }, headers);

    const body = await readBody(request);

    if (body === undefined) return reply(400, { error: 'Invalid body' }, headers);

    try {
        const [status, data] = await route(env.DB, body, Date.now());

        return reply(status, data, headers);
    } catch (err) {
        console.error('Request failed:', err);

        return reply(500, { error: 'Server error' }, headers);
    }
}
