"use client";

import { useState } from "react";
import {
  BarChart3,
  Bell,
  Bot,
  ChevronRight,
  Command,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Sparkles,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";

import { initials } from "@/lib/format";
import type { SessionUser, View } from "@/lib/types";

import { ChangePasswordModal } from "./ChangePasswordModal";

const ITEMS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Tổng quan", icon: LayoutDashboard },
  { id: "customers", label: "Khách hàng", icon: UsersRound },
  { id: "tasks", label: "Công việc", icon: ListTodo },
  { id: "reports", label: "Báo cáo", icon: BarChart3 },
  { id: "activity", label: "Hoạt động", icon: Bell },
  { id: "copilot", label: "AI Copilot", icon: Sparkles },
];

const ROLE_LABEL: Record<SessionUser["role"], string> = {
  admin: "Quản trị viên",
  manager: "Quản lý",
  sales: "Kinh doanh",
  viewer: "Chỉ xem",
};

export function Sidebar({
  view,
  navigate,
  open,
  close,
  session,
  onLogout,
}: {
  view: View;
  navigate: (view: View) => void;
  open: boolean;
  close: () => void;
  session: SessionUser;
  onLogout: () => void;
}) {
  const [changingPassword, setChangingPassword] = useState(false);
  return (
    <>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Command size={20} />
          </div>
          <div>
            <strong>Orbit</strong>
            <span>Business OS</span>
          </div>
          <button className="sidebar-close" onClick={close} aria-label="Đóng menu">
            <X size={18} />
          </button>
        </div>
        <nav>
          <p className="nav-heading">WORKSPACE</p>
          {ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={view === id ? "active" : ""}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "copilot" && <em>AI</em>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="upgrade-card">
          <div className="glow" />
          <Bot size={22} />
          <strong>Copilot đã sẵn sàng</strong>
          <span>Phân tích dữ liệu và hành động nhanh hơn.</span>
          <button onClick={() => navigate("copilot")}>
            Bắt đầu <ChevronRight size={15} />
          </button>
        </div>
        <div className="profile-row">
          <button className="profile" onClick={onLogout} title="Đăng xuất" aria-label="Đăng xuất">
            <div className="avatar small">{initials(session.full_name)}</div>
            <div>
              <strong>{session.full_name}</strong>
              <span>{ROLE_LABEL[session.role] ?? session.role}</span>
            </div>
            <LogOut size={16} />
          </button>
          <button className="icon-button" onClick={() => setChangingPassword(true)} title="Đổi mật khẩu" aria-label="Đổi mật khẩu">
            <KeyRound size={16} />
          </button>
        </div>
      </aside>
      {changingPassword && <ChangePasswordModal onClose={() => setChangingPassword(false)} />}
      {open && <button className="sidebar-overlay" onClick={close} aria-label="Đóng menu" />}
    </>
  );
}
