export type DatabaseProviderName = "supabase";
export type ImageStorageProviderName = "supabase" | "cloudinary";

export const appConfig = {
  // Database is isolated here so a future provider change starts from one place.
  databaseProvider: "supabase" as DatabaseProviderName,
  // Change VITE_IMAGE_STORAGE_PROVIDER to "cloudinary" when Cloudinary credentials are added.
  imageStorageProvider: (import.meta.env.VITE_IMAGE_STORAGE_PROVIDER || "supabase") as ImageStorageProviderName,
  cloudinary: {
    cloudName: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || "",
    uploadPreset: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || "",
  },
};