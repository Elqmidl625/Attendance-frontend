import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { classApi, StudentSearchResponse, StudentSearchResultItem } from '../services/class.api';
import { PHOTO_CONFIG } from '../../../config/constants';
import { formatDate, formatTime } from '../utils/roster.utils';

interface StudentGlobalSearchBarProps {
  /** Nếu truyền vào, chỉ tìm sinh viên trong file Excel (importHistoryId) đó */
  importHistoryId?: string;
  /** Tên file Excel đang lọc (để hiển thị badge cho người dùng) */
  sourceName?: string;
  /** Callback để bỏ lọc theo file và chuyển về tìm toàn bộ */
  onClearScope?: () => void;
  /** Tăng số này để tự động focus vào ô tìm kiếm từ component cha */
  focusSignal?: number;
  /** Placeholder tùy chỉnh */
  placeholder?: string;
}

export default function StudentGlobalSearchBar({
  importHistoryId,
  sourceName,
  onClearScope,
  focusSignal,
  placeholder = 'Tìm sinh viên trong toàn bộ danh sách Excel đã upload (MSSV hoặc Họ tên)...',
}: StudentGlobalSearchBarProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StudentSearchResponse | null>(null);

  useEffect(() => {
    if (focusSignal && focusSignal > 0) {
      inputRef.current?.focus();
    }
  }, [focusSignal]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      requestIdRef.current += 1;
      setLoading(false);
      setError(null);
      setResult(null);
      return;
    }

    const currentReqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    const timer = setTimeout(async () => {
      try {
        const data = await classApi.searchStudents(trimmed, importHistoryId, 50);
        if (requestIdRef.current !== currentReqId) return;
        setResult(data);
      } catch (err: any) {
        if (requestIdRef.current !== currentReqId) return;
        const msg = err?.response?.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : msg || 'Không thể tìm kiếm sinh viên. Vui lòng thử lại.');
        setResult(null);
      } finally {
        if (requestIdRef.current === currentReqId) {
          setLoading(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, importHistoryId]);

  const handleOpenStudentRoom = (item: StudentSearchResultItem) => {
    navigate(`/classes/${item.classId}`, {
      state: { searchMssv: item.mssv },
    });
  };

  const handleClear = () => {
    setQuery('');
    setResult(null);
    setError(null);
    inputRef.current?.focus();
  };

  const trimmedQuery = query.trim();

  return (
    <div className="card border shadow-sm mb-3" style={{ borderRadius: '10px', overflow: 'hidden' }}>
      <div className="card-body py-2 px-3" style={{ backgroundColor: '#ffffff' }}>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <div className="d-flex align-items-center gap-2 text-primary fw-semibold" style={{ fontSize: '0.88rem', whiteSpace: 'nowrap' }}>
            <i className="bi bi-person-search" />
            <span>Tra cứu sinh viên</span>
          </div>

          {importHistoryId && (
            <span
              className="badge d-inline-flex align-items-center gap-1"
              style={{
                backgroundColor: '#eef2ff',
                color: '#3730a3',
                border: '1px solid #c7d2fe',
                fontWeight: 600,
                fontSize: '0.78rem',
                padding: '5px 8px',
                maxWidth: '320px',
              }}
              title={sourceName || 'File đã chọn'}
            >
              <i className="bi bi-file-earmark-excel" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                File: {sourceName || 'Đã chọn'}
              </span>
              {onClearScope && (
                <button
                  type="button"
                  onClick={onClearScope}
                  aria-label="Tìm trên tất cả các file"
                  title="Bỏ lọc file (tìm trên tất cả file đã upload)"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#4338ca',
                    padding: '0 0 0 4px',
                    lineHeight: 1,
                    cursor: 'pointer',
                    fontWeight: 700,
                  }}
                >
                  ×
                </button>
              )}
            </span>
          )}

          <div className="position-relative flex-grow-1" style={{ minWidth: '240px' }}>
            <i
              className="bi bi-search text-muted"
              style={{
                position: 'absolute',
                left: '11px',
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
                fontSize: '0.85rem',
              }}
            />
            <input
              ref={inputRef}
              type="text"
              className="form-control form-control-sm"
              placeholder={
                importHistoryId
                  ? `Nhập MSSV hoặc Họ tên để tìm trong "${sourceName || 'file này'}"...`
                  : placeholder
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ paddingLeft: '32px', paddingRight: '32px', height: '34px' }}
              aria-label="Tìm kiếm sinh viên theo MSSV hoặc Họ tên"
            />
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Xóa từ khóa tìm kiếm"
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#6b7280',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  lineHeight: 1,
                  padding: '2px 4px',
                }}
              >
                ×
              </button>
            )}
          </div>

          {loading && (
            <div className="d-flex align-items-center gap-1 text-muted" style={{ fontSize: '0.8rem' }}>
              <span className="spinner-border spinner-border-sm text-primary" role="status" aria-hidden="true" />
              <span>Đang tìm...</span>
            </div>
          )}

          {!loading && result && (
            <span className="text-muted" style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
              Tìm thấy <strong className="text-dark">{result.total}</strong> kết quả
              {result.total > result.items.length ? ` (hiển thị ${result.items.length} đầu tiên)` : ''}
            </span>
          )}
        </div>

        {trimmedQuery.length === 1 && (
          <div className="text-muted mt-1" style={{ fontSize: '0.78rem' }}>
            Nhập thêm ít nhất 1 ký tự nữa để bắt đầu tìm kiếm...
          </div>
        )}

        {error && (
          <div className="alert alert-danger py-2 px-3 mt-2 mb-0" style={{ fontSize: '0.84rem' }} role="alert">
            {error}
          </div>
        )}

        {!loading && result && result.items.length === 0 && (
          <div className="text-muted text-center py-3" style={{ fontSize: '0.86rem' }}>
            Không tìm thấy sinh viên nào khớp với <strong>"{result.query}"</strong>
            {importHistoryId ? ` trong file "${sourceName || 'đã chọn'}"` : ''}.
          </div>
        )}

        {!loading && result && result.items.length > 0 && (
          <div className="table-responsive mt-2" style={{ maxHeight: '340px', overflowY: 'auto' }}>
            <table className="table table-sm table-hover align-middle mb-0" style={{ fontSize: '0.84rem' }}>
              <thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr>
                  <th style={{ width: '44px' }}>Ảnh</th>
                  <th>MSSV</th>
                  <th>Họ và tên</th>
                  <th>Học phần / Mã lớp</th>
                  <th className="text-center">Phòng thi</th>
                  <th className="text-center">Ngày thi</th>
                  <th className="text-center">Giờ / Kíp</th>
                  {!importHistoryId && <th>File nguồn</th>}
                  <th className="text-end" style={{ width: '115px' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr
                    key={`${item.classId}-${item.studentId}`}
                    onClick={() => handleOpenStudentRoom(item)}
                    style={{ cursor: 'pointer' }}
                    title="Nhấn để mở phòng thi và định vị sinh viên này"
                  >
                    <td>
                      <img
                        src={item.photoUrl || PHOTO_CONFIG.PLACEHOLDER_URL}
                        alt={item.mssv}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = PHOTO_CONFIG.PLACEHOLDER_URL;
                        }}
                        style={{
                          width: '32px',
                          height: '38px',
                          objectFit: 'cover',
                          borderRadius: '4px',
                          border: '1px solid #e5e7eb',
                          backgroundColor: '#f3f4f6',
                        }}
                      />
                    </td>
                    <td className="font-monospace fw-semibold text-primary">{item.mssv}</td>
                    <td>
                      <div className="fw-semibold text-dark">{item.fullName}</div>
                      {item.className && (
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          {item.className}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="fw-medium">
                        {item.courseCode} – {item.courseName}
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        Mã lớp: {item.classCode || '—'}
                        {item.semester ? ` · HK ${item.semester}` : ''}
                      </div>
                    </td>
                    <td className="text-center">
                      {item.examRoom ? (
                        <span className="badge text-bg-dark font-monospace" style={{ fontSize: '0.78rem' }}>
                          {item.examRoom}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                      {item.examDate ? formatDate(item.examDate) : '—'}
                    </td>
                    <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                      <div>{item.examTime ? formatTime(item.examTime) : '—'}</div>
                      {item.examShift && (
                        <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                          {item.examShift}
                        </div>
                      )}
                    </td>
                    {!importHistoryId && (
                      <td style={{ maxWidth: '180px' }}>
                        <div
                          className="text-muted"
                          style={{
                            fontSize: '0.76rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={item.sourceName || ''}
                        >
                          {item.sourceName || '—'}
                        </div>
                      </td>
                    )}
                    <td className="text-end" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline-primary btn-sm"
                        style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenStudentRoom(item);
                        }}
                      >
                        Mở phòng →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
