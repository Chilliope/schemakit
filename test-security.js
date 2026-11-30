import { QueryBuilder } from './src/query-builder.js';

function testPass(name, callback) {
    try {
        callback();
        console.log(`PASS: ${name}`);
    } catch (error) {
        console.log(`FAIL: ${name} - ${error.message}`);
    }
}

function testReject(name, callback) {
    try {
        callback();
        console.log(`FAIL: ${name} - Expected rejection, but no error was thrown.`);
    } catch {
        console.log(`PASS: ${name}`);
    }
}

console.log('\nSCHEMAKIT SECURITY TESTS\n');

testReject('Reject invalid column identifier', () => {
    const query = new QueryBuilder('users');

    query.select('id; DROP TABLE users');
    query.buildSelect();
});

testReject('Reject invalid ORDER BY direction', () => {
    new QueryBuilder('users').orderBy('id', 'ASC; DROP TABLE users');
});

testReject('Reject invalid WHERE operator', () => {
    new QueryBuilder('users').where('id', 'OR 1=1', 1);
});

testReject('Reject invalid JOIN operator', () => {
    new QueryBuilder('users').join(
        'orders',
        'users.id',
        'OR 1=1',
        'orders.user_id'
    );
});

testReject('Reject negative LIMIT', () => {
    new QueryBuilder('users').limit(-1);
});

testReject('Reject unsafe OFFSET', () => {
    new QueryBuilder('users').offset(Number.MAX_SAFE_INTEGER + 1);
});

testPass('Do not expose addCondition publicly', () => {
    const query = new QueryBuilder('users');

    if (typeof query.addCondition !== 'undefined') {
        throw new Error('addCondition is still publicly accessible.');
    }
});

testPass('Use parameter binding for WHERE values', () => {
    const query = new QueryBuilder('users');
    const maliciousValue = "' OR 1=1 --";

    query.where('email', '=', maliciousValue);

    const result = query.buildSelect();

    if (!result.sql.includes('?')) {
        throw new Error('WHERE parameter binding failed.');
    }

    if (result.params[0] !== maliciousValue) {
        throw new Error('WHERE parameter value was modified.');
    }
});

console.log('\nSecurity tests completed!');