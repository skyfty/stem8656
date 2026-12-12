import { getAccessToken } from '@stem86/platform-shared';

export function uploadMultipart<T>(
  path: string,
  file: File,
  onProgress?: (percent: number) => void,
) {
  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `/api/v1${path}`);
    const token = getAccessToken();
    if (token) request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    });
    request.addEventListener('load', () => {
      const body = JSON.parse(request.responseText || '{}') as {
        data?: T;
        error?: string;
        message?: string;
      };
      if (request.status >= 200 && request.status < 300) {
        resolve((body.data ?? body) as T);
      } else {
        reject(
          new Error(
            body.error ?? body.message ?? `上传失败（HTTP ${request.status}）`,
          ),
        );
      }
    });
    request.addEventListener('error', () =>
      reject(new Error('上传中断，请重试')),
    );
    const form = new FormData();
    form.append('file', file);
    request.send(form);
  });
}
