// Chữ của thanh cảnh báo dữ liệu cũ (client/src/data-freshness/, BR-48).
export const vi = {
  staleTitle: 'Dữ liệu cũ.',
  staleBody: (date: string, ageDays: string, thresholdDays: string) =>
    `Ngày chốt mới nhất đang có là ${date}, cách hôm nay ${ageDays} ngày (ngưỡng ${thresholdDays} ngày). Số liệu bên dưới tính theo ngày chốt đó.`,
};

export const en: typeof vi = {
  staleTitle: 'Stale data.',
  staleBody: (date: string, ageDays: string, thresholdDays: string) =>
    `The latest snapshot date on record is ${date}, ${ageDays} days before today (threshold ${thresholdDays} days). The figures below are calculated from that snapshot.`,
};
