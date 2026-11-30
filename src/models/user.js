import { Model } from "../model.js";
import { Order } from "./order.js";
import { Course } from './course.js';

export class User extends Model {
  static table = "users";

  orders() {
    return this.hasMany(Order, "user_id");
  }

  courses() {
    return this.belongsToMany(Course, "course_user", "user_id", "course_id");
  }
}
