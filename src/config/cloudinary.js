const cloudinary = require("cloudinary").v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Upload a file buffer (from multer memory storage) to Cloudinary.
// type "authenticated" means the file can only be opened with the signed URL
// Cloudinary returns, so nobody can guess the link from the file name.
function uploadBuffer(buffer, isPdf) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "pulseworks/attachments",
        resource_type: isPdf ? "raw" : "image",
        type: "authenticated",
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });
}

async function deleteFile(publicId, resourceType) {
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, type: "authenticated" });
}

module.exports = { uploadBuffer, deleteFile };
