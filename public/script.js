let createbtn = document.querySelector('.createbtn');
let modal = document.querySelector('.modal');
let closebtn = document.querySelectorAll('.closebtn');
let view=document.querySelectorAll('.view');
let edit=document.querySelectorAll('.edit');
let form=document.getElementById('projectform');


  ;
  



createbtn.addEventListener('click', () => {
    modal.style.visibility = "visible";
    form.reset();
     //important because the same form is used for editing as well
     document.getElementById("formheading").innerHTML="Create a New Project";
     form.action="/projectvault/home";
    
});

closebtn.forEach(btn=>
    {btn.addEventListener('click', () => {
   
    btn.closest('.modal').style.visibility = "hidden";
   
 
});
    });











view.forEach(btn => {
  btn.addEventListener("click", () => {
    const id = btn.dataset.id;
    

    document.getElementById(`view-${id}`).style.visibility = "visible";
  });
});


edit.forEach(btn => {
    
  btn.addEventListener("click", () => {
    console.log("edit buttn works");
    const project = JSON.parse(btn.dataset.project);
    
    // 1️ Fill form fields
    document.getElementById("formheading").innerHTML="Edit Your Project";
    document.getElementById("title").value = project.title;
    document.getElementById("description").value = project.description || "";
    document.getElementById("keywords").value = project.keywords.join(", ");
    document.getElementById("url").value = project.projectUrl || "";

    document.getElementById("mentor").value = project.mentor._id;
    document.getElementById("partner").value =
      project.partners.length > 0 ? project.partners[0]._id : "none";

      

      loadExistingFiles(project);
    // 2️Change form action (EDIT)
    form.action = `/projectvault/edit/${project._id}`;

   
    modal.style.visibility = "visible";
  });
});

let deletedFiles = [];


function loadExistingFiles(project)
{
  const container=document.getElementById("existingFilesContainer");
  container.innerHTML="";
  deletedFiles=[];
  document.getElementById("deletedFiles").value="";

  if(!project.files || project.files.length === 0) return;
   project.files.forEach(file =>{
    const chip=document.createElement("div");
    chip.className="file-chip";
    chip.dataset.filename=file.filename;
    chip.innerHTML=`
    <span class="file-name">📄 ${file.filename}</span>
    <span class="remove-file">✖</span>`;
     
    container.appendChild(chip);
   });
   attachRemoveHandlers();
}

function attachRemoveHandlers()
{
  document.querySelectorAll(".remove-file").forEach(btn => {
  btn.addEventListener("click", (e) => {
    const chip = e.target.closest(".file-chip");
    const filename = chip.dataset.filename;

    //  Remove from UI immediately
    chip.remove();

    // Remember for backend deletion
    deletedFiles.push(filename);

    //  Update hidden input
    document.getElementById("deletedFiles").value =
      JSON.stringify(deletedFiles);
  });
});
}


document.querySelectorAll(".delete").forEach(btn=>
{
  btn.addEventListener("click",()=>{
      const projectId=btn.dataset.id;
      const confirmation=confirm("Are you sure you want to delete this project\nThis cannot be undone.");

      if(!confirmation) return;
      window.location.href=`/projectvault/delete/${projectId}`;
  });
}
);

