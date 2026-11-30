import { Database } from './src/database.js';

async function main() {
    let committedUserId = null;

    try {
        await Database.connect({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'schemakit_test',
        });

        console.log('MySQL connected!');

        // TEST 1: TRANSACTION COMMIT
        console.log('\nTEST 1: TRANSACTION COMMIT');

        committedUserId = await Database.transaction(async (trx) => {
            const user = await trx.execute(
                `INSERT INTO users (name, email, age)
                 VALUES (?, ?, ?)`,
                ['Transaction User', 'transaction@test.com', 21]
            );

            await trx.execute(
                `INSERT INTO orders (user_id, total)
                 VALUES (?, ?)`,
                [user.insertId, 150000]
            );

            return user.insertId;
        });

        console.log('Created user ID:', committedUserId);

        const committedUser = await Database.query(
            'SELECT * FROM users WHERE id = ?',
            [committedUserId]
        );

        const committedOrders = await Database.query(
            'SELECT * FROM orders WHERE user_id = ?',
            [committedUserId]
        );

        console.log('User exists:', committedUser.length === 1);
        console.log('Order exists:', committedOrders.length === 1);


        // TEST 2: TRANSACTION ROLLBACK
        console.log('\nTEST 2: TRANSACTION ROLLBACK');

        try {
            await Database.transaction(async (trx) => {
                await trx.execute(
                    `INSERT INTO users (name, email, age)
                     VALUES (?, ?, ?)`,
                    ['Rollback User', 'rollback@test.com', 22]
                );

                throw new Error('Simulated transaction failure');
            });
        } catch (error) {
            console.log('Caught error:', error.message);
        }

        const rollbackUser = await Database.query(
            'SELECT * FROM users WHERE email = ?',
            ['rollback@test.com']
        );

        console.log('User exists after rollback:', rollbackUser.length > 0);
        console.log('Expected:', false);


        // TEST 3: TRANSACTION SELECT
        console.log('\nTEST 3: TRANSACTION SELECT');

        const userData = await Database.transaction(async (trx) => {
            return trx.query(
                'SELECT * FROM users WHERE id = ?',
                [1]
            );
        });

        console.log(userData);


        // TEST 4: TRANSACTION RETURNS VALUE
        console.log('\nTEST 4: TRANSACTION RETURN VALUE');

        const transactionResult = await Database.transaction(
            async (trx) => {
                const result = await trx.query(
                    'SELECT COUNT(*) AS total FROM users'
                );

                return Number(result[0].total);
            }
        );

        console.log('Total users:', transactionResult);

        console.log('\nAll transaction tests completed!');
    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        // Clean up data created by the commit test.
        if (committedUserId !== null && Database.isConnected()) {
            try {
                await Database.execute(
                    'DELETE FROM orders WHERE user_id = ?',
                    [committedUserId]
                );

                await Database.execute(
                    'DELETE FROM users WHERE id = ?',
                    [committedUserId]
                );
            } catch (cleanupError) {
                console.error('Cleanup failed:', cleanupError.message);
            }
        }

        await Database.close();
    }
}

main();