const jwt = require("jsonwebtoken");

module.exports = function (req, res, next) {//receive user info and token when user goes on protected (/projectvault/home) route
  const token = req.cookies.token;//extract token from browser cookie

  if (!token) {
    return res.redirect("/projectvault");
  }

  try {
    const decoded = jwt.verify(token, "projectvaultsecretkey");
    req.user = decoded; // { id, role }
    next(); //get request to /projectvault/home route
  } catch (err) {
    return res.redirect("/projectvault");
  }
};


//req.body == {email, password}
//req.cookies == {token}
//req.user == {id, role,exp,iat} from decoded token
//.user property is defined by me  