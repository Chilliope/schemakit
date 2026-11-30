import { Database } from './src/database.js';
import { User } from './src/models/user.js';
import { Order } from './src/models/order.js';
import { Course } from './src/models/course.js';

async function main() {
    try {
        await Database.connect({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'schemakit_test',
        });

        console.log('MySQL connected!');

        // TEST 1: BELONGS TO MANY
        console.log('\nTEST 1: BELONGS TO MANY');

        const user = await User.find(1);
        const courses = await user.courses().get();

        console.log(courses);
        console.log('Is Course Model:', courses[0] instanceof Course);


        // TEST 2: REVERSE BELONGS TO MANY
        console.log('\nTEST 2: REVERSE BELONGS TO MANY');

        const course = await Course.find(2);
        const students = await course.users().get();

        console.log(students);
        console.log('Is User Model:', students[0] instanceof User);


        // TEST 3: EAGER LOAD HAS MANY
        console.log('\nTEST 3: EAGER LOAD HAS MANY');

        const usersWithOrders = await User
            .with('orders')
            .get();

        console.log(
            usersWithOrders.map(user => ({
                name: user.get('name'),
                orders: user.orders.map(order => order.toJSON()),
            }))
        );

        console.log(
            'Is Order Model:',
            usersWithOrders[0].orders[0] instanceof Order
        );


        // TEST 4: EAGER LOAD BELONGS TO
        console.log('\nTEST 4: EAGER LOAD BELONGS TO');

        const ordersWithUsers = await Order
            .with('user')
            .get();

        console.log(
            ordersWithUsers.map(order => ({
                id: order.get('id'),
                user: order.user?.toJSON() ?? null,
            }))
        );

        console.log(
            'Is User Model:',
            ordersWithUsers[0].user instanceof User
        );


        // TEST 5: EAGER LOAD BELONGS TO MANY
        console.log('\nTEST 5: EAGER LOAD BELONGS TO MANY');

        const usersWithCourses = await User
            .with('courses')
            .get();

        console.log(
            usersWithCourses.map(user => ({
                name: user.get('name'),
                courses: user.courses.map(course => course.toJSON()),
            }))
        );

        console.log(
            'Is Course Model:',
            usersWithCourses[0].courses[0] instanceof Course
        );


        // TEST 6: MULTIPLE EAGER LOADS
        console.log('\nTEST 6: MULTIPLE EAGER LOADS');

        const usersWithEverything = await User
            .with('orders', 'courses')
            .get();

        console.log(
            usersWithEverything.map(user => ({
                name: user.get('name'),
                orderCount: user.orders.length,
                courseCount: user.courses.length,
            }))
        );

        console.log('\nAll eager loading tests completed!');
    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        await Database.close();
    }
}

main();