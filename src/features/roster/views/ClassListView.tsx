import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useClasses } from '../hooks/useClasses';
import ShellHeader from '../../../layouts/ShellHeader';
import { Class } from '../../../types/Class';
import { formatDate, formatTime } from '../utils/roster.utils';
import { useExportExamPDF } from '../import/hooks/useExportExamPDF';
import ShareLinkModal from '../share/components/ShareLinkModal';
import { useInvigilators } from '../hooks/useInvigilators';
import StudentGlobalSearchBar from '../components/StudentGlobalSearchBar';
import { classApi } from '../services/class.api';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const GROUP_OPTIONS = [
  { value: 'courseCode', label: 'Theo mã học phần' },
  { value: 'examDate', label: 'Theo ngày thi' },
] as const;

type GroupBy = typeof GROUP_OPTIONS[number]['value'];
type ArchiveTab = 'active' | 'archived';

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isPastExam(examDate?: string): boolean {
  if (!examDate) return false;
  const datePart = String(examDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return false;
  return datePart < getTodayIsoDate();
}

type SortConfig = { key: keyof Class | 'classCodes', direction: 'asc' | 'desc' } | null;


function getGroupKey(cls: Class, groupBy: GroupBy): string {
  if (groupBy === 'courseCode') return cls.courseCode ? `${cls.courseCode}${cls.courseName ? ' – ' + cls.courseName : ''}` : '(Chưa có mã HP)';
  if (groupBy === 'examDate') return cls.examDate ? formatDate(cls.examDate) : '(Chưa có ngày thi)';
  return '';
}

function groupClasses(classes: Class[], groupBy: GroupBy): Map<string, Class[]> {
  const map = new Map<string, Class[]>();
  for (const cls of classes) {
    const key = getGroupKey(cls, groupBy);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(cls);
  }
  return map;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ClassListView() {
  const navigate = useNavigate();
  const { classes, loading, error, refetchClasses } = useClasses({ enabled: true });

  const [searchQuery, setSearchQuery] = useState('');
  const [archiveTab, setArchiveTab] = useState<ArchiveTab>('active');
  const [selectedSemester, setSelectedSemester] = useState<string>('all');
  const [groupBy, setGroupBy] = useState<GroupBy>('courseCode');
  const { isExporting: isExportingPDF, exportPDF } = useExportExamPDF();
  const { invigilators, updateInvigilator } = useInvigilators();
  const [exportingGroupKey, setExportingGroupKey] = useState<string | null>(null);
  const [archivingKey, setArchivingKey] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [shareModalClass, setShareModalClass] = useState<Class | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);

  const handleSort = (key: keyof Class | 'classCodes') => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  // Lưu vị trí cuộn trang liên tục (vì React Router có thể reset scroll về 0 trước khi unmount)
  useEffect(() => {
    let timeoutId: any;
    const handleScroll = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        localStorage.setItem('classListScrollPosition', window.scrollY.toString());
      }, 100);
    };

    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, []);

  // Khôi phục vị trí sau khi data đã load và render xong
  useEffect(() => {
    if (!loading && classes.length > 0) {
      const savedPosition = localStorage.getItem('classListScrollPosition');
      if (savedPosition) {
        setTimeout(() => {
          window.scrollTo({ top: parseInt(savedPosition, 10), behavior: 'auto' });
        }, 150); // delay một chút đảm bảo render xong DOM các item trong danh sách
      }
    }
  }, [loading, classes.length]);

  const renderSortableHeader = (label: string, key: keyof Class | 'classCodes', className = '', alignCenter = false) => {
    const isSorted = sortConfig?.key === key;
    return (
      <th 
        className={`${className} sortable-header`}
        style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
        onClick={() => handleSort(key)}
        title={`Sắp xếp theo ${label}`}
      >
        <div className={`d-flex align-items-center gap-1 ${alignCenter ? 'justify-content-center' : ''}`}>
          {label}
          <span className="text-primary d-flex align-items-center" style={{ opacity: isSorted ? 1 : 0.4, fontSize: '0.9rem' }}>
            {isSorted ? (
              sortConfig.direction === 'asc' ? <i className="bi bi-arrow-up"></i> : <i className="bi bi-arrow-down"></i>
            ) : (
              <i className="bi bi-arrow-down-up" style={{ fontSize: '0.8rem' }}></i>
            )}
          </span>
        </div>
      </th>
    );
  };

  const handleExportGroupPDF = async (groupKey: string, items: Class[]) => {
    const classIds = items.map(c => c.id).filter(Boolean);
    if (classIds.length === 0) return;
    setExportingGroupKey(groupKey);
    try {
      const firstName = items[0];
      const fileName = `${(firstName?.courseCode ?? 'HP').replace(/[^a-zA-Z0-9]/g, '_')}_DanhSachDuThi.pdf`;
      await exportPDF(classIds, fileName);
    } finally {
      setExportingGroupKey(null);
    }
  };

  const handleToggleArchive = async (classIds: string[], nextArchived: boolean, key: string) => {
    if (classIds.length === 0) return;
    setArchivingKey(key);
    setArchiveError(null);
    try {
      await classApi.setArchiveStatus(classIds, nextArchived);
      await refetchClasses();
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setArchiveError(
        Array.isArray(msg)
          ? msg.join(', ')
          : msg || 'Không thể cập nhật trạng thái lưu trữ lớp. Vui lòng thử lại.',
      );
    } finally {
      setArchivingKey(null);
    }
  };

  // Đếm lớp đang hoạt động / đã lưu trữ và lớp đã qua ngày thi
  const { activeCount, archivedCount, pastActiveClassIds, semesters } = useMemo(() => {
    let active = 0;
    let archived = 0;
    const pastIds: string[] = [];
    const semesterSet = new Set<string>();

    for (const cls of classes) {
      if (cls.semester) semesterSet.add(cls.semester);
      if (cls.isArchived) {
        archived += 1;
      } else {
        active += 1;
        if (isPastExam(cls.examDate)) {
          pastIds.push(cls.id);
        }
      }
    }

    return {
      activeCount: active,
      archivedCount: archived,
      pastActiveClassIds: pastIds,
      semesters: Array.from(semesterSet).sort((a, b) => b.localeCompare(a)),
    };
  }, [classes]);

  const handleArchivePastExams = async () => {
    if (pastActiveClassIds.length === 0) return;
    const confirmed = window.confirm(
      `Lưu trữ ${pastActiveClassIds.length} lớp thi đã qua ngày thi? Bạn vẫn có thể xem lại hoặc khôi phục trong mục "Đã lưu trữ".`,
    );
    if (!confirmed) return;
    await handleToggleArchive(pastActiveClassIds, true, 'past-exams');
  };

  // Filter theo tab archive + học kỳ + search
  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const showArchived = archiveTab === 'archived';
    return classes.filter((cls) => {
      if (Boolean(cls.isArchived) !== showArchived) return false;
      if (selectedSemester !== 'all' && cls.semester !== selectedSemester) return false;
      if (!q) return true;
      const haystack = [
        cls.courseCode, cls.courseName, cls.classExamCode,
        cls.semester, cls.examRoom, cls.instructor, cls.department,
        ...(cls.classCodes ?? []),
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [classes, archiveTab, selectedSemester, searchQuery]);

  // Group
  const grouped = useMemo(() => groupClasses(filteredClasses, groupBy), [filteredClasses, groupBy]);

  const handleRowClick = (classId: string) => navigate(`/classes/${classId}`);

  return (
    <>
      <div className="sticky-controls no-print">
        <ShellHeader activeView="class-list" onImportSuccess={() => refetchClasses()} />
      </div>

      <div className="container-fluid py-3" style={{ backgroundColor: '#f8f9fa', minHeight: 'calc(100vh - 72px)' }}>

        {/* Tra cứu sinh viên xuyên suốt tất cả file Excel đã upload */}
        <StudentGlobalSearchBar />

        {/* Tabs Đang hoạt động / Đã lưu trữ */}
        <div className="d-flex align-items-center justify-content-between gap-2 mb-3 flex-wrap">
          <div className="btn-group" role="tablist" aria-label="Chế độ xem lớp thi">
            <button
              type="button"
              role="tab"
              aria-selected={archiveTab === 'active'}
              className={`btn btn-sm d-inline-flex align-items-center gap-2 ${
                archiveTab === 'active' ? 'btn-primary' : 'btn-outline-secondary bg-white'
              }`}
              onClick={() => setArchiveTab('active')}
            >
              <span>Đang hoạt động</span>
              <span
                className={`badge rounded-pill ${
                  archiveTab === 'active' ? 'bg-light text-primary' : 'bg-secondary'
                }`}
              >
                {activeCount}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={archiveTab === 'archived'}
              className={`btn btn-sm d-inline-flex align-items-center gap-2 ${
                archiveTab === 'archived' ? 'btn-secondary' : 'btn-outline-secondary bg-white'
              }`}
              onClick={() => setArchiveTab('archived')}
            >
              <i className="bi bi-archive" />
              <span>Đã lưu trữ</span>
              <span
                className={`badge rounded-pill ${
                  archiveTab === 'archived' ? 'bg-light text-dark' : 'bg-secondary'
                }`}
              >
                {archivedCount}
              </span>
            </button>
          </div>

          {archiveTab === 'active' && pastActiveClassIds.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary bg-white d-inline-flex align-items-center gap-1"
              onClick={handleArchivePastExams}
              disabled={archivingKey !== null}
              title="Ẩn toàn bộ các lớp có ngày thi đã qua vào mục Đã lưu trữ"
            >
              {archivingKey === 'past-exams' ? (
                <>
                  <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" style={{ width: '12px', height: '12px' }} />
                  <span>Đang lưu trữ...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-archive" />
                  <span>Lưu trữ lớp đã qua ngày thi ({pastActiveClassIds.length})</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Toolbar: search + semester + group */}
        <div className="d-flex align-items-center gap-3 mb-3 flex-wrap">
          {/* Search */}
          <div className="position-relative flex-grow-1" style={{ maxWidth: '360px' }}>
            <input
              type="text"
              className="form-control ps-4"
              placeholder="Tìm theo mã HP, tên môn, mã lớp thi, phòng..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '34px' }}
            />
          </div>

          {/* Filter by semester */}
          {semesters.length > 1 && (
            <div style={{ minWidth: '170px' }}>
              <select
                className="form-select"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
                aria-label="Lọc theo học kỳ"
              >
                <option value="all">Tất cả học kỳ</option>
                {semesters.map((sem) => (
                  <option key={sem} value={sem}>Học kỳ {sem}</option>
                ))}
              </select>
            </div>
          )}

          {/* Group by */}
          <div style={{ minWidth: '220px' }}>
            <select
              className="form-select"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as GroupBy)}
            >
              {GROUP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <span className="text-muted ms-auto" style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
            {filteredClasses.length} lớp thi
          </span>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        {archiveError && (
          <div className="alert alert-danger d-flex align-items-center justify-content-between py-2">
            <span>{archiveError}</span>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setArchiveError(null)} />
          </div>
        )}

        {loading ? (
          <div className="text-center mt-5"><div className="spinner-border text-primary" role="status" /></div>
        ) : filteredClasses.length === 0 ? (
          <div className="text-center text-muted my-5">
            {searchQuery || selectedSemester !== 'all' ? (
              <>
                <h5>Không tìm thấy lớp thi phù hợp</h5>
                <p>
                  Thử từ khóa khác hoặc{' '}
                  <button
                    className="btn btn-link p-0"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedSemester('all');
                    }}
                  >
                    xóa bộ lọc
                  </button>
                  .
                </p>
              </>
            ) : archiveTab === 'archived' ? (
              <>
                <h5>Chưa có lớp thi nào được lưu trữ</h5>
                <p>Các lớp thi bạn bấm &ldquo;Lưu trữ&rdquo; sẽ được cất gọn tại đây để tra cứu lại khi cần.</p>
              </>
            ) : archivedCount > 0 ? (
              <>
                <h5>Tất cả lớp thi đã được lưu trữ</h5>
                <p>
                  Hiện có <strong>{archivedCount} lớp</strong> trong mục{' '}
                  <button className="btn btn-link p-0" onClick={() => setArchiveTab('archived')}>
                    Đã lưu trữ
                  </button>
                  .
                </p>
              </>
            ) : (
              <>
                <h5>Chưa có dữ liệu lớp thi</h5>
                <p>Vui lòng import danh sách bằng nút "Import File" phía trên.</p>
              </>
            )}
          </div>
        ) : (
          <div className="d-flex flex-column gap-4">
            {Array.from(grouped.entries()).map(([groupKey, items]) => {
              const groupClassIds = items.map((c) => c.id).filter(Boolean);
              const isGroupArchiving = archivingKey === `group:${groupKey}`;
              const nextArchived = archiveTab === 'active';

              return (
              <div key={groupKey} className="bg-white rounded shadow-sm border overflow-hidden">
                {/* Group header */}
                <div className="px-4 py-2 border-bottom d-flex align-items-center gap-2 flex-wrap"
                  style={{ background: '#f1f5f9' }}>
                  <strong style={{ fontSize: '0.92rem', color: '#1e40af' }}>{groupKey}</strong>
                  <span className="badge bg-secondary rounded-pill ms-1" style={{ fontSize: '0.75rem' }}>{items.length}</span>
                  <div className="ms-auto d-flex align-items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-sm d-flex align-items-center gap-1"
                      style={{
                        fontSize: '0.78rem', padding: '2px 10px',
                        background: nextArchived ? '#f8fafc' : '#ecfdf5',
                        color: nextArchived ? '#475569' : '#047857',
                        border: `1px solid ${nextArchived ? '#cbd5e1' : '#a7f3d0'}`,
                        borderRadius: '6px', fontWeight: 600,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleArchive(groupClassIds, nextArchived, `group:${groupKey}`);
                      }}
                      disabled={archivingKey !== null}
                      title={
                        nextArchived
                          ? `Lưu trữ (ẩn) toàn bộ ${items.length} lớp thi trong nhóm này`
                          : `Khôi phục toàn bộ ${items.length} lớp thi trong nhóm này về Đang hoạt động`
                      }
                    >
                      {isGroupArchiving ? (
                        <><span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" style={{ width: '12px', height: '12px' }} />&nbsp;Đang xử lý...</>
                      ) : nextArchived ? (
                        <><i className="bi bi-archive" />&#160;Lưu trữ nhóm</>
                      ) : (
                        <><i className="bi bi-arrow-counterclockwise" />&#160;Khôi phục nhóm</>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm d-flex align-items-center gap-1"
                      style={{
                        fontSize: '0.78rem', padding: '2px 10px',
                        background: '#e0e7ff', color: '#1e40af',
                        border: '1px solid #c7d2fe', borderRadius: '6px', fontWeight: 600,
                      }}
                      onClick={(e) => { e.stopPropagation(); handleExportGroupPDF(groupKey, items); }}
                      disabled={exportingGroupKey === groupKey || isExportingPDF}
                      title={`Xuất PDF danh sách thí sinh dự thi cho ${items.length} lớp thi`}
                    >
                      {exportingGroupKey === groupKey ? (
                        <><span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" style={{ width: '12px', height: '12px' }} />&nbsp;Đang xuất...</>
                      ) : (
                        <><i className="bi bi-file-earmark-pdf" />&#160;Xuất PDF</>
                      )}
                    </button>
                  </div>
                </div>

                {/* Table */}
                <div className="table-responsive">
                  <table className="table table-hover mb-0 align-middle" style={{ fontSize: '0.875rem' }}>
                    <thead className="table-light">
                      <tr className="align-middle">
                        <th className="text-center" style={{ whiteSpace: 'nowrap' }}>Học kỳ</th>
                        <th>Mã HP</th>
                        <th>Môn học</th>
                        {renderSortableHeader('Mã lớp học', 'classCodes')}
                        {renderSortableHeader('Mã lớp thi', 'classExamCode', 'text-center', true)}
                        {renderSortableHeader('Ngày thi', 'examDate', 'text-center', true)}
                        {renderSortableHeader('Phòng thi', 'examRoom', 'text-center', true)}
                        <th className="text-center" style={{ whiteSpace: 'nowrap' }}>Giờ thi</th>
                        {renderSortableHeader('Kíp thi', 'examShift', 'text-center', true)}
                        <th style={{ minWidth: '140px' }}>GV giảng dạy</th>
                        <th style={{ minWidth: '100px' }}>Giám thị</th>
                        <th className="text-center" style={{ whiteSpace: 'nowrap' }}>Chia sẻ</th>
                        <th className="text-center" style={{ whiteSpace: 'nowrap' }}>Sĩ số</th>
                        <th className="text-center" style={{ whiteSpace: 'nowrap', width: '90px' }}>
                          {archiveTab === 'active' ? 'Lưu trữ' : 'Khôi phục'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const sortedItems = [...items].sort((a, b) => {
                          if (!sortConfig) return 0;
                          const { key, direction } = sortConfig;
                          let valA: any = a[key as keyof Class];
                          let valB: any = b[key as keyof Class];
                          
                          if (key === 'classCodes') {
                            valA = (a.classCodes || []).join(', ');
                            valB = (b.classCodes || []).join(', ');
                          } else if (key === 'examShift') {
                            valA = a.examShift ?? a.shift;
                            valB = b.examShift ?? b.shift;
                          }

                          const strA = String(valA ?? '').trim();
                          const strB = String(valB ?? '').trim();

                          const cmp = strA.localeCompare(strB, 'vi', { sensitivity: 'base', numeric: true });
                          return direction === 'asc' ? cmp : -cmp;
                        });

                        return sortedItems.map((cls) => {
                        const classCodes = cls.classCodes && cls.classCodes.length > 0
                          ? cls.classCodes
                          : cls.classCode ? [cls.classCode] : [];
                        const examShift = cls.examShift ?? cls.shift;

                        return (
                          <tr
                            key={cls.id}
                            onClick={() => handleRowClick(cls.id)}
                            style={{ cursor: 'pointer' }}
                            className="class-list-row"
                          >
                            <td className="text-center">{cls.semester || '—'}</td>
                            <td className="fw-medium text-primary">{cls.courseCode || '—'}</td>
                            <td style={{ maxWidth: '240px' }}>{cls.courseName || '—'}</td>
                            <td>
                              {classCodes.length === 0
                                ? <span className="text-muted">—</span>
                                : <span>{classCodes.join(', ')}</span>
                              }
                            </td>

                            <td className="text-center">{cls.classExamCode || '—'}</td>
                            <td className="text-center">{formatDate(cls.examDate)}</td>
                            <td className="text-center">{cls.examRoom || '—'}</td>
                            <td className="text-center font-monospace">{formatTime(cls.examTime)}</td>
                            <td className="text-center">{examShift || '—'}</td>
                            <td style={{ maxWidth: '200px', wordWrap: 'break-word' }}>
                              {cls.instructors && Object.keys(cls.instructors).length > 1 && new Set(Object.values(cls.instructors)).size > 1 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                  {Object.entries(cls.instructors).map(([code, gv]) => (
                                    <span key={code}>
                                      <span className="text-muted" style={{ fontWeight: 500 }}>{code}:</span>{' '}
                                      {gv}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span>{cls.instructor || '—'}</span>
                              )}
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Nhập tên..."
                                value={invigilators[cls.id] || ''}
                                onChange={(e) => updateInvigilator(cls.id, e.target.value)}
                                style={{ minWidth: '85px', width: '100%', fontSize: '0.75rem', padding: '0.2rem 0.4rem', height: '26px' }}
                              />
                            </td>
                            <td className="text-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="btn btn-sm btn-light border d-inline-flex align-items-center justify-content-center"
                                style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '12px' }}
                                onClick={() => setShareModalClass(cls)}
                                title="Thiết lập chia sẻ sổ ảnh"
                              >
                                {!cls.shareLink || !cls.shareLink.isActive ? (
                                  <span className="text-muted">—</span>
                                ) : cls.shareLink.requireLogin ? (
                                  <span className="text-warning-emphasis fw-medium">Đăng nhập</span>
                                ) : (
                                  <span className="text-success fw-medium">Công khai</span>
                                )}
                              </button>
                            </td>
                            <td className="text-center fw-semibold">{cls.studentCount ?? 0}</td>
                            <td className="text-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className={`btn btn-sm ${
                                  nextArchived ? 'btn-outline-secondary' : 'btn-outline-success'
                                } d-inline-flex align-items-center justify-content-center`}
                                style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '6px' }}
                                onClick={() => handleToggleArchive([cls.id], nextArchived, `row:${cls.id}`)}
                                disabled={archivingKey !== null}
                                title={nextArchived ? 'Lưu trữ (ẩn) lớp thi này' : 'Khôi phục lớp thi này'}
                                aria-label={nextArchived ? 'Lưu trữ lớp thi' : 'Khôi phục lớp thi'}
                              >
                                {archivingKey === `row:${cls.id}` ? (
                                  <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" style={{ width: '12px', height: '12px' }} />
                                ) : nextArchived ? (
                                  <i className="bi bi-archive" />
                                ) : (
                                  <i className="bi bi-arrow-counterclockwise" />
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })})()}
                    </tbody>
                  </table>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>

      <ShareLinkModal
        isOpen={!!shareModalClass}
        selectedClass={shareModalClass}
        onClose={() => {
          setShareModalClass(null);
          refetchClasses();
        }}
      />
    </>
  );
}
