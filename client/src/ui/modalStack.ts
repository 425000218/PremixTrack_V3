// Ngăn xếp chung của mọi lớp phủ modal đang mở (Dialog, Drawer): Esc/Tab chỉ do lớp TRÊN CÙNG xử lý, khóa cuộn nền gỡ khi lớp cuối đóng.
// `scrollLock.saved` giữ giá trị overflow của <body> trước khi khóa; nằm chung ở đây vì lớp gỡ khóa có thể khác lớp đã khóa.
import { createDialogStack } from './dialogKeys';

export const stack = createDialogStack();
export const scrollLock = { saved: '' };
