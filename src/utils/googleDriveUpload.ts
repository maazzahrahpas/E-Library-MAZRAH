import { getGoogleDrivePreviewUrl } from './fileUpload';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const ROOT_LIBRARY_FOLDER_NAME = 'E-Library MAZRAH - Koleksi E-Book';
const MAX_DRIVE_PDF_BYTES = 150 * 1024 * 1024; // 150 MB

export interface DriveUploadResult {
  fileId: string;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  folderPath: string;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sesi koneksi Google Drive berakhir. Silakan hubungkan ulang Google Drive Anda.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sanitizeFileName(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function driveJsonFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {})
    }
  });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errData = await res.json();
      detail = errData?.error?.message || detail;
    } catch {
      // ignore non-JSON error
    }
    if (res.status === 403 && detail.toLowerCase().includes('insufficient')) {
      throw new DriveAuthExpiredError(
        'Izin Google Drive belum aktif pada sesi ini. Klik "Hubungkan Google Drive" dan centang izin Google Drive.'
      );
    }
    throw new Error(`Google Drive Error: ${detail}`);
  }

  return res.json() as Promise<T>;
}

async function findOrCreateFolder(
  folderName: string,
  accessToken: string,
  parentId?: string
): Promise<string> {
  const escapedName = escapeDriveQueryValue(folderName);
  const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : '';
  const query = `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentClause}`;

  const searchUrl = `${DRIVE_FILES_API}?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=5&spaces=drive`;
  const searchRes = await driveJsonFetch<{ files?: Array<{ id: string; name: string }> }>(
    searchUrl,
    accessToken
  );

  if (searchRes.files && searchRes.files.length > 0) {
    return searchRes.files[0].id;
  }

  const created = await driveJsonFetch<{ id: string }>(DRIVE_FILES_API, accessToken, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {})
    })
  });

  return created.id;
}

async function initiateResumableUpload(
  fileName: string,
  fileSize: number,
  parentFolderId: string,
  accessToken: string
): Promise<string> {
  const res = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=resumable&fields=id,name,size`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/pdf',
        'X-Upload-Content-Length': String(fileSize)
      },
      body: JSON.stringify({
        name: fileName,
        mimeType: 'application/pdf',
        parents: [parentFolderId]
      })
    }
  );

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errData = await res.json();
      detail = errData?.error?.message || detail;
    } catch {
      // ignore
    }
    throw new Error(`Gagal memulai upload ke Google Drive: ${detail}`);
  }

  const uploadLocation = res.headers.get('Location');
  if (!uploadLocation) {
    throw new Error('Google Drive tidak mengembalikan sesi upload.');
  }
  return uploadLocation;
}

function uploadFileBytesToResumableSession(
  uploadUrl: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ id: string; name?: string; size?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', 'application/pdf');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const pct = Math.min(94, Math.max(15, Math.round((event.loaded / event.total) * 85) + 10));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status === 401) {
        reject(new DriveAuthExpiredError());
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText);
          resolve(parsed);
        } catch {
          reject(new Error('Respons upload Google Drive tidak dapat dibaca.'));
        }
      } else {
        reject(new Error(`Upload Google Drive gagal (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Koneksi terputus saat mengunggah PDF ke Google Drive.'));
    };

    xhr.send(file);
  });
}

async function setPublicReaderPermission(fileId: string, accessToken: string): Promise<void> {
  await driveJsonFetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}/permissions`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone'
      })
    }
  );
}

/**
 * Automatically creates/reuses organized folders in the Admin's Google Drive:
 *   `E-Library MAZRAH - Koleksi E-Book / <Category>`
 * Uploads the PDF via Resumable Upload with live progress, sets `anyone: reader` permission
 * so students can read seamlessly in the E-Reader without downloading, and returns the `/preview` URL.
 */
export async function uploadPdfToGoogleDrive(
  file: File,
  options: {
    accessToken: string;
    bookTitle?: string;
    categoryName?: string;
    year?: number;
    onProgress?: (percent: number, stageLabel?: string) => void;
  }
): Promise<DriveUploadResult> {
  const { accessToken, bookTitle, categoryName, year, onProgress } = options;

  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    throw new Error('File E-Book harus berformat PDF (.pdf).');
  }
  if (file.size > MAX_DRIVE_PDF_BYTES) {
    throw new Error('Ukuran file PDF melebihi batas 150 MB untuk upload browser.');
  }
  if (!accessToken) {
    throw new DriveAuthExpiredError();
  }

  const cleanCategory = sanitizeFileName(categoryName || 'Umum') || 'Umum';
  const baseTitle = sanitizeFileName(
    bookTitle?.trim() || file.name.replace(/\.pdf$/i, '')
  ) || 'Dokumen E-Book';
  const targetFileName = `${baseTitle}${year ? ` (${year})` : ''}.pdf`;

  onProgress?.(5, 'Menyiapkan folder perpustakaan di Google Drive...');
  const rootFolderId = await findOrCreateFolder(ROOT_LIBRARY_FOLDER_NAME, accessToken);

  onProgress?.(10, `Menyiapkan subfolder "${cleanCategory}"...`);
  const categoryFolderId = await findOrCreateFolder(cleanCategory, accessToken, rootFolderId);

  onProgress?.(15, 'Memulai unggah file PDF ke Google Drive...');
  const uploadSessionUrl = await initiateResumableUpload(
    targetFileName,
    file.size,
    categoryFolderId,
    accessToken
  );

  const uploadedFile = await uploadFileBytesToResumableSession(
    uploadSessionUrl,
    file,
    (pct) => onProgress?.(pct, `Mengunggah ke Google Drive (${pct}%)...`)
  );

  onProgress?.(96, 'Mengatur izin baca untuk santri & guru...');
  await setPublicReaderPermission(uploadedFile.id, accessToken);

  onProgress?.(100, 'Selesai diunggah ke Google Drive!');
  const previewUrl =
    getGoogleDrivePreviewUrl(`https://drive.google.com/file/d/${uploadedFile.id}/view`) ||
    `https://drive.google.com/file/d/${uploadedFile.id}/preview`;

  return {
    fileId: uploadedFile.id,
    fileUrl: previewUrl,
    fileName: uploadedFile.name || targetFileName,
    fileSize: file.size,
    folderPath: `${ROOT_LIBRARY_FOLDER_NAME} / ${cleanCategory}`
  };
}
