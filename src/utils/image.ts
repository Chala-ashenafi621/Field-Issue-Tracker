export async function compressImageToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.72
): Promise<{ dataUrl: string; fileName: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPEG, or WebP)');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  // Fallback for test environments without full Canvas 2D decoding
  if (typeof Image === 'undefined') {
    return { dataUrl: rawDataUrl.slice(0, 400000), fileName: file.name };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, fileName: file.name });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      resolve({ dataUrl: compressed, fileName: file.name });
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, fileName: file.name });
    img.src = rawDataUrl;
  });
}
