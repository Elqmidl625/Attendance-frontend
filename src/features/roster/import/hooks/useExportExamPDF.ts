import { useState, useCallback } from 'react';
import { classApi } from '../../services/class.api';

export interface UseExportExamPDFResult {
  isExporting: boolean;
  exportError: string | null;
  exportPDF: (classIds: string[], fileNameHint?: string) => Promise<void>;
}

/**
 * Hook xuất file PDF danh sách thí sinh dự thi chuẩn form Bách Khoa.
 *
 * Gửi mảng classIds và tên giám thị (nếu có) lên Backend.
 * Backend truy vấn database, gom nhóm, căn chỉnh chuẩn A4 và stream file PDF vector về.
 *
 * @returns Trạng thái đang xuất, lỗi (nếu có), và hàm kích hoạt xuất PDF.
 */
export function useExportExamPDF(): UseExportExamPDFResult {
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const exportPDF = useCallback(async (classIds: string[], fileNameHint?: string) => {
    if (!classIds || classIds.length === 0) {
      setExportError('Không có lớp thi nào để xuất PDF.');
      return;
    }

    setIsExporting(true);
    setExportError(null);

    try {
      // 1. Đọc thông tin giám thị lưu tạm tại localStorage (nếu có)
      let invigilators: Record<string, string> = {};
      try {
        const stored = localStorage.getItem('ClassPortrait_Invigilators');
        if (stored) {
          invigilators = JSON.parse(stored);
        }
      } catch (e) {
        console.warn('Không thể đọc thông tin giám thị từ localStorage:', e);
      }

      // 2. Gọi API Backend để tạo file PDF vector
      const blob = await classApi.exportPdf(classIds, invigilators);

      // 3. Kích hoạt tải file trên trình duyệt
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileNameHint || 'DanhSachDuThi.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err: any) {
      console.error('[useExportExamPDF] Lỗi khi xuất PDF:', err);
      let errorMsg = 'Có lỗi xảy ra khi xuất file PDF từ máy chủ.';
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) errorMsg = parsed.message;
        } catch {
          // fallback
        }
      } else if (err?.response?.data?.message) {
        errorMsg = err.response.data.message;
      } else if (err?.message) {
        errorMsg = err.message;
      }
      setExportError(errorMsg);
    } finally {
      setIsExporting(false);
    }
  }, []);

  return { isExporting, exportError, exportPDF };
}
