import { supabase } from "@/integrations/supabase/client";
import { appConfig } from "@/lib/appConfig";

interface UploadImageInput {
  file: File;
  folder: string;
}

interface ImageStorageProvider {
  uploadImage(input: UploadImageInput): Promise<string>;
}

const supabaseImageStorage: ImageStorageProvider = {
  async uploadImage({ file, folder }) {
    const ext = file.name.split(".").pop();
    const filePath = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("work-log-images").upload(filePath, file);
    if (error) throw error;
    const { data: { publicUrl } } = supabase.storage.from("work-log-images").getPublicUrl(filePath);
    return publicUrl;
  },
};

const cloudinaryImageStorage: ImageStorageProvider = {
  async uploadImage({ file, folder }) {
    const { cloudName, uploadPreset } = appConfig.cloudinary;
    if (!cloudName || !uploadPreset) throw new Error("Cloudinary cloud name/upload preset is not configured");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);
    formData.append("folder", `sr-constructions/${folder}`);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: formData,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message || "Cloudinary upload failed");
    return data.secure_url;
  },
};

export const imageStorage = appConfig.imageStorageProvider === "cloudinary" ? cloudinaryImageStorage : supabaseImageStorage;