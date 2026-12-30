
const crypto = require("crypto");

const generateGrievanceId = () => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomPart = crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase();

  return `NAG-${timestamp}-${randomPart}`;
};

const generateWorkOrderId = () => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomPart = crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase();

  return `WO-${timestamp}-${randomPart}`;
};

const generateTraceId = () => {
  return crypto.randomUUID();
};

module.exports = {
  generateGrievanceId,
  generateWorkOrderId,
  generateTraceId,
};
