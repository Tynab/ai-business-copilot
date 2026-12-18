import { Bell, ShieldCheck } from "lucide-react";

import { formatDateTime } from "@/lib/format";
import type { AuditLog, NotificationItem } from "@/lib/types";

import { Empty, PanelHeader } from "./ui";

export function Activity({
  notifications,
  audits,
  showAudit,
}: {
  notifications: NotificationItem[];
  audits: AuditLog[];
  showAudit: boolean;
}) {
  const unread = notifications.filter((item) => !item.is_read).length;
  return (
    <div className="activity-grid">
      <section className="panel">
        <PanelHeader title="Trung tâm thông báo" subtitle={`${unread} thông báo chưa đọc`} />
        <div className="activity-list">
          {notifications.length ? (
            notifications.map((item) => (
              <div className="notification-row" key={item.id}>
                <div className={`activity-icon ${item.level}`}>
                  <Bell size={16} />
                </div>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                  <span>{formatDateTime(item.created_at)}</span>
                </div>
              </div>
            ))
          ) : (
            <Empty text="Chưa có thông báo" />
          )}
        </div>
      </section>
      <section className="panel">
        <PanelHeader title="Audit log" subtitle="Lịch sử thay đổi có thể kiểm chứng" />
        <div className="activity-list">
          {!showAudit ? (
            <Empty text="Chỉ quản trị viên và quản lý xem được audit log" />
          ) : audits.length ? (
            audits.map((item) => (
              <div className="notification-row" key={item.id}>
                <div className="activity-icon audit">
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <strong>{item.action}</strong>
                  <p>
                    {item.actor} · {item.entity_type}
                  </p>
                  <span>{formatDateTime(item.created_at)}</span>
                </div>
              </div>
            ))
          ) : (
            <Empty text="Chưa có thay đổi nào" />
          )}
        </div>
      </section>
    </div>
  );
}
