const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({

  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  mentor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  partners: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  ],

  title: {
    type: String,
    required: true
  },

  description: {
    type: String
  },

  keywords: {
    type: [String]
  },

  projectUrl: {
    type: String
  },

   files: [
    {
      filename: String,
      path: String
    }],

  department: {
    type: String,
    required: true
  },
  needsReview: {
  type: Boolean,
  default: false
},

  status: {
    type: String,
    enum: ["pending", "approved", "completed","rejected"],
    required: true
  },
  mentorFeedback: {
  type: String,
  default: ""
},


  createdAt: {
    type: Date,
    default: Date.now
  },
  isPublic: {
  type: Boolean,
  default: false   // completed projects start private
},

openForCollab: {
  type: Boolean,
  default: false   // closed by default
}


});

module.exports = mongoose.model("Project", projectSchema);
