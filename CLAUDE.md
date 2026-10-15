@AGENTS.md
@.agent/rules.md
@.skill/skill.md
@.skill/Architechture.md

## Ghi chú cho Claude Code
- `.skill/skill.md` và `.skill/Architechture.md` là khung bắt buộc của giảng viên (giữ nguyên tên file, kể cả chữ "Architechture"). Khi mâu thuẫn với `.agent/rules.md`, theo thứ tự ưu tiên ở `skill.md` mục 0 và hỏi chủ dự án.
- Không chạy lệnh ghi lên SQL Server (tạo DB, login, chạy script schema/seed/SP) khi chủ dự án chưa duyệt từng lệnh; soạn sẵn lệnh để chủ dự án chạy.
- Không đụng `PremixTrackDB` (bản deploy cũ) và `PremixTrack_DB` (của Premix_GE). DB của bản 3: `PremixTrack_V3`.
