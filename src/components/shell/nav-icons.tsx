import {
  CalendarClock,
  ClipboardCheck,
  Clock,
  FileChartColumn,
  History,
  LayoutDashboard,
  Link2,
  MapPin,
  ShieldCheck,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";
import type { NavIcon } from "@/lib/auth/permissions";

export function NavIconItem({
  name,
  className,
}: {
  name: NavIcon;
  className?: string;
}) {
  const iconProps = { className: className ?? "h-4 w-4" };

  switch (name) {
    case "layout-dashboard":
      return <LayoutDashboard {...iconProps} />;
    case "users":
      return <Users {...iconProps} />;
    case "link":
      return <Link2 {...iconProps} />;
    case "map-pin":
      return <MapPin {...iconProps} />;
    case "calendar-clock":
      return <CalendarClock {...iconProps} />;
    case "clock":
      return <Clock {...iconProps} />;
    case "history":
      return <History {...iconProps} />;
    case "clipboard-check":
      return <ClipboardCheck {...iconProps} />;
    case "triangle-alert":
      return <TriangleAlert {...iconProps} />;
    case "shield-check":
      return <ShieldCheck {...iconProps} />;
    case "wallet":
      return <Wallet {...iconProps} />;
    case "file-chart-column":
      return <FileChartColumn {...iconProps} />;
    default:
      return <Clock {...iconProps} />;
  }
}
