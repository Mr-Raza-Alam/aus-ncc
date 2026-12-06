/**
 * AUS-NCC Universal Media Compression Utility
 * 
 * Compresses images client-side before uploading to cloud storage / backend:
 * - Reduces multi-megabyte camera snaps (4-8 MB) down to ~150-300 KB
 * - Preserves visual clarity for documents, bills, faces, and signatures
 * - Uses standard HTML5 Canvas & Blob compression (zero third-party dependency)
 */

export const COMPRESSION_PROFILES = {
  // For drill photos, parade attendance geotags, event snapshots
  PARADE_PHOTO: {
    maxWidth: 1600,
    maxHeight: 1600,
    quality: 0.8,
    outputType: 'image/jpeg',
  },
  // For printed paper bills, vendor vouchers, ledger receipts (high contrast text)
  DOCUMENT_SCAN: {
    maxWidth: 1800,
    maxHeight: 1800,
    quality: 0.85,
    outputType: 'image/jpeg',
  },
  // For candidate passport photos and digital signatures (tight pass size)
  ID_PORTRAIT: {
    maxWidth: 600,
    maxHeight: 600,
    quality: 0.85,
    outputType: 'image/jpeg',
  },
  // Fast thumbnail preview
  THUMBNAIL: {
    maxWidth: 400,
    maxHeight: 400,
    quality: 0.75,
    outputType: 'image/jpeg',
  },
};

/**
 * Compresses an image File using browser Canvas API
 * @param {File|Blob} file - Original raw image file
 * @param {Object} customOptions - Overrides for maxWidth, maxHeight, quality, outputType
 * @returns {Promise<File>} Compressed File ready for multipart/form-data upload
 */
export async function compressImage(file, customOptions = {}) {
  // If not an image or is SVG, return original directly
  if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return file;
  }

  const options = {
    ...COMPRESSION_PROFILES.PARADE_PHOTO,
    ...customOptions,
  };

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (readerEvent) => {
      const img = new Image();

      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Calculate aspect-ratio-preserved bounding box
        if (width > height) {
          if (width > options.maxWidth) {
            height = Math.round((height * options.maxWidth) / width);
            width = options.maxWidth;
          }
        } else {
          if (height > options.maxHeight) {
            width = Math.round((width * options.maxHeight) / height);
            height = options.maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return resolve(file); // fallback to original if canvas fails
        }

        // Apply clean smoothing for crisp text and edges
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              return resolve(file);
            }

            // Only use compressed if it actually reduced the file size
            if (blob.size < file.size) {
              const compressedFile = new File([blob], file.name, {
                type: options.outputType || 'image/jpeg',
                lastModified: Date.now(),
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          options.outputType || 'image/jpeg',
          options.quality
        );
      };

      img.onerror = () => resolve(file); // fail-safe fallback
      img.src = readerEvent.target.result;
    };

    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

/**
 * Helper to display human-readable file sizes in MB/KB
 */
export function formatBytes(bytes, decimals = 1) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export default compressImage;
