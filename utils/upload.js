const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + crypto.randomBytes(6).toString('hex');
    const userId = req.session.user.id;
    cb(null, `user${userId}-${uniqueSuffix}.zip`);
  }
});

function fileFilter(req, file, cb) {
  const isZipMime = ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'].includes(file.mimetype);
  const isZipExt = path.extname(file.originalname).toLowerCase() === '.zip';
  if (isZipExt && isZipMime) {
    return cb(null, true);
  }
  cb(new Error('Only .zip files are allowed.'));
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 100 * 1024 * 1024 } // 100 MB cap
});

module.exports = upload;
