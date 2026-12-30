
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    // User must first pass authentication middleware.
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // Check user's role against permitted roles.
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
};

module.exports = {
  authorizeRoles,
};
