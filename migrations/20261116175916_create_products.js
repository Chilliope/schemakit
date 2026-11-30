export async function up(Schema) {
    return Schema.create('products', table => {
        table.id();
        table.string('name', 100).notNullable();
        table.text('description').nullable();
        table.decimal('price', 12, 2).unsigned().notNullable();
        table.integer('stock').unsigned().default(0);
        table.timestamps();
    });
}

export async function down(Schema) {
    return Schema.drop('products');
}