export async function up(Schema) {
    return Schema.create('users', table => {
        table.id();
        table.string('name', 100).notNullable();
        table.string('email').unique();
        table.integer('age').unsigned().default(18);
        table.timestamps();
    });
}

export async function down(Schema) {
    return Schema.drop('users');
}