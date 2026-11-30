import { Model } from '../model.js';
import { User } from './user.js';

export class Course extends Model {
    static table = 'courses';

    users() {
        return this.belongsToMany(
            User,
            'course_user',
            'course_id',
            'user_id'
        );
    }
}