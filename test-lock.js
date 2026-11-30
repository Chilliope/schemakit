import { Database } from './src/database.js';
import config from './schemakit.config.js';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
    await Database.connect(config.database);

    const lockName = 'schemakit:concurrency-test';
    const events = [];

    let signalFirstAcquired;
    const firstAcquired = new Promise(resolve => {
        signalFirstAcquired = resolve;
    });

    try {
        const first = Database.withAdvisoryLock(
            lockName,
            10,
            async () => {
                events.push('First acquired');
                signalFirstAcquired();

                await delay(3000);

                events.push('First released');
            }
        );

        // Pastikan lock pertama sudah didapat sebelum lock kedua diminta.
        await firstAcquired;

        const second = Database.withAdvisoryLock(
            lockName,
            10,
            async () => {
                events.push('Second acquired');
            }
        );

        await Promise.all([first, second]);

        console.log('\nLOCK TEST RESULTS');
        events.forEach(event => console.log(event));

        const firstReleased = events.indexOf('First released');
        const secondAcquired = events.indexOf('Second acquired');

        if (firstReleased !== -1 && secondAcquired > firstReleased) {
            console.log('\nPASS: Advisory lock works correctly.');
        } else {
            throw new Error('Advisory lock ordering is incorrect.');
        }
    } finally {
        await Database.close();
    }
}

main().catch(error => {
    console.error('Lock test failed:', error);
    process.exitCode = 1;
});