import { Database } from './src/database.js';
import { User } from './src/models/user.js';
import { Order } from './src/models/order.js';

async function main() {
    try {
        await Database.connect({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'schemakit_test',
        });

        console.log('MySQL connected!');

        // TEST 1: HAS MANY
        console.log('\nTEST 1: HAS MANY');

        const user = await User.find(1);

        const orders = await user.orders().get();

        console.log(orders);

        console.log(
            'Is Order Model:',
            orders[0] instanceof Order
        );


        // TEST 2: HAS MANY FIRST
        console.log('\nTEST 2: HAS MANY FIRST');

        const firstOrder = await user.orders().first();

        console.log(firstOrder);

        console.log(
            'Is Order Model:',
            firstOrder instanceof Order
        );


        // TEST 3: BELONGS TO
        console.log('\nTEST 3: BELONGS TO');

        const order = await Order.find(1);

        const owner = await order.user().first();

        console.log(owner);

        console.log(
            'Is User Model:',
            owner instanceof User
        );


        // TEST 4: CUSTOM FOREIGN KEY
        console.log('\nTEST 4: CUSTOM FOREIGN KEY');

        const customOrders = await user
            .hasMany(Order, 'user_id', 'id')
            .get();

        console.log(customOrders);


        // TEST 5: HAS ONE
        console.log('\nTEST 5: HAS ONE');

        const oneOrder = await user
            .hasOne(Order, 'user_id')
            .first();

        console.log(oneOrder);

        console.log(
            'Is Order Model:',
            oneOrder instanceof Order
        );

        console.log('\nAll relationship tests completed!');
    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        await Database.close();
    }
}

main();