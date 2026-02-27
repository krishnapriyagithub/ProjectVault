const express = require('express');
const app = express();
const path = require('path');
const bcrypt = require("bcrypt");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const auth = require("./auth");
const multer = require('multer');
const fs = require('fs');
const mongoose = require('mongoose');
const user = require('./src/config');
const project = require('./src/projects');
const Approval = require("./src/approvals");
const CollabRequest = require("./src/collabRequests");
const projectVersion = require("./src/projectVersions");

//reqquire everything above


//handle middleware and ejs
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

//handle database connection

const connect=mongoose.connect('mongodb://127.0.0.1:27017/projectvault');

connect.then(()=>{
    console.log("connected to mongodb");
})
.catch((err)=>{
    console.log("error connecting to mongodb", err);
});

app.use((req, res, next) => {
  console.log("➡️", req.method, req.url);
  next();
});

//password hashing done

// (async () => {
//   const users = await user.find();

//   for (let u of users) {
//     const hashed = await bcrypt.hash(u.password, 10);
//     u.password = hashed;
//     await u.save();
//   }

//cookie
//token
//session

//   console.log("All passwords hashed");
// })();

app.use(cookieParser()); //to read cookies that has token

//multer file upload

//created a storage having 2 things - destination and filename
const storage = multer.diskStorage({
  destination: (req,file,cb) => {     
    const tempDir = path.join(__dirname, "uploads", "temp");

    // create folder if it doesn't exist
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
 //each user has folder their files inside their folder 
    return cb(null, tempDir) ;
  },
  filename: (req, file,cb ) => {   //each file name is the created timestamp+original name 
    return cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({ storage });



//routes
app.get('/projectvault', (req,res)=>{
    res.render('login');

});

app.post('/projectvault', async (req, res) => {
    const { email, password } = req.body;

    const foundUser = await user.findOne({ email });

    if (!foundUser) {
        return res.send('Invalid email or password.');
    }
    const isMatch = await bcrypt.compare(password, foundUser.password);

    if (!isMatch) {
        return res.send('Invalid email or password.');
    }
     //token signing
      const token = jwt.sign(
  {
    id: foundUser._id,
    role: foundUser.role
  },
  "projectvaultsecretkey",
  { expiresIn: "1d" }
);

//token stored in cookie
res.cookie("token", token, {
  httpOnly: true //js cannot read this token
});

//redirect to this route with user info and token
    res.redirect('/projectvault/home');

   
});


app.get('/projectvault/home', auth, async (req,res)=>{
    //first auth.js runs 
      const userData = await user.findById(req.user.id); 
      //req.user from auth.js is not same as user model in config both just have same name
      //user is a model
      //.user is a property defined in auth.js
      //user in userData is a variable name sent to ejs file

      //find projects of this user
      const projects = await project.find({
        $or:[{ owner: req.user.id},{partners: req.user.id},{mentor: req.user.id}]
     
      }).populate("owner","name")
      .populate("mentor","name")
      .populate("partners","name")
      .sort({ createdAt: -1 });

      //extract mentors of same dep for dropdown
    const mentors = await user.find({
    role: "mentor",
    department: userData.department
  });


  //extract other students from dep for project team formation
   const partners = await user.find({
    role: "student",
    department: userData.department,
    _id: { $ne: userData._id }   //exclude self from list
  });

    res.render('dashboard' ,{user: userData, mentors, partners, projects}); //this user is also different from req.user
});

//POST REQUEST


app.post('/projectvault/home', auth, upload.array('file'), async (req,res)=>{
    try
    {

      //auth runs
      // gets user info req.user from auth.js
      const loggedInUser = await user.findById(req.user.id);
       
      
     

      //keywords into an array
      const keywordsArray = req.body.keywords
        ? req.body.keywords.split(",").map(k => k.trim())
        : [];
      

      //process partners
      const partners =
        req.body.partner && req.body.partner !== "none"
          ? [req.body.partner]
          : [];


      //create a new project
      const newproject=new project({
        owner: loggedInUser.id,
        department: loggedInUser.department,
        mentor: req.body.mentor,
        title: req.body.title,
        description: req.body.description,
        keywords: keywordsArray,
        partners,
        projectUrl: req.body.url || "",
        
        status: "pending",
        createdAt: new Date()
        
  
});

   await newproject.save(); //project id will get created
  
   // create project folder
    const projectDir = path.join(
      __dirname,
      "uploads",
      loggedInUser._id.toString(),
      newproject._id.toString()
    );

     
    fs.mkdirSync(projectDir, { recursive: true });
    
    //file array creation to save file name and path
    const files = [];
    req.files.forEach(file => {
      const newPath = path.join(projectDir, file.filename);
      fs.renameSync(file.path, newPath);

      files.push({
        filename: file.originalname,
        path: newPath
      });
    });

    newproject.files = files;
    await newproject.save();
    console.log("project created")
    res.redirect("/projectvault/home");
  

}catch(err)
{
  res.send("error creating project");
}

});



//edit route 

app.post(
  "/projectvault/edit/:id",
  auth,
  upload.array("file"),
  async (req, res) => {
    
      try{
        const existingProject = await project.findById(req.params.id);
        if(existingProject.status==="approved")
        {
          existingProject.needsReview=true;
        }
        // block edits after completion
if (existingProject.status === "completed") {
  return res.status(403).send("Completed projects cannot be edited");
}

        let remainingFiles = existingProject.files || [];
        if (existingProject.owner.toString() !== req.user.id) {
  return res.status(403).send("Unauthorized");
}


      if (req.body.deletedFiles) {
        const filesToDelete = JSON.parse(req.body.deletedFiles);

        remainingFiles = remainingFiles.filter(file => {
          if (filesToDelete.includes(file.filename)) {
            if (fs.existsSync(file.path)) {
              fs.unlinkSync(file.path); // delete from disk
            }
            return false; // remove from DB
          }
          return true;
        });
      }
  
       //  only update file if a new one was uploaded
   if (req.files && req.files.length > 0) {
        const projectDir = path.join(
          __dirname,
          "uploads",
          existingProject.owner.toString(),
          existingProject._id.toString()
        );

        
      

        req.files.forEach(file => {
          const newPath = path.join(projectDir, file.filename);
          fs.renameSync(file.path, newPath);

          remainingFiles.push({
            filename: file.originalname,
            path: newPath
          });
        });

        
      }

      
      existingProject.title= req.body.title;
      existingProject.description= req.body.description;
      existingProject.keywords= req.body.keywords
        ? req.body.keywords.split(",").map(k => k.trim())
        : [];
        if (existingProject.status !== "approved" && req.body.mentor) {
      existingProject.mentor=req.body.mentor;}
      if (existingProject.status !== "approved") {
      existingProject.partners=
        req.body.partner && req.body.partner !== "none"
          ? [req.body.partner]
          : [];}
      existingProject.projectUrl= req.body.url || "";
      existingProject.files= remainingFiles;
    
  
      await existingProject.save();
   
   
    
    res.redirect("/projectvault/home");
    }
  catch(err){
    console.log(err);
    console.log("error editing file")
  }
});






//view files route 

app.get("/projectvault/file/:projectId/:filename", auth, async (req, res) => {
  try {
    const { projectId } = req.params;
    const filename = decodeURIComponent(req.params.filename);

    // 1️⃣ Check original project files
    const proj = await project.findById(projectId);
    if (proj) {
      const fileobj = proj.files.find(f => f.filename === filename);
      if (fileobj && fs.existsSync(fileobj.path)) {
        return res.sendFile(fileobj.path);
      }
    }

    // 2️⃣ Check contribution files
    const version = await projectVersion.findOne({
      projectId,
      "files.filename": filename
    });

    if (version) {
      const fileobj = version.files.find(f => f.filename === filename);
      if (fileobj && fs.existsSync(fileobj.path)) {
        return res.sendFile(fileobj.path);
      }
    }

    return res.send("File not found");

  } catch (err) {
    console.log(err);
    res.send("Error Accessing file");
  }
});


//delete route

app.get("/projectvault/delete/:id",auth,async(req,res)=>
{
   try
   {
    console.log("PARAMS:",req.params.id);
    const proj=await project.findById(req.params.id);
    if(!proj)
    {
      return res.send("Project not found");
    }

    //check if deletion and ownership is the same user
    if(proj.owner.toString()!==req.user.id)
    {
      return res.send("Unauthorized");
    }
    const projectDir = path.join(
      __dirname,
      "uploads",
      proj.owner.toString(),
      proj._id.toString()
    );

    // Delete files + folder
    if (fs.existsSync(projectDir)) {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
    // Delete DB record
    await project.findByIdAndDelete(req.params.id);

    res.redirect("/projectvault/home");
   }catch (err) {
    console.log("Error deleting project:", err);
    res.send("Error deleting project");
  }
});



// mentor reject project route
app.get("/projectvault/mentor/reject/:id", auth, async (req, res) => {
  try {
    const projectId = req.params.id;

    const proj = await project.findById(projectId);
    if (!proj) {
      return res.send("Project not found");
    }

    // security: only assigned mentor can reject
    if (proj.mentor.toString() !== req.user.id) {
      return res.send("Unauthorized");
    }

    // update project status
    proj.status = "rejected";
    await proj.save();

    // log approval decision
    await Approval.create({
      projectId: proj._id,
      versionId: proj._id, // placeholder for now
      mentorId: req.user.id,
      status: "rejected",
      createdAt: new Date()
    });

    // back to dashboard
    res.redirect("/projectvault/home");

  } catch (err) {
    console.error("Error rejecting project:", err);
    res.send("Error rejecting project");
  }
});

//approve projects route
// mentor approve project route
app.get("/projectvault/mentor/approve/:id", auth, async (req, res) => {
  try {
    const projectId = req.params.id;

    const proj = await project.findById(projectId);
    if (!proj) {
      return res.send("Project not found");
    }

    // security: only assigned mentor can approve
    if (proj.mentor.toString() !== req.user.id) {
      return res.send("Unauthorized");
    }

    // update project status
    proj.status = "approved";
    await proj.save();

    // log approval decision
    await Approval.create({
      projectId: proj._id,
      versionId: proj._id, // placeholder
      mentorId: req.user.id,
      status: "approved",
      createdAt: new Date()
    });

    // redirect back to home
    res.redirect("/projectvault/home");

  } catch (err) {
    console.error("Error approving project:", err);
    res.send("Error approving project");
  }
});



//active projects route
app.get("/projectvault/active-projects", auth, async (req, res) => {
  try{
    const userData = await user.findById(req.user.id);

     const projects = await project.find({
      $and: [
        {
          $or: [
            { owner: req.user.id },
            { partners: req.user.id },
            { mentor: req.user.id }
          ]
        },
        {
          status: { $in: ["approved", "completed"] }
        }
      ]
    })
    .populate("owner", "name")
    .populate("mentor", "name")
    .populate("partners", "name")
    .sort({
      status: 1,       // approved first, completed later (IMPORTANT)
      createdAt: -1
    });

    const projectIds = projects.map(p => p._id);
    // Fetch merged contributions for these projects
    const mergedContributions = await projectVersion.find({
  projectId: { $in: projectIds },
  isPublic: true
})
.populate("contributor", "name department")
.sort({ mergedAt: -1 });
// Create lookup map of merged contributions per project
const mergedMap = {};

mergedContributions.forEach(c => {
  const pid = c.projectId.toString();
  if (!mergedMap[pid]) mergedMap[pid] = [];
  mergedMap[pid].push(c);
});

projects.forEach(p => {
  p.publicContributions = mergedMap[p._id.toString()] || [];
});


// Fetch pending collaboration requests count for each project
const pendingRequests = await CollabRequest.aggregate([
  {
    $match: {
      projectId: { $in: projectIds },
      status: "pending"
    }
  },
  {
    $group: {
      _id: "$projectId",
      count: { $sum: 1 }
    }
  }
]);


// Convert to lookup map
const pendingMap = {};
pendingRequests.forEach(r => {
  pendingMap[r._id.toString()] = r.count;
});

projects.forEach(p => {
  p.pendingRequests = pendingMap[p._id.toString()] || 0;
  
});



// Only consider projects owned by logged in user
const ownedProjects = projects.filter(p =>
  p.owner._id.toString() === req.user.id
);

const ownedProjectIds = ownedProjects.map(p => p._id);

let approvedVersions = [];

if (ownedProjectIds.length > 0) {
  approvedVersions = await projectVersion.find({
    projectId: { $in: ownedProjectIds },
    status: "approved",
    isPublic: false
  })
  .populate("projectId", "title")
  .populate("contributor", "name department")
  .sort({ updatedAt: -1 });
}
// Create lookup map of approved contributions count per project
const approvedMap = {};

approvedVersions.forEach(v => {
  const pid = v.projectId._id.toString();
  approvedMap[pid] = (approvedMap[pid] || 0) + 1;
});

    res.render("activeprojects", { user: userData, projects: projects, approvedVersions, approvedMap });
  }catch(err)
{
  console.log(err);
    res.send("error loading active projects");
}
});


// Mentor review route
app.post("/projectvault/mentor/review/:id", auth, async (req, res) => {
  try {
    const projectId = req.params.id;
    const { feedback } = req.body;

    const proj = await project.findById(projectId);

    if (!proj) {
      return res.status(404).send("Project not found");
    }

    // Ensure only assigned mentor can review
    if (proj.mentor.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }

    // Save mentor feedback
    proj.mentorFeedback = feedback || "";
    proj.needsReview = false;

    await proj.save();

    res.redirect("/projectvault/active-projects");
  } catch (err) {
    console.error("Error submitting mentor review:", err);
    res.send("Error submitting review");
  }
});

// Mentor completes project (FINAL STATE)
app.get("/projectvault/mentor/complete/:id", auth, async (req, res) => {
  try {
    const projectId = req.params.id;

    const proj = await project.findById(projectId);
    if (!proj) {
      return res.status(404).send("Project not found");
    }

    // Only assigned mentor can complete
    if (proj.mentor.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }

    // Only approved projects can be completed
    if (proj.status !== "approved") {
      return res.status(400).send("Only approved projects can be completed");
    }

    // If mentor still needs to review changes, block completion
   proj.needsReview = false;

    // FINAL STATE
    proj.status = "completed";
    proj.needsReview = false;

    await proj.save();

    // Redirect back to active projects
    res.redirect("/projectvault/active-projects");

  } catch (err) {
    console.error("Error completing project:", err);
    res.send("Error completing project");
  }
});


//toggle public - private route
app.get("/projectvault/project/toggle-visibility/:id", auth, async (req, res) => {
  try {
    const proj = await project.findById(req.params.id);

    if (!proj) return res.status(404).send("Project not found");

    // Only owner can toggle visibility
    if (proj.owner.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }

    if (proj.status !== "completed") {
      return res.status(400).send("Only completed projects can change visibility");
    }

    // Toggle
    proj.isPublic = !proj.isPublic;

    // If project becomes private, auto-close collaboration
    if (!proj.isPublic) {
      proj.openForCollab = false;
    }

    await proj.save();
    res.redirect("/projectvault/active-projects");
  } catch (err) {
    console.error(err);
    res.send("Error toggling visibility");
  }
});


//toggle open for collaboration route
app.get("/projectvault/project/toggle-collab/:id", auth, async (req, res) => {
  try {
    const proj = await project.findById(req.params.id);

    if (!proj) return res.status(404).send("Project not found");

    // Only owner can toggle
    if (proj.owner.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }

    if (proj.status !== "completed") {
      return res.status(400).send("Only completed projects can open collaboration");
    }

    if (!proj.isPublic) {
      return res.status(400).send("Project must be public to open collaboration");
    }

    proj.openForCollab = !proj.openForCollab;

    await proj.save();
    res.redirect("/projectvault/active-projects");
  } catch (err) {
    console.error(err);
    res.send("Error toggling collaboration");
  }
});



// Search page (public project discovery)
app.get("/projectvault/search", auth, async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
     const page = parseInt(req.query.page) || 1;
    const RESULTS_PER_PAGE = 10;
    let results = [];

    if (q !== "") {
      const regex = new RegExp(q, "i");

      const projects = await project.find({
        status: "completed",
        isPublic: true,
        owner: { $ne: req.user.id } // exclude own projects
      })
        .populate("owner", "name")
        .populate("partners", "name")
        .populate("mentor", "name");

      results = projects
        .map(project => {
          let score = 0;

          // Title (highest)
          if (regex.test(project.title)) score += 50;

          // Keywords
          if (
            project.keywords &&
            project.keywords.some(k => regex.test(k))
          ) score += 30;

          // Description
          if (regex.test(project.description || "")) score += 20;

          // Owner name
          if (regex.test(project.owner.name)) score += 10;

          // Department
          if (regex.test(project.department)) score += 5;

          return { project, score };
        })
        .filter(p => p.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(p => p.project);
    }

     const totalResults = results.length;
    const totalPages = Math.ceil(totalResults / RESULTS_PER_PAGE);
    const startIndex = (page - 1) * RESULTS_PER_PAGE;

    const paginatedResults = results.slice(
      startIndex,
      startIndex + RESULTS_PER_PAGE
    );

    res.render("search", {
      user: req.user,
      query: q,
      results: paginatedResults,
      currentPage: page,
      totalPages
    });

  } catch (err) {
    console.error(err);
    res.send("Search error");
  }
});


// View a public project from search
app.get("/projectvault/search/project/:id", auth, async (req, res) => {
  try {
    const proj = await project
      .findOne({
        _id: req.params.id,
        status: "completed",
        isPublic: true
      })
      .populate("owner", "name")
      .populate("mentor", "name")
      .populate("partners", "name");
    if (!proj) {
      return res.send("Project not found or not public");
    }
     // Check if THIS USER already requested collaboration
    const existingRequest = await CollabRequest.findOne({
      projectId: proj._id,
      requestedBy: req.user.id,
      status: "pending"
    });

  const publicContributions = await projectVersion.find({
  projectId: req.params.id,
  isPublic: true
})
.populate("contributor", "name department")
.sort({ mergedAt: -1 });


    res.render("search-view", {
      user: req.user,
      project: proj,
      hasPendingCollabRequest: !!existingRequest,
      publicContributions
      });

  } catch (err) {
    console.error(err);
    res.send("Error loading project");
  }
});


//Submit collaboration request route
app.post("/projectvault/collab/request/:projectId", auth, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { message } = req.body;

    // Basic validation
    if (!message || message.trim().length < 50) {
      return res.status(400).send("Message must be at least 50 characters");
    }

    // Fetch project
    const proj = await project.findById(projectId);
    if (!proj) return res.status(404).send("Project not found");

    // Owner cannot request
    if (proj.owner.toString() === req.user.id) {
      return res.status(403).send("You cannot collaborate on your own project");
    }

    // Must be public & open for collab
    if (!proj.isPublic || !proj.openForCollab) {
      return res.status(403).send("Project is not open for collaboration");
    }

    // Prevent duplicate request
    const existing = await CollabRequest.findOne({
      projectId,
      requestedBy: req.user.id,
      status: "pending"
    });

    if (existing) {
      return res.status(400).send("You already requested collaboration");
    }

    // Create request
    await CollabRequest.create({
      projectId,
      requestedBy: req.user.id,
      message
    });
    

  res.redirect(`/projectvault/search/project/${projectId}?collab=success`);


  } catch (err) {
    console.error("Collaboration request error:", err);
    res.send("Error submitting collaboration request");
  }
});


// Owner collaboration inbox (fetch pending requests)
app.get("/projectvault/collab/requests/:projectId", auth, async (req, res) => {
  try {
    console.log("Fetching collab requests for project");
    const { projectId } = req.params;

    // 1. Find project
    const proj = await project.findById(projectId);
    if (!proj) {
      return res.status(404).send("Project not found");
    }

    // 2. Ownership check
    if (proj.owner.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }

    // 3. Fetch pending requests
    const requests = await CollabRequest.find({
      projectId,
      status: "pending"
    })
      .populate("requestedBy", "name department year")
      .sort({ requestedOn: 1 }); // oldest first (clean review flow)

    // 4. Respond with JSON (for modal)
    res.json({
      project: {
        id: proj._id,
        title: proj.title
      },
      requests
    });

  } catch (err) {
    console.error("Error fetching collaboration requests:", err);
    res.status(500).send("Error loading collaboration requests");
  }
});

// Accept / Reject collaboration request
app.post("/projectvault/collab/decision/:requestId", auth, async (req, res) => {
  try {
    const { requestId } = req.params;
    const { decision } = req.body; // "accepted" or "rejected"

    if (!["accepted", "rejected"].includes(decision)) {
      return res.status(400).send("Invalid decision");
    }

    // 1. Find request
    const request = await CollabRequest.findById(requestId);
    if (!request) {
      return res.status(404).send("Request not found");
    }

    // 2. Find project
    const proj = await project.findById(request.projectId);
    if (!proj) {
      return res.status(404).send("Project not found");
    }

    // 3. Ownership check
    if (proj.owner.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }

    // 4. Only pending requests allowed
    if (request.status !== "pending") {
      return res.status(400).send("Request already processed");
    }

    // 5. Update status
    request.status = decision;
    await request.save();

    res.json({
      success: true,
      requestId,
      decision
    });

  } catch (err) {
    console.error("Error processing collaboration decision:", err);
    res.status(500).send("Error processing decision");
  }
});

// Contributions page - shows projects user is involved in + their collab requests
app.get("/projectvault/contributions", auth, async (req, res) => {
  try {

    // ==========================
    //  STUDENT DASHBOARD
    // ==========================
    if (req.user.role === "student") {
   

      const acceptedRequests = await CollabRequest.find({
        requestedBy: req.user.id,
        status: "accepted"
      });
    
      const projectIds = acceptedRequests.map(r => r.projectId);

      let projects = await project.find({
        _id: { $in: projectIds }
      })
      .populate("owner", "name department")
      .populate("partners", "name")
      .populate("mentor", "name");

      projects=projects.map(p=>p.toObject());
      for (let p of projects) {
  const latestVersion = await projectVersion.findOne({
    projectId: p._id,
    contributor: new mongoose.Types.ObjectId(req.user.id)
  }).sort({ version: -1 });

p.latestContribution = latestVersion 
  ? latestVersion.toObject() 
  : null;
}


      const pendingVersions = await projectVersion.find({
        projectId: { $in: projectIds },
        contributor: new mongoose.Types.ObjectId(req.user.id),
        status: "pending"
      });
     
     




      const pendingProjectIds = pendingVersions.map(v =>
        v.projectId.toString()
      );

     projects.forEach(p => {

if (p.latestContribution) {

  if (p.latestContribution.status === "merged") {
      p.contributionState = "merged";

  } else if (
      p.latestContribution.status === "approved" &&
      !p.latestContribution.isPublic
  ) {
      p.contributionState = "awaiting-merge";

  } else if (p.latestContribution.status === "pending") {
      p.contributionState = "pending";

  } else if (p.latestContribution.status === "rejected") {
      p.contributionState = "rejected";

  } else {
      p.contributionState = null;
  }
}

});
    

      return res.render("contributions", {
        user: req.user,
        projects,
        submitted: req.query.submitted || false
      });
    }


    // ==========================
    //  MENTOR DASHBOARD
    // ==========================
    if (req.user.role === "mentor") {
      

      const pendingApprovals = await Approval.find({
        mentorId: req.user.id,
        status: "pending"
      })
      .populate({
        path: "versionId",
        populate: [
          {
            path: "projectId",
            populate: [
              { path: "owner", select: "name department" }
            ]
          },
          {
            path: "contributor",
            select: "name department"
          }
        ]
      });
      console.log(JSON.stringify(pendingApprovals, null, 2));
      
      return res.render("contributions", {
        user: req.user,
        approvals: pendingApprovals,
        submitted: false
      });
    }

  } catch (err) {
    console.error(err);
    res.status(500).send("Failed to load contributions page");
  }
});



//contribution submission route
app.post(
  "/projectvault/contributions/submit/:projectId",
  auth,
  upload.array("files"),
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const { title, description, projectUrl, github } = req.body;
      const userId = req.user.id;

       const foundproject = await project
    .findById(projectId)
    .populate("mentor");

  if (!foundproject) {
    return res.status(404).send("Project not found.");
  }

      // Check if pending version exists for this contributor
let existingVersion = await projectVersion.findOne({
  projectId,
  contributor: userId,
  status: "pending"
}).sort({ version: -1 });

if (existingVersion && existingVersion.mentorFeedback) {

  //  RESUBMISSION CASE

  existingVersion.changes = {
    title,
    description,
    projectUrl,
    github
  };

  // Handle removed files
  const removedFiles = req.body.removedFiles
    ? JSON.parse(req.body.removedFiles)
    : [];

  existingVersion.files = existingVersion.files.filter(f =>
    !removedFiles.includes(f.filename)
  );

  // Add new files
  if (req.files && req.files.length > 0) {
    const newFiles = req.files.map(file => ({
      filename: file.filename,
      path: file.path
    }));
    existingVersion.files.push(...newFiles);
  }

  // Reset feedback
  existingVersion.mentorFeedback = "";
  existingVersion.updatedAt = new Date();

  await existingVersion.save();

} else {

  //  FRESH SUBMISSION

  const latest = await projectVersion
    .find({ projectId })
    .sort({ version: -1 })
    .limit(1);

  const nextVersion =
    latest.length > 0 ? latest[0].version + 1 : 1;

  const uploadedFiles = req.files?.map(file => ({
    filename: file.filename,
    path: file.path
  })) || [];

  const newVersion = new projectVersion({
    projectId,
    contributor: userId,
    version: nextVersion,
    changes: {
      title,
      description,
      projectUrl,
      github
    },
    files: uploadedFiles
  });

  await newVersion.save();

  await Approval.create({
    projectId,
    versionId: newVersion._id,
    mentorId: foundproject.mentor._id
  });
}

res.redirect("/projectvault/contributions?submitted=true");

    } catch (err) {
      console.error(err);
      res.status(500).send("Something went wrong.");
    }
  }
);

