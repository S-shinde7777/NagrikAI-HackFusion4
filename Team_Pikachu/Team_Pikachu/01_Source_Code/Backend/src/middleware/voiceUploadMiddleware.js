
const multer = require("multer");

const MAX_AUDIO_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_AUDIO_TYPES = [
  "audio/webm",
  "audio/wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/ogg",
  "audio/flac",
  "audio/aac",
  "audio/x-m4a",
];

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_AUDIO_SIZE,
    files: 1,
    fields: 5,
  },

  fileFilter: (req, file, callback) => {
    const mimeType = file.mimetype
      ?.split(";")[0]
      ?.trim()
      ?.toLowerCase();

    if (!ALLOWED_AUDIO_TYPES.includes(mimeType)) {
      return callback(
        new Error("UNSUPPORTED_AUDIO_FORMAT")
      );
    }

    callback(null, true);
  },
});

const handleVoiceUpload = (req, res, next) => {
  upload.single("audio")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          message: "Audio file exceeds the 10 MB limit.",
        });
      }

      return res.status(400).json({
        success: false,
        message: "Invalid audio upload.",
      });
    }

    if (error.message === "UNSUPPORTED_AUDIO_FORMAT") {
      return res.status(415).json({
        success: false,
        message: "Unsupported audio format.",
      });
    }

    return res.status(400).json({
      success: false,
      message: "Audio upload failed.",
    });
  });
};

module.exports = {
  handleVoiceUpload,
};
