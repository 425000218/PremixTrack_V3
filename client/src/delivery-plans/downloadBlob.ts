// Cho trình duyệt tải một Blob về máy (xuất Excel, ảnh PNG, ZIP của màn Kế hoạch giao). Không ghi gì ở server, không lưu vào localStorage (AC-DEL-02.6).
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
