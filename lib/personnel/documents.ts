export const PERSONNEL_LIST_CAP = 10;
export const PERSONNEL_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const PERSONNEL_FILE_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
export const PERSONNEL_IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

const PERSONNEL_FILE_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/** Client check before upload. The API enforces the same limits. */
export function personnelFileRejection(file: File): string | null {
  const type = file.type === "image/jpg" ? "image/jpeg" : file.type;
  const nameOk = /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
  if (type) {
    if (!PERSONNEL_FILE_TYPES.has(type)) {
      return "Only PDF, JPEG, PNG, and WebP files are allowed.";
    }
  } else if (!nameOk) {
    return "Only PDF, JPEG, PNG, and WebP files are allowed.";
  }
  if (file.size > PERSONNEL_FILE_MAX_BYTES) {
    return "Each file must be 5 MB or smaller.";
  }
  return null;
}

/** Passport photos are images. PDF is allowed on the other document slots. */
export function personnelImageRejection(file: File): string | null {
  const type = file.type === "image/jpg" ? "image/jpeg" : file.type;
  const nameOk = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (type) {
    if (type === "application/pdf" || !PERSONNEL_FILE_TYPES.has(type)) {
      return "Upload a JPEG, PNG, or WebP photo.";
    }
  } else if (!nameOk) {
    return "Upload a JPEG, PNG, or WebP photo.";
  }
  if (file.size > PERSONNEL_FILE_MAX_BYTES) {
    return "Each file must be 5 MB or smaller.";
  }
  return null;
}
