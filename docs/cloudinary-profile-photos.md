# Cloudinary profile photos

Hotel Elara stores user profile photos in Cloudinary as authenticated image assets. Room photos and website media remain in the existing private S3 bucket; no S3 migration or new bucket is needed.

## Console setup

In the Cloudinary Console, open **Settings → Access Keys** and copy the cloud name, API key, and API secret into the server runtime only:

```env
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
CLOUDINARY_PROFILE_PHOTO_UPLOAD_PRESET=hotel_elara_profile_photos
```

The preset can be created idempotently from the repository after those variables are configured:

```bash
npm run cloudinary:create-profile-photo-preset --prefix server
```

The script creates `hotel_elara_profile_photos` as a signed, authenticated image preset under `hotel-elara/profile-photos`. Running it again reuses the existing preset.

Do not add these values to Vite variables, client `.env` files, or browser code. Create the named preset in **Cloudinary Console → Settings → Upload → Upload presets** with these settings:

- Preset name: `hotel_elara_profile_photos`
- Signing mode: **Signed**; do not enable unsigned uploads
- Asset folder: `hotel-elara/profile-photos`
- Delivery type: **Authenticated**
- Resource type: **Image**
- Use filename or display-name as public ID: disabled
- Unique filename: disabled (the API supplies the UUID-based public ID)

The API still supplies the complete server-generated public ID `hotel-elara/profile-photos/{userId}/{uuid}` and explicitly sets `type=authenticated`, so the browser never uploads directly and cannot choose a folder or public ID. It stores only Cloudinary metadata in the existing user item. Browsers receive a fresh, short-lived signed private-download URL from `GET /api/auth/me`.

## Deployment

Add the three variables to the Vercel server/runtime environment for Preview and Production, then redeploy the API. Keep the existing AWS region, DynamoDB table, and S3 permissions unchanged. Verify upload, replacement, removal, login persistence, and URL refresh with an authenticated guest and administrator account.

Private-download URLs bypass normal CDN caching, so the UI requests them only when the current profile is fetched. Profile uploads are limited to JPEG, PNG, WebP, or AVIF files up to 5 MB and are rate-limited.
