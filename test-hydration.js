import { Database } from './src/database.js';
import { User } from './src/models/user.js';

async function main() {
    try {
        await Database.connect({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'schemakit_test',
        });

        console.log('MySQL connected!');

        // TEST 1: ALL RETURNS MODEL INSTANCES
        console.log('\nTEST 1: ALL');

        const users = await User.all();

        console.log(users);
        console.log('Is Model:', users[0] instanceof User);


        // TEST 2: FIND RETURNS MODEL INSTANCE
        console.log('\nTEST 2: FIND');

        const user = await User.find(1);

        console.log(user);
        console.log('Is Model:', user instanceof User);


        // TEST 3: INSTANCE METHODS
        console.log('\nTEST 3: INSTANCE METHODS');

        console.log('Name:', user.get('name'));

        user.set('name', 'Budi Hydrated');

        await user.save();

        console.log('Updated:', user.toJSON());


        // TEST 4: WHERE + GET
        console.log('\nTEST 4: WHERE + GET');

        const adults = await User
            .where('age', '>', 18)
            .orderBy('id', 'ASC')
            .get();

        console.log(adults);
        console.log('Is Model:', adults[0] instanceof User);


        // TEST 5: WHERE + FIRST
        console.log('\nTEST 5: WHERE + FIRST');

        const firstAdult = await User
            .where('age', '>', 18)
            .orderBy('id', 'ASC')
            .first();

        console.log(firstAdult);
        console.log('Is Model:', firstAdult instanceof User);


        // TEST 6: MODEL PAGINATION
        console.log('\nTEST 6: PAGINATION');

        const pagination = await User.paginate(2, 1);

        console.log(pagination);
        console.log(
            'Is Model:',
            pagination.data[0] instanceof User
        );


        // TEST 7: SIMPLE PAGINATION
        console.log('\nTEST 7: SIMPLE PAGINATION');

        const simplePagination = await User.simplePaginate(2, 1);

        console.log(simplePagination);
        console.log(
            'Is Model:',
            simplePagination.data[0] instanceof User
        );


        // RESTORE TEST DATA
        await user.set('name', 'Budi').save();

        console.log('\nAll hydration tests completed!');
    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        await Database.close();
    }
}

main();