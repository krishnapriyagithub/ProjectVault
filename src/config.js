const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true
    },
    email: {
      type: String,
      required: true
    },
    password: {
      type: String
      // hashed passwords later
    },
    role: {
      type: String,
      enum: ["student", "mentor", "admin"],
      required: true
    },
    department: {
      type: String
    },
    year: {
      type: String
    }
  },
  {
    collection: "users",
    timestamps: true // replaces manual updatedAt
  }
);

module.exports = mongoose.model("User", userSchema);

