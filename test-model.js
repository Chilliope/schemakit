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

        // TEST 1: GET ALL USERS
        console.log('\nTEST 1: GET ALL USERS');

        const users = await User.all();
        console.log(users);


        // TEST 2: FIND USER
        console.log('\nTEST 2: FIND USER');

        const user = await User.find(1);
        console.log(user);


        // TEST 3: WHERE
        console.log('\nTEST 3: WHERE');

        const adults = await User
            .where('age', '>', 18)
            .orderBy('id', 'ASC')
            .get();

        console.log(adults);


        // TEST 4: CREATE
        console.log('\nTEST 4: CREATE');

        const newUser = await User.create({
            name: 'Fajar',
            email: 'fajar@test.com',
            age: 21,
        });

        console.log(newUser.toJSON());


        // TEST 5: INSTANCE UPDATE
        console.log('\nTEST 5: INSTANCE UPDATE');

        newUser.set('name', 'Fajar Updated');

        await newUser.save();

        console.log(newUser.toJSON());


        // TEST 6: STATIC UPDATE
        console.log('\nTEST 6: STATIC UPDATE');

        const updateResult = await User.update(
            newUser.get('id'),
            {
                age: 22,
            }
        );

        console.log(updateResult);


        // TEST 7: DELETE
        console.log('\nTEST 7: DELETE');

        const deleteResult = await newUser.delete();

        console.log(deleteResult);


        console.log('\nAll model tests completed!');
    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        await Database.close();
    }
}

main();