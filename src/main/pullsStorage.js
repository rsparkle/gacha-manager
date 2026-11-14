import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from './accountsStorage.js';

export function createPullsFileStorage(dir) {
    const filePath = (name) => path.join(dir, name);

    return {
        read: (name) => (fs.existsSync(filePath(name)) ? JSON.parse(fs.readFileSync(filePath(name), 'utf-8')) : null),
        write: (name, data) => {
            fs.mkdirSync(dir, { recursive: true });
            writeFileAtomic(filePath(name), JSON.stringify(data, null, 2));
        },
    };
}
