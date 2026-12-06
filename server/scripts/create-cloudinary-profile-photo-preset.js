import { v2 as cloudinary } from 'cloudinary';
import { environment } from '../src/config/environment.js';

const presetName = environment.cloudinary.profilePhotoUploadPreset;

if (!environment.cloudinary.cloudName || !environment.cloudinary.apiKey || !environment.cloudinary.apiSecret) {
  throw new Error('CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required.');
}

cloudinary.config({
  cloud_name: environment.cloudinary.cloudName,
  api_key: environment.cloudinary.apiKey,
  api_secret: environment.cloudinary.apiSecret,
  secure: true,
});

const presetOptions = {
  name: presetName,
  unsigned: false,
  folder: 'hotel-elara/profile-photos',
  type: 'authenticated',
  resource_type: 'image',
  use_filename: false,
  unique_filename: false,
  overwrite: false,
};

try {
  const existing = await cloudinary.api.upload_preset(presetName);
  console.log(JSON.stringify({
    created: false,
    exists: true,
    name: existing?.name || presetName,
    folder: existing?.folder || null,
    type: existing?.type || null,
    unsigned: Boolean(existing?.unsigned),
  }));
} catch (error) {
  const status = error?.http_code || error?.statusCode || error?.error?.http_code || error?.error?.statusCode;
  if (status !== 404) throw error;

  const created = await cloudinary.api.create_upload_preset(presetOptions);
  console.log(JSON.stringify({
    created: true,
    exists: true,
    name: created?.name || presetName,
    folder: created?.folder || presetOptions.folder,
    type: created?.type || presetOptions.type,
    unsigned: Boolean(created?.unsigned),
  }));
}
