
const express = require("express");
const { body, validationResult } = require("express-validator");

const router = express.Router();

const {
  loginUser,
} = require("../controllers/authController");

const {
  protect,
} = require("../middleware/authMiddleware");

// Login API
router.post(
  "/login",
  [
    body("email")
      .isEmail()
      .withMessage("Valid email is required."),

    body("password")
      .isString()
      .notEmpty()
      .withMessage("Password is required."),
  ],
  (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array(),
      });
    }

    next();
  },
  loginUser
);

// Verify currently logged-in user
router.get("/me", protect, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
});

module.exports = router;
