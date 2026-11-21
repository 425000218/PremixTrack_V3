// Biểu tượng của thanh bên và thanh trên: bộ `lucide-react` (đã có trong danh sách công nghệ duyệt; cài 18/11/2026, AC-ALL-06.30), nét 1,8 đồng nhất.
// Mỗi tên nghiệp vụ (NavIconName) ánh xạ về MỘT biểu tượng ở bảng bên dưới: đổi hình chỉ sửa bảng này. Luôn aria-hidden: tên truy cập do nút hoặc liên kết chứa nó cung cấp.
import {
  BookOpen,
  ChartColumn,
  ChevronDown,
  Code,
  KeyRound,
  LayoutDashboard,
  Lock,
  Maximize2,
  Menu,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
  ArrowLeftRight,
  Upload,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { NavIconName } from './menu';

export type UiIconName = NavIconName | 'menu' | 'close' | 'panelLeftClose' | 'panelLeftOpen' | 'chevronDown' | 'key' | 'search' | 'maximize' | 'minimize';

const ICONS: Record<UiIconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  position: ShieldCheck,
  blocks: Lock,
  deliveryPlans: Truck,
  purchaseRequests: ShoppingCart,
  catalog: BookOpen,
  imports: Upload,
  transfers: ArrowLeftRight,
  reports: ChartColumn,
  users: Users,
  roles: KeyRound,
  audit: ScrollText,
  apiDocs: Code,
  home: UserRound,
  menu: Menu,
  close: X,
  panelLeftClose: PanelLeftClose,
  panelLeftOpen: PanelLeftOpen,
  chevronDown: ChevronDown,
  search: Search,
  key: KeyRound,
  maximize: Maximize2,
  minimize: Minimize2,
};

export function Icon({ name, className = 'size-5' }: { name: UiIconName; className?: string }) {
  const Glyph = ICONS[name];
  return <Glyph aria-hidden="true" focusable="false" strokeWidth={1.8} className={`shrink-0 ${className}`} />;
}