//approve contribution route 
app.post("/projectvault/contributions/approve/:versionId", auth, async (req, res) => {
  try {
    const { versionId } = req.params;

    const version = await projectVersion.findById(versionId);
    if (!version) return res.status(404).send("Version not found");

    const approval = await Approval.findOne({
      versionId,
      mentorId: req.user.id,
      status: "pending"
    });

    if (!approval) return res.status(403).send("Not authorized");

    version.status = "approved";
    await version.save();

    approval.status = "approved";
    await approval.save();

    res.redirect("/projectvault/contributions");

  } catch (err) {
    console.log(err);
    res.status(500).send("Approve failed");
  }
});

//reject contribution route
app.post("/projectvault/contributions/reject/:versionId", auth, async (req, res) => {
  try {
    const { versionId } = req.params;

    const version = await projectVersion.findById(versionId);
    if (!version) return res.status(404).send("Version not found");

    const approval = await Approval.findOne({
      versionId,
      mentorId: req.user.id,
      status: "pending"
    });

    if (!approval) return res.status(403).send("Not authorized");

    version.status = "rejected";
    await version.save();

    approval.status = "rejected";
    await approval.save();

    res.redirect("/projectvault/contributions");

  } catch (err) {
    console.log(err);
    res.status(500).send("Reject failed");
  }
});

