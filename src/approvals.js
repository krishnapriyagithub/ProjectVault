const mongoose = require("mongoose");

const approvalSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true
  },

  versionId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: "ProjectVersion"
  },

  mentorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
    required: true
  },

  createdAt: {
    type: Date,
    default: Date.now,
    required: true
  }
});

module.exports = mongoose.model("Approval", approvalSchema);
