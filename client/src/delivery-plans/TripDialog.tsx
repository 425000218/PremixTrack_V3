// Hộp chi tiết một chuyến giao (US-DEL-03, AC-DEL-03.6, .7): thông tin chuyến + (khi có quyền sửa) danh sách "Dời sang ngày…".
// Là cách dời chuyến không cần kéo thả: dùng được trên cảm ứng và bàn phím (WCAG 2.5.7). Chỉ đổi nháp, ghi CSDL khi bấm "Lưu kế hoạch" ở trang.
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { StatusChip } from '../ui/StatusChip';
import { otherDays } from './planCalendar';
import { NOTE_MAX, normalizeNote } from './planView';
import type { Trip } from './planTrips';
import { dm, STATUS_TONE } from './WeekView';

export function TripDialog({ trip, days, canEdit, onMove, onNote, onClose }: { trip: Trip; days: string[]; canEdit: boolean; onMove: (to: number) => void; onNote: (value: string) => void; onClose: () => void }) {
  const { t, fmt } = useI18n();
  // AC-DEL-03.29: ghi chú của dòng sửa được ở đây khi có quyền sửa; chỉ đổi nháp (Enter hoặc nút "Áp dụng ghi chú").
  const [noteText, setNoteText] = useState(trip.note);
  const noteDirty = normalizeNote(noteText) !== normalizeNote(trip.note);
  const c = t.deliveryPlans.calendar;
  const d = c.dialog;
  const weekdays = t.deliveryPlans.weekdaysLong;
  const tons = (v: number) => fmt.dec(v, 3);
  const statusText = trip.status === 'partial' ? c.statusLong.partial(tons(trip.received), tons(trip.tons)) : c.status[trip.status];
  const rows: [string, string][] = [
    [d.supplier, `${trip.supplierCode} · ${trip.supplierName}${trip.supplierShortName ? ` (${trip.supplierShortName})` : ''}`],
    [d.factory, trip.factoryCode],
    [d.material, `${trip.materialCode} · ${trip.materialName}`],
    [d.po, trip.poNumber ?? c.poLater],
    [d.day, `${weekdays[trip.day]} ${dm(days[trip.day] ?? '')}`],
    [d.planned, tons(trip.tons)],
    [d.received, tons(trip.received)],
  ];
  return (
    <Dialog title={d.title} onClose={onClose} wide>
      <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg-muted">{k}</dt>
            <dd className="min-w-0 break-words font-medium">{v}</dd>
          </div>
        ))}
        <dt className="text-fg-muted">{d.status}</dt>
        <dd>
          <StatusChip tone={STATUS_TONE[trip.status]}>{statusText}</StatusChip>
        </dd>
        {!canEdit && trip.note && (
          <>
            <dt className="text-fg-muted">{d.note}</dt>
            <dd className="min-w-0 break-words">{trip.note}</dd>
          </>
        )}
      </dl>
      {canEdit && (
        <Field label={d.note} hint={d.noteHint}>
          {(ctl) => (
            <div className="flex items-center gap-2">
              <Input
                {...ctl}
                type="text"
                maxLength={NOTE_MAX}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && noteDirty) {
                    e.preventDefault();
                    onNote(noteText);
                  }
                }}
              />
              <Button disabled={!noteDirty} onClick={() => onNote(noteText)}>
                {d.noteApply}
              </Button>
            </div>
          )}
        </Field>
      )}
      {canEdit && (
        <Field label={d.moveTo} hint={d.moveHint}>
          {(ctl) => (
            <Select
              {...ctl}
              value=""
              onChange={(e) => {
                if (e.target.value !== '') onMove(Number(e.target.value));
              }}
            >
              <option value="">{d.moveToPlaceholder}</option>
              {otherDays(trip.day).map((i) => (
                <option key={i} value={i}>
                  {weekdays[i]} {dm(days[i] ?? '')}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <div className="flex justify-end">
        <Button onClick={onClose}>{d.close}</Button>
      </div>
    </Dialog>
  );
}
