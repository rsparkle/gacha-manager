import { handleRequest } from './api.js';
import { runCron } from './cron.js';

export default {
    fetch: handleRequest,
    scheduled: (controller, env, ctx) => ctx.waitUntil(runCron(env, controller.scheduledTime)),
};
