import { Model } from '../model.js';
import { User } from './user.js';

export class Order extends Model {
    static table = 'orders';

    user() {
        return this.belongsTo(User, 'user_id');
    }
}