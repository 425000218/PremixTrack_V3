// Chữ chung của trang Báo cáo (F10, Gói M15 bước B1): tiêu đề, tên năm tab, trạng thái rỗng, phần dùng chung của biểu đồ.
// Chữ riêng của từng báo cáo (bộ lọc, cột, lời nhắc rỗng) để ở file messages/reports<Tên>.ts của bước đó (B2 → B6).
export const vi = {
  page: {
    title: 'Báo cáo',
    subtitle: 'Số liệu tổng hợp chỉ đọc theo nhà máy, nhà cung cấp và kỳ',
    tabsLabel: 'Các báo cáo',
    tab: {
      inbound: 'Lịch nhập',
      receipts: 'Nhập theo NCC',
      consumption: 'Tiêu hao',
      forecast: 'Biến động dự báo',
      po: 'Theo dõi PO',
    },
    emptyTitle: 'Chưa có báo cáo nào',
    emptyText: 'Các báo cáo sẽ hiện ở đây khi được bổ sung.',
    loading: 'Đang tải báo cáo…',
  },
  chart: {
    granularity: { day: 'ngày', week: 'tuần', month: 'tháng' },
    partialPeriod: 'kỳ không trọn',
    /** Nhãn trục của kỳ tuần (AC-RPT-00.15): số tuần ISO và ngày đầu kỳ. */
    weekTick: (week: number, start: string) => `T${week} · ${start}`,
    /** Ghi chú dưới tiêu đề biểu đồ theo NCC (AC-RPT-00.14): NCC nào được tô màu. */
    topNote: (count: number, hasMuted: boolean) =>
      `Tô màu ${count} NCC có tổng lớn nhất trong khoảng đang xem, đánh số ở chú giải` +
      (hasMuted ? '; phần còn lại màu xám, xem tên và số khi rê chuột.' : '.'),
    /** Văn bản thay thế (AC-RPT-00.9): loại biểu đồ, khoảng ngày, kiểu kỳ, số chuỗi, kỳ có giá trị lớn nhất và giá trị đó. */
    alt: (kind: string, from: string, to: string, granularity: string, seriesCount: string, maxPeriod: string | null, maxValue: string | null) =>
      `${kind} từ ${from} đến ${to}, theo ${granularity}, ${seriesCount} chuỗi` + (maxPeriod ? `; kỳ lớn nhất ${maxPeriod} với ${maxValue}` : '; không có số liệu'),
    kind: { stackedBar: 'Biểu đồ cột chồng', line: 'Biểu đồ đường' },
    legend: 'Chú giải',
  },
};

export const en: typeof vi = {
  page: {
    title: 'Reports',
    subtitle: 'Read-only summaries by factory, supplier and period',
    tabsLabel: 'Reports',
    tab: {
      inbound: 'Inbound schedule',
      receipts: 'Receipts by supplier',
      consumption: 'Consumption',
      forecast: 'Forecast changes',
      po: 'PO tracking',
    },
    emptyTitle: 'No reports yet',
    emptyText: 'Reports will appear here once they are added.',
    loading: 'Loading report…',
  },
  chart: {
    granularity: { day: 'day', week: 'week', month: 'month' },
    partialPeriod: 'partial period',
    weekTick: (week, start) => `W${week} · ${start}`,
    topNote: (count, hasMuted) =>
      `Colour marks the top ${count} suppliers by total in the shown range, numbered in the legend` +
      (hasMuted ? '; the rest are grey, hover to see names and values.' : '.'),
    alt: (kind, from, to, granularity, seriesCount, maxPeriod, maxValue) =>
      `${kind} from ${from} to ${to}, by ${granularity}, ${seriesCount} series` + (maxPeriod ? `; highest period ${maxPeriod} at ${maxValue}` : '; no data'),
    kind: { stackedBar: 'Stacked bar chart', line: 'Line chart' },
    legend: 'Legend',
  },
};
