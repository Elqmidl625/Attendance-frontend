import { Student } from './Student';

/**
 * Interface định nghĩa cấu trúc dữ liệu của một lớp học
 */
export interface Class {
  id: string; // UUID - ID duy nhất của lớp
  classCode: string; // Mã lớp (BẮT BUỘC) - VD: "123456"
  classCodes?: string[]; // Mảng tất cả mã lớp học của SV trong lớp thi
  classExamCode?: string; // Mã lớp thi
  courseCode?: string; // Mã học phần - VD: "IT3280", "MI2020"
  courseName?: string; // Tên học phần - VD: "Mạng máy tính", "Giải tích 2"
  semester?: string; // Học kỳ - VD: "2024.1", "20241"
  department?: string; // Đơn vị giảng dạy - VD: "Viện CNTT", "Khoa Toán-Tin"
  classType?: string; // Loại lớp - VD: "LT", "BT", "TH", "LT+BT"
  instructor?: string; // Giảng viên giảng dạy - VD: "TS. Nguyễn Văn A"
  instructors?: Record<string, string>; // Map classCode → instructor (GV riêng từng mã lớp học)
  examDate?: string; // Ngày thi (nếu có trong file import)
  examRoom?: string; // Phòng thi (nếu có trong file import)
  examTime?: string; // Giờ thi (nếu có trong file import)
  examShift?: string; // Kíp thi
  shift?: string; // Kíp thi (alias cũ)
  proctor?: string; // Giám thị (nếu có trong file import)
  isFallback?: boolean; // Đánh dấu lớp fallback (nhận diện theo mã lớp học)
  isArchived?: boolean; // TRUE nếu lớp đã được lưu trữ (ẩn khỏi danh sách đang hoạt động)
  createdAt: Date; // Thời gian tạo lớp
  studentCount?: number; // Sĩ số sinh viên của lớp
  shareLink?: { isActive: boolean; requireLogin: boolean }; // Trạng thái link chia sẻ
}


/**
 * Interface mở rộng của Class khi cần trả về kèm danh sách sinh viên
 * (Dùng cho response API)
 */
export interface ClassWithStudents extends Class {
  students: Student[]; // Danh sách sinh viên (populated từ quan hệ)
}
