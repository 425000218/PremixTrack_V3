// Gộp từ điển theo module thành một đối tượng `t` cho mỗi ngôn ngữ (tách khỏi index.ts để I18nProvider import không tạo vòng). Mỗi messages/<module>.ts xuất `vi` và `en: typeof vi`,
// nên `en` thiếu khóa so với `vi` thì `tsc -b` báo lỗi (AC-ALL-04.6). T2, T3 chỉ điền file module của mình, KHÔNG sửa file này, index.ts, common.ts.
import { getCurrentLanguage } from './current';
import * as audit from './messages/audit';
import * as auth from './messages/auth';
import * as blocks from './messages/blocks';
import * as catalog from './messages/catalog';
import * as common from './messages/common';
import * as dashboard from './messages/dashboard';
import * as dataFreshness from './messages/dataFreshness';
import * as deliveryPlans from './messages/deliveryPlans';
import * as health from './messages/health';
import * as home from './messages/home';
import * as imports from './messages/imports';
import * as layout from './messages/layout';
import * as position from './messages/position';
import * as purchaseRequests from './messages/purchaseRequests';
import * as reports from './messages/reports';
import * as reportsConsumption from './messages/reportsConsumption';
import * as reportsForecast from './messages/reportsForecast';
import * as reportsInbound from './messages/reportsInbound';
import * as reportsPo from './messages/reportsPo';
import * as reportsSupplier from './messages/reportsSupplier';
import * as roles from './messages/roles';
import * as transferRequests from './messages/transferRequests';
import * as transfers from './messages/transfers';
import * as users from './messages/users';
import type { Language } from './storage';

export const MESSAGES = {
  vi: {
    common: common.vi,
    auth: auth.vi,
    layout: layout.vi,
    dashboard: dashboard.vi,
    position: position.vi,
    deliveryPlans: deliveryPlans.vi,
    purchaseRequests: purchaseRequests.vi,
    catalog: catalog.vi,
    imports: imports.vi,
    blocks: blocks.vi,
    transfers: transfers.vi,
    transferRequests: transferRequests.vi,
    reports: reports.vi,
    reportsConsumption: reportsConsumption.vi,
    reportsForecast: reportsForecast.vi,
    reportsInbound: reportsInbound.vi,
    reportsPo: reportsPo.vi,
    reportsSupplier: reportsSupplier.vi,
    users: users.vi,
    roles: roles.vi,
    audit: audit.vi,
    dataFreshness: dataFreshness.vi,
    home: home.vi,
    health: health.vi,
  },
  en: {
    common: common.en,
    auth: auth.en,
    layout: layout.en,
    dashboard: dashboard.en,
    position: position.en,
    deliveryPlans: deliveryPlans.en,
    purchaseRequests: purchaseRequests.en,
    catalog: catalog.en,
    imports: imports.en,
    blocks: blocks.en,
    transfers: transfers.en,
    transferRequests: transferRequests.en,
    reports: reports.en,
    reportsConsumption: reportsConsumption.en,
    reportsForecast: reportsForecast.en,
    reportsInbound: reportsInbound.en,
    reportsPo: reportsPo.en,
    reportsSupplier: reportsSupplier.en,
    users: users.en,
    roles: roles.en,
    audit: audit.en,
    dataFreshness: dataFreshness.en,
    home: home.en,
    health: health.en,
  },
} satisfies Record<Language, unknown>;

export type Messages = typeof MESSAGES.vi;

/** Chữ theo ngôn ngữ hiện hành cho code ngoài React (ví dụ api/client.ts); trong component dùng useI18n().t. */
export function currentMessages(): Messages {
  return MESSAGES[getCurrentLanguage()];
}
