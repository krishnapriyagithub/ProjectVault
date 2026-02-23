const mongoose = require("mongoose");

const projectVersionSchema = new mongoose.Schema({

  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true
  },

  contributor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  version: {
    type: Number,
    required: true,
    min: 1
  },

  changes: {
    title: String,
    description: String,
    fileUrl: String,
    projectUrl: String,
    github: String
  },

  files: [
    {
      filename: { type: String, required: true },
      path: { type: String, required: true }
    }
  ],

  status: {
    type: String,
    enum: ["pending", "approved", "rejected", "merged"],
    default: "pending",
    required: true
  },

  mentorFeedback: {
    type: String,
    default: ""
  },

  isPublic: {
    type: Boolean,
    default: false
  },

  updatedAt: {
    type: Date,
    default: Date.now
  },
  mergedAt: {
  type: Date
},
mergedBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "user"
}

});

module.exports = mongoose.model("ProjectVersion", projectVersionSchema,"projectVersions");