//review contribution route
app.post("/projectvault/contributions/review/:versionId", auth, async (req, res) => {
  try {
    const { versionId } = req.params;
    const { feedback } = req.body;

    const version = await projectVersion.findById(versionId);
    if (!version) return res.status(404).send("Version not found");

    const approval = await Approval.findOne({
      versionId,
      mentorId: req.user.id,
      status: "pending"
    });

    if (!approval) return res.status(403).send("Not authorized");

    version.mentorFeedback = feedback;
    version.status = "pending"; // stays pending
    await version.save();

    res.redirect("/projectvault/contributions");

  } catch (err) {
    console.log(err);
    res.status(500).send("Review failed");
  }
});

//delete files route for contribution
app.post("/projectvault/contributions/delete-file/:versionId", auth, async (req, res) => {
  const { versionId } = req.params;
  const { filename } = req.body;

  const version = await projectVersion.findById(versionId);

  version.files = version.files.filter(f => f.filename !== filename);

  await version.save();

  res.redirect("/projectvault/contributions");
});


//delete contribution after rejection
app.post("/projectvault/contributions/delete/:versionId", auth, async (req, res) => {
  try {
    const { versionId } = req.params;
    const userId = req.user.id;

    const version = await projectVersion.findById(versionId);

    if (!version) {
      return res.status(404).send("Version not found");
    }

    // Only contributor can delete
    if (version.contributor.toString() !== userId) {
      return res.status(403).send("Unauthorized");
    }

    // 1 Delete files from disk
    const fs = require("fs");
    version.files.forEach(file => {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    });

    // 2 Delete approval
    await Approval.deleteMany({ versionId: version._id });

    // 3 Delete version
    await projectVersion.findByIdAndDelete(versionId);

    // 4 VERY IMPORTANT: Delete collab request completely
    await CollabRequest.findOneAndDelete({
      projectId: version.projectId,
      requestedBy: version.contributor
    });

    res.redirect("/projectvault/contributions");

  } catch (err) {
    console.error(err);
    res.status(500).send("Delete failed");
  }
});

//merge contribution route after approval
app.post("/projectvault/contributions/merge/:versionId", auth, async (req, res) => {
  try {
    const { versionId } = req.params;

    const version = await projectVersion.findById(versionId)
      .populate("projectId");

    if (!version) return res.status(404).send("Not found");

    // Only project owner can merge
    if (version.projectId.owner.toString() !== req.user.id) {
      return res.status(403).send("Unauthorized");
    }
    
    version.status = "merged";
    version.isPublic = true;
    version.mergedAt = new Date();
    version.mergedBy = req.user.id;

    await version.save();

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).send("Merge failed");
  }
});



app.get("/projectvault/logout", (req, res) => {
  res.clearCookie("token");
  res.redirect("/projectvault");
});



const port= 3000;

app.listen(port,()=>{
    console.log("server runs on port 3000");
});